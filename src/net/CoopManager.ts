import { CLIENT_RELAY_ALLOWED, parseCoopMessage, type CoopMessage } from './CoopProtocol';
import { MqttWsRelay } from './MqttWsRelay';

export type CoopRole = 'solo' | 'host' | 'client';
export type { CoopMessage } from './CoopProtocol';

export interface CoopCallbacks {
  onStatus: (status: string, code: string | null, count: number, role: CoopRole) => void;
  onMessage: (msg: CoopMessage, fromId: string) => void;
  onPeerLeave: (id: string) => void;
  onPeerJoin?: (id: string) => void;
  onHostDisconnect?: () => void;
}

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const TOPIC_PREFIX = 'nz-coop-v1/';
const MAX_CLIENTS = 3;
const JOIN_TIMEOUT_MS = 10000;
const HOST_HEARTBEAT_MS = 2000;
export const HOST_ACTIVE_TIMEOUT_MS = 7000;
export const HOST_LOADING_TIMEOUT_MS = 25000;

/** Phase-aware watchdog threshold: extended during map load, strict 7s during active gameplay. */
export function getHostWatchdogTimeoutMs(hostLoading: boolean): number {
  return hostLoading ? HOST_LOADING_TIMEOUT_MS : HOST_ACTIVE_TIMEOUT_MS;
}
const RELAY_URLS = [
  'wss://broker.hivemq.com:8884/mqtt',
  'wss://broker.emqx.io:8084/mqtt',
];

function getActiveRelayUrls(): string[] {
  // Localhost-only controlled relay override for deterministic two-client integration tests (zero prod exposure!)
  if (typeof window !== 'undefined') {
    const h = window.location.hostname;
    if (h === '127.0.0.1' || h === 'localhost') {
      const param = new URLSearchParams(window.location.search).get('relay');
      if (param && /^ws:\/\/127\.0\.0\.1:\d+\//.test(param)) {
        return [param];
      }
    }
  }
  return RELAY_URLS;
}

type RelayEnvelope =
  | { f: string; k: 'join' | 'leave' | 'hb' }
  | { f: string; m: unknown };

function randomToken(len: number): string {
  let out = '';
  for (let i = 0; i < len; i++) {
    out += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  }
  return out;
}

function makeClientId(prefix: 'h' | 'c'): string {
  return `nz_${prefix}_${randomToken(8).toLowerCase()}`;
}

/**
 * Zero-setup cross-network co-op manager powered by MQTT 3.1.1 over WSS.
 * - ZERO signup, ZERO API keys, ZERO TURN servers, ZERO WebRTC NAT blocking.
 * - Works over standard HTTPS/WSS across home Wi-Fi, campus Wi-Fi, and 4G/5G mobile data.
 * - Preserves host-authoritative architecture, `parseCoopMessage()` validation,
 *   `CLIENT_RELAY_ALLOWED` allowlist, max 4 players, and automatic host-disconnect via Last Will.
 */
export class CoopManager {
  private readonly cb: CoopCallbacks;
  private relay: MqttWsRelay | null = null;
  private peers = new Set<string>();
  private joinTimer: number | null = null;
  private joinSendTimer: number | null = null;
  private hbSendTimer: number | null = null;
  private hbWatchTimer: number | null = null;
  private lastHostSeenAt = 0;
  private hostConfirmed = false;
  private hostLoading = false;
  private assignedSlot: number | null = null;
  public role: CoopRole = 'solo';
  public roomCode: string | null = null;
  public localId = 'local';
  public hostPeerId: string | null = null;

  /** Host deterministically assigns unique spawn slots 1..3 to all connected clients. */
  public assignSpawnSlots(): Record<string, number> {
    const out: Record<string, number> = {};
    const sorted = Array.from(this.peers).sort();
    for (let i = 0; i < sorted.length && i < MAX_CLIENTS; i++) {
      out[sorted[i]] = i + 1;
    }
    return out;
  }

  public getSlotForPeer(peerId: string): number {
    const slots = this.assignSpawnSlots();
    return slots[peerId] ?? 1;
  }

  public applyAssignedSlots(spawnSlots?: Record<string, number>, directSlot?: number): void {
    if (typeof directSlot === 'number' && directSlot >= 1 && directSlot <= MAX_CLIENTS) {
      this.assignedSlot = directSlot;
      return;
    }
    if (spawnSlots && typeof spawnSlots[this.localId] === 'number') {
      this.assignedSlot = spawnSlots[this.localId];
    }
  }

  public getSpawnSlotIndex(): number {
    if (this.role !== 'client') return 0;
    if (this.assignedSlot !== null) return this.assignedSlot;
    const clientIds = [this.localId];
    for (const pid of this.peers) {
      if (pid !== this.hostPeerId) clientIds.push(pid);
    }
    clientIds.sort();
    const idx = clientIds.indexOf(this.localId);
    return 1 + ((idx >= 0 ? idx : 0) % 3);
  }

  public isHostLoading(): boolean {
    return this.hostLoading;
  }

  public getActiveWatchdogTimeoutMs(): number {
    return getHostWatchdogTimeoutMs(this.hostLoading);
  }

  public setHostLoading(loading: boolean): void {
    this.hostLoading = loading;
    if (loading) {
      this.lastHostSeenAt = Date.now();
    }
  }

  constructor(cb: CoopCallbacks) {
    this.cb = cb;
  }

  public get connectedCount(): number {
    return this.role === 'solo' ? 1 : 1 + this.peers.size;
  }

  private baseTopic(code: string): string {
    return `${TOPIC_PREFIX}${code}`;
  }

  public host(): void {
    this.disconnect();
    const code = randomToken(5);
    const id = makeClientId('h');
    this.role = 'host';
    this.roomCode = code;
    this.localId = id;
    this.hostPeerId = id;
    this.cb.onStatus('Creating squad lobby...', code, 1, 'host');

    const base = this.baseTopic(code);
    const relay = new MqttWsRelay({
      urls: getActiveRelayUrls(),
      clientId: id,
      keepAliveSec: 12,
      willTopic: `${base}/h`,
      willPayload: JSON.stringify({ f: id, k: 'leave' } satisfies RelayEnvelope),
      onOpen: () => {
        if (this.role !== 'host' || this.roomCode !== code) return;
        this.cb.onStatus(`Lobby ready — share code ${code}`, code, this.connectedCount, 'host');
        this.startHostHeartbeat(relay, base, id);
      },
      onMessage: (topic, raw) => this.handleRelayMessage(topic, raw),
      onClose: (reason) => {
        if (this.relay !== relay) return;
        this.relay = null;
        this.cb.onStatus(`${reason} Create a new lobby to retry.`, code, 1, 'host');
      },
    });
    relay.subscribe([`${base}/c/+`]);
    this.relay = relay;
  }

  public join(rawCode: string): void {
    const code = rawCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (code.length < 4) {
      this.cb.onStatus('Enter a valid 5-character squad code.', null, 1, 'solo');
      return;
    }
    this.disconnect();
    const id = makeClientId('c');
    this.role = 'client';
    this.roomCode = code;
    this.localId = id;
    this.hostPeerId = null;
    this.hostConfirmed = false;
    this.cb.onStatus(`Connecting to ${code}...`, code, 1, 'client');

    const base = this.baseTopic(code);
    const relay = new MqttWsRelay({
      urls: getActiveRelayUrls(),
      clientId: id,
      keepAliveSec: 12,
      willTopic: `${base}/c/${id}`,
      willPayload: JSON.stringify({ f: id, k: 'leave' } satisfies RelayEnvelope),
      onOpen: () => {
        if (this.role !== 'client' || this.roomCode !== code) return;
        const sendJoin = (attempt: number): void => {
          if (this.role !== 'client' || this.roomCode !== code || this.relay !== relay || this.hostConfirmed) {
            return;
          }
          relay.publish(`${base}/c/${id}`, JSON.stringify({ f: id, k: 'join' } satisfies RelayEnvelope));
          if (attempt < 5) {
            this.joinSendTimer = window.setTimeout(() => sendJoin(attempt + 1), 1500);
          }
        };
        // Brief pause after SUBSCRIBE so broker routes the host's `welcome` reply immediately
        this.joinSendTimer = window.setTimeout(() => sendJoin(0), 200);

        this.joinTimer = window.setTimeout(() => {
          this.joinTimer = null;
          if (this.role === 'client' && this.roomCode === code && !this.hostConfirmed) {
            this.cb.onStatus(
              `Room ${code} not found — check the code and make sure the host lobby is open.`,
              code,
              1,
              'client'
            );
          }
        }, JOIN_TIMEOUT_MS);
      },
      onMessage: (topic, raw) => this.handleRelayMessage(topic, raw),
      onClose: (reason) => {
        if (this.relay !== relay) return;
        const wasConnected = this.hostConfirmed;
        this.relay = null;
        if (wasConnected) {
          this.disconnect();
          this.cb.onHostDisconnect?.();
        } else {
          this.cb.onStatus(`${reason} Try joining ${code} again.`, code, 1, 'client');
        }
      },
    });
    relay.subscribe([`${base}/h`, `${base}/t/${id}`, `${base}/r/+`]);
    this.relay = relay;
  }

  private startHostHeartbeat(relay: MqttWsRelay, base: string, id: string): void {
    if (this.hbSendTimer !== null) window.clearInterval(this.hbSendTimer);
    this.hbSendTimer = window.setInterval(() => {
      if (this.role !== 'host' || this.relay !== relay) return;
      relay.publish(`${base}/h`, JSON.stringify({ f: id, k: 'hb' } satisfies RelayEnvelope));
    }, HOST_HEARTBEAT_MS);
  }

  private startHostWatchdog(): void {
    if (this.hbWatchTimer !== null) window.clearInterval(this.hbWatchTimer);
    this.lastHostSeenAt = Date.now();
    this.hbWatchTimer = window.setInterval(() => {
      if (this.role !== 'client' || !this.hostConfirmed) return;
      const limit = getHostWatchdogTimeoutMs(this.hostLoading);
      if (Date.now() - this.lastHostSeenAt > limit) {
        this.disconnect();
        this.cb.onHostDisconnect?.();
      }
    }, 1000);
  }

  private clearTimers(): void {
    if (this.joinTimer !== null) {
      window.clearTimeout(this.joinTimer);
      this.joinTimer = null;
    }
    if (this.joinSendTimer !== null) {
      window.clearTimeout(this.joinSendTimer);
      this.joinSendTimer = null;
    }
    if (this.hbSendTimer !== null) {
      window.clearInterval(this.hbSendTimer);
      this.hbSendTimer = null;
    }
    if (this.hbWatchTimer !== null) {
      window.clearInterval(this.hbWatchTimer);
      this.hbWatchTimer = null;
    }
  }

  private handleRelayMessage(topic: string, raw: string): void {
    if (this.role === 'solo' || !this.roomCode) return;
    if (raw.length > 32768) return;
    let env: RelayEnvelope;
    try {
      env = JSON.parse(raw) as RelayEnvelope;
    } catch {
      return;
    }
    if (!env || typeof env !== 'object' || typeof env.f !== 'string' || env.f.length === 0) return;
    if (env.f === this.localId) return; // Ignore own echoed publishes

    const senderId = env.f;
    const base = this.baseTopic(this.roomCode);

    // Control frames: join / leave / hb (host heartbeat watchdog)
    if ('k' in env) {
      if (env.k === 'hb') {
        if (this.role === 'client' && (topic === `${base}/h` || senderId === this.hostPeerId)) {
          this.lastHostSeenAt = Date.now();
        }
        return;
      }
      if (env.k === 'join' && this.role === 'host') {
        if (!this.peers.has(senderId)) {
          if (this.peers.size >= MAX_CLIENTS) return;
          this.peers.add(senderId);
          this.cb.onStatus(
            `Squad active (${this.connectedCount}/4) — code ${this.roomCode}`,
            this.roomCode,
            this.connectedCount,
            'host'
          );
        }
        // Always reply with `welcome` so retried join packets succeed idempotently
        this.cb.onPeerJoin?.(senderId);
      } else if (env.k === 'leave') {
        if (this.role === 'client' && (topic === `${base}/h` || senderId === this.hostPeerId)) {
          this.disconnect();
          this.cb.onHostDisconnect?.();
          return;
        }
        if (this.peers.delete(senderId)) {
          this.cb.onPeerLeave(senderId);
          this.cb.onStatus(
            `Squad (${this.connectedCount}/4) — code ${this.roomCode}`,
            this.roomCode,
            this.connectedCount,
            this.role
          );
        }
      }
      return;
    }

    // Track host identity on client's first host message (welcome / start / zsnap)
    if (this.role === 'client' && (topic === `${base}/h` || topic === `${base}/t/${this.localId}`)) {
      this.lastHostSeenAt = Date.now();
      if (!this.hostConfirmed) {
        this.hostConfirmed = true;
        this.hostPeerId = senderId;
        this.clearTimers();
        this.startHostWatchdog();
        this.peers.add(senderId);
        this.cb.onStatus(
          `Connected to squad ${this.roomCode} (${this.connectedCount}/4)`,
          this.roomCode,
          this.connectedCount,
          'client'
        );
        this.cb.onPeerJoin?.(senderId);
      }
    }

    const msg = parseCoopMessage(env.m);
    if (!msg) return;

    // Host validates authority before relaying safe peer-shared events to other squadmates
    if (this.role === 'host' && CLIENT_RELAY_ALLOWED.has(msg.type)) {
      if (!this.peers.has(senderId) && this.peers.size < MAX_CLIENTS) {
        this.peers.add(senderId);
      }
      this.broadcastExcept(senderId, msg);
    }

    // Track peer presence on clients when receiving relayed poses
    if (this.role === 'client' && senderId !== this.hostPeerId && !this.peers.has(senderId) && this.peers.size < MAX_CLIENTS) {
      this.peers.add(senderId);
    }

    this.cb.onMessage(msg, senderId);
  }

  private wrap(msg: CoopMessage): string {
    return JSON.stringify({ f: this.localId, m: msg } satisfies RelayEnvelope);
  }

  public sendTo(peerId: string, msg: CoopMessage): void {
    if (this.role === 'solo' || !this.roomCode || !this.relay) return;
    const base = this.baseTopic(this.roomCode);
    if (this.role === 'host') {
      this.relay.publish(`${base}/t/${peerId}`, this.wrap(msg));
    } else {
      this.relay.publish(`${base}/c/${this.localId}`, this.wrap(msg));
    }
  }

  public broadcastExcept(excludePeerId: string, msg: CoopMessage): void {
    if (this.role === 'solo' || !this.roomCode || !this.relay) return;
    const base = this.baseTopic(this.roomCode);
    const payload = JSON.stringify({ f: excludePeerId, m: msg } satisfies RelayEnvelope);
    this.relay.publish(`${base}/r/${excludePeerId}`, payload);
  }

  public broadcast(msg: CoopMessage): void {
    if (this.role === 'solo' || !this.roomCode || !this.relay) return;
    const base = this.baseTopic(this.roomCode);
    if (this.role === 'host') {
      this.relay.publish(`${base}/h`, this.wrap(msg));
    } else {
      this.relay.publish(`${base}/c/${this.localId}`, this.wrap(msg));
    }
  }

  public disconnect(): void {
    this.clearTimers();
    const relay = this.relay;
    const code = this.roomCode;
    const role = this.role;
    const id = this.localId;

    if (relay && code) {
      const base = this.baseTopic(code);
      const leaveTopic = role === 'host' ? `${base}/h` : `${base}/c/${id}`;
      relay.publish(leaveTopic, JSON.stringify({ f: id, k: 'leave' } satisfies RelayEnvelope));
      relay.close();
    }
    this.relay = null;

    for (const pid of Array.from(this.peers)) {
      this.cb.onPeerLeave(pid);
    }
    this.peers.clear();
    this.hostConfirmed = false;
    this.hostLoading = false;
    this.assignedSlot = null;
    this.role = 'solo';
    this.roomCode = null;
    this.hostPeerId = null;
    this.cb.onStatus('Solo mode — host or join a squad code.', null, 1, 'solo');
  }
}
