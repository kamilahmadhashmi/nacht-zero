import type { DataConnection, default as PeerType } from 'peerjs';
import { CLIENT_RELAY_ALLOWED, parseCoopMessage, type CoopMessage } from './CoopProtocol';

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
const PEER_PREFIX = 'nacht-zero-coop-';
const CONNECT_TIMEOUT_MS = 15000;

function randomRoomCode(): string {
  let out = '';
  for (let i = 0; i < 5; i++) {
    out += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  }
  return out;
}

function getIceServers(): RTCIceServer[] {
  const servers: RTCIceServer[] = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
    { urls: 'stun:stun.cloudflare.com:3478' },
  ];
  const turnUrl = import.meta.env.VITE_TURN_URL;
  if (turnUrl) {
    servers.push({
      urls: turnUrl,
      username: import.meta.env.VITE_TURN_USER,
      credential: import.meta.env.VITE_TURN_CREDENTIAL,
    });
  }
  return servers;
}

function hasConfiguredTurn(servers: RTCIceServer[]): boolean {
  return servers.some((s) => {
    const urls = Array.isArray(s.urls) ? s.urls : [s.urls];
    return urls.some((u) => /^turns?:/i.test(u));
  });
}

async function resolveIceServers(): Promise<RTCIceServer[]> {
  const fallback = getIceServers();
  if (hasConfiguredTurn(fallback)) return fallback;
  // Support optional serverless ephemeral TURN endpoint (keeps API keys off the client bundle)
  try {
    const ctrl = new AbortController();
    const timer = window.setTimeout(() => ctrl.abort(), 2200);
    const res = await fetch('/api/ice', { signal: ctrl.signal });
    window.clearTimeout(timer);
    if (!res.ok) return fallback;
    const data = (await res.json()) as { iceServers?: RTCIceServer[] };
    if (Array.isArray(data?.iceServers) && data.iceServers.length > 0) {
      return [...data.iceServers, ...fallback];
    }
  } catch {
    // No /api/ice configured (e.g. GitHub Pages / localhost) — fall back to STUN
  }
  return fallback;
}

/**
 * Serverless WebRTC co-op manager powered by `PeerJS` (zero backend required —
 * runs cleanly on GitHub Pages for up to 4 players via 5-character room codes).
 * Uses `reliable: true` for discrete state safety and strictly validates/filters
 * incoming packets via `parseCoopMessage()` and `CLIENT_RELAY_ALLOWED`.
 */
export class CoopManager {
  private readonly cb: CoopCallbacks;
  private peer: PeerType | null = null;
  private conns = new Map<string, DataConnection>();
  private connectTimer: number | null = null;
  private destroying = false;
  private hasTurn = false;
  private hostRetries = 0;
  public role: CoopRole = 'solo';
  public roomCode: string | null = null;
  public localId = 'local';
  public hostPeerId: string | null = null;

  constructor(cb: CoopCallbacks) {
    this.cb = cb;
  }

  public get connectedCount(): number {
    return this.role === 'solo' ? 1 : 1 + this.conns.size;
  }

  public host(isRetry = false): void {
    if (!isRetry) this.hostRetries = 0;
    this.disconnect();
    this.destroying = false;
    const code = randomRoomCode();
    this.role = 'host';
    this.roomCode = code;
    this.cb.onStatus('Creating squad lobby...', code, 1, 'host');

    void Promise.all([import('peerjs'), resolveIceServers()])
      .then(([{ default: Peer }, iceServers]) => {
        if (this.role !== 'host' || this.roomCode !== code || this.destroying) return;
        this.hasTurn = hasConfiguredTurn(iceServers);
        const peer = new Peer(`${PEER_PREFIX}${code}`, {
          debug: 0,
          config: { iceServers, iceCandidatePoolSize: 8 },
        });
        this.peer = peer;

        peer.on('open', (id) => {
          this.localId = id;
          this.hostPeerId = id;
          const note = this.hasTurn ? '' : ' (same network / STUN only)';
          this.cb.onStatus(`Lobby ready — share code ${code}${note}`, code, this.connectedCount, 'host');
        });

        peer.on('connection', (conn) => {
          if (this.conns.size >= 3) {
            conn.close();
            return;
          }
          this.attachConnection(conn);
        });

        peer.on('disconnected', () => {
          if (this.destroying || !this.peer || this.peer.destroyed) return;
          this.cb.onStatus(`Reconnecting lobby ${code}...`, code, this.connectedCount, 'host');
          try {
            this.peer.reconnect();
          } catch {
            // ignore transient signaling reconnect failures
          }
        });

        peer.on('error', (err) => {
          if (err.type === 'unavailable-id' && this.hostRetries < 3) {
            this.hostRetries++;
            this.host(true);
            return;
          }
          this.cb.onStatus(`Error: ${err.message}`, code, this.connectedCount, 'host');
        });
      })
      .catch((err) => {
        this.cb.onStatus(`PeerJS init failed: ${String(err)}`, null, 1, 'solo');
        this.role = 'solo';
        this.roomCode = null;
      });
  }

  public join(rawCode: string): void {
    const code = rawCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (code.length < 4) {
      this.cb.onStatus('Enter a valid 5-character squad code.', null, 1, 'solo');
      return;
    }
    this.disconnect();
    this.destroying = false;
    this.role = 'client';
    this.roomCode = code;
    this.hostPeerId = `${PEER_PREFIX}${code}`;
    this.cb.onStatus(`Connecting to ${code}...`, code, 1, 'client');

    this.connectTimer = window.setTimeout(() => {
      this.connectTimer = null;
      if (this.role === 'client' && this.roomCode === code && this.conns.size === 0) {
        const hint = this.hasTurn
          ? `Could not reach ${code}. Verify the host tab is open and try again.`
          : `Timed out reaching ${code}. Different Wi-Fi / mobile networks need a TURN relay — try same Wi-Fi or configure TURN env vars on Vercel.`;
        this.cb.onStatus(hint, code, 1, 'client');
      }
    }, CONNECT_TIMEOUT_MS);

    void Promise.all([import('peerjs'), resolveIceServers()])
      .then(([{ default: Peer }, iceServers]) => {
        if (this.role !== 'client' || this.roomCode !== code || this.destroying) return;
        this.hasTurn = hasConfiguredTurn(iceServers);
        const peer = new Peer({
          debug: 0,
          config: { iceServers, iceCandidatePoolSize: 8 },
        });
        this.peer = peer;

        peer.on('open', (id) => {
          this.localId = id;
          const conn = peer.connect(`${PEER_PREFIX}${code}`, { reliable: true });
          this.attachConnection(conn);
        });

        peer.on('disconnected', () => {
          if (this.destroying || !this.peer || this.peer.destroyed) return;
          try {
            this.peer.reconnect();
          } catch {
            // ignore
          }
        });

        peer.on('error', (err) => {
          this.clearConnectTimer();
          if (err.type === 'peer-unavailable') {
            this.cb.onStatus(
              `Room ${code} not found — check the code and make sure the host tab stays open.`,
              code,
              this.connectedCount,
              'client'
            );
            return;
          }
          this.cb.onStatus(`Unable to reach ${code}: ${err.message}`, code, this.connectedCount, 'client');
        });
      })
      .catch((err) => {
        this.clearConnectTimer();
        this.cb.onStatus(`PeerJS error: ${String(err)}`, null, 1, 'solo');
        this.role = 'solo';
        this.roomCode = null;
      });
  }

  private clearConnectTimer(): void {
    if (this.connectTimer !== null) {
      window.clearTimeout(this.connectTimer);
      this.connectTimer = null;
    }
  }

  private attachConnection(conn: DataConnection): void {
    conn.on('open', () => {
      this.clearConnectTimer();
      this.conns.set(conn.peer, conn);
      this.cb.onStatus(
        this.role === 'host'
          ? `Squad active (${this.connectedCount}/4) — code ${this.roomCode}`
          : `Connected to squad ${this.roomCode} (${this.connectedCount}/4)`,
        this.roomCode,
        this.connectedCount,
        this.role
      );
      this.cb.onPeerJoin?.(conn.peer);
    });

    // Detect silent NAT/firewall ICE failure right away instead of hanging forever
    const pc = (conn as DataConnection & { peerConnection?: RTCPeerConnection }).peerConnection;
    if (pc && typeof pc.addEventListener === 'function') {
      pc.addEventListener('iceconnectionstatechange', () => {
        if (pc.iceConnectionState === 'failed' && !conn.open) {
          this.clearConnectTimer();
          const hint = this.hasTurn
            ? `Connection to ${this.roomCode ?? 'squad'} failed (ICE). Try rejoining.`
            : `Network/NAT blocked direct P2P to ${this.roomCode ?? 'squad'} — configure a TURN relay on Vercel or use the same Wi-Fi.`;
          this.cb.onStatus(hint, this.roomCode, this.connectedCount, this.role);
        }
      });
    }

    conn.on('data', (raw) => {
      const msg = parseCoopMessage(raw);
      if (!msg) return;
      // Host validates authority before relaying safe peer-shared events to other squadmates
      if (this.role === 'host' && CLIENT_RELAY_ALLOWED.has(msg.type)) {
        this.broadcastExcept(conn.peer, msg);
      }
      this.cb.onMessage(msg, conn.peer);
    });

    let closed = false;
    const onClose = (): void => {
      if (closed) return;
      closed = true;
      const wasHostLink = this.role === 'client' && conn.peer === this.hostPeerId;
      if (this.conns.delete(conn.peer)) {
        this.cb.onPeerLeave(conn.peer);
        if (wasHostLink) {
          this.disconnect();
          this.cb.onHostDisconnect?.();
          return;
        }
        this.cb.onStatus(
          this.role === 'solo' ? 'Solo mode' : `Squad (${this.connectedCount}/4) — code ${this.roomCode}`,
          this.roomCode,
          this.connectedCount,
          this.role
        );
      }
    };
    conn.on('close', onClose);
    conn.on('error', onClose);
  }

  public sendTo(peerId: string, msg: CoopMessage): void {
    if (this.role === 'solo') return;
    const conn = this.conns.get(peerId);
    if (conn && conn.open) {
      try {
        conn.send(msg);
      } catch {
        // Ignore transient closed data channel
      }
    }
  }

  public broadcastExcept(excludePeerId: string, msg: CoopMessage): void {
    if (this.role === 'solo') return;
    for (const [id, conn] of this.conns) {
      if (id !== excludePeerId && conn.open) {
        try {
          conn.send(msg);
        } catch {
          // Ignore transient closed data channel
        }
      }
    }
  }

  public broadcast(msg: CoopMessage): void {
    if (this.role === 'solo') return;
    for (const conn of this.conns.values()) {
      if (conn.open) {
        try {
          conn.send(msg);
        } catch {
          // Ignore transient closed data channel
        }
      }
    }
  }

  public disconnect(): void {
    this.destroying = true;
    this.clearConnectTimer();
    for (const id of Array.from(this.conns.keys())) {
      try {
        this.conns.get(id)?.close();
      } catch {
        // Ignore
      }
      this.cb.onPeerLeave(id);
    }
    this.conns.clear();
    if (this.peer) {
      try {
        this.peer.destroy();
      } catch {
        // Ignore
      }
      this.peer = null;
    }
    this.role = 'solo';
    this.roomCode = null;
    this.hostPeerId = null;
    this.cb.onStatus('Solo mode — host or join a squad code.', null, 1, 'solo');
  }
}
