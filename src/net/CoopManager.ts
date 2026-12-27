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

  public host(): void {
    this.disconnect();
    const code = randomRoomCode();
    this.role = 'host';
    this.roomCode = code;
    this.cb.onStatus('Creating squad lobby...', code, 1, 'host');

    void import('peerjs')
      .then(({ default: Peer }) => {
        if (this.role !== 'host' || this.roomCode !== code) return;
        const peer = new Peer(`${PEER_PREFIX}${code}`, {
          debug: 0,
          config: { iceServers: getIceServers() },
        });
        this.peer = peer;

        peer.on('open', (id) => {
          this.localId = id;
          this.hostPeerId = id;
          this.cb.onStatus(`Lobby ready — share code ${code}`, code, this.connectedCount, 'host');
        });

        peer.on('connection', (conn) => {
          if (this.conns.size >= 3) {
            conn.close();
            return;
          }
          this.attachConnection(conn);
        });

        peer.on('error', (err) => {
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
    this.role = 'client';
    this.roomCode = code;
    this.hostPeerId = `${PEER_PREFIX}${code}`;
    this.cb.onStatus(`Connecting to ${code}...`, code, 1, 'client');

    void import('peerjs')
      .then(({ default: Peer }) => {
        if (this.role !== 'client' || this.roomCode !== code) return;
        const peer = new Peer({
          debug: 0,
          config: { iceServers: getIceServers() },
        });
        this.peer = peer;

        peer.on('open', (id) => {
          this.localId = id;
          const conn = peer.connect(`${PEER_PREFIX}${code}`, { reliable: true });
          this.attachConnection(conn);
        });

        peer.on('error', (err) => {
          this.cb.onStatus(`Unable to reach ${code}: ${err.message}`, code, this.connectedCount, 'client');
        });
      })
      .catch((err) => {
        this.cb.onStatus(`PeerJS error: ${String(err)}`, null, 1, 'solo');
        this.role = 'solo';
        this.roomCode = null;
      });
  }

  private attachConnection(conn: DataConnection): void {
    conn.on('open', () => {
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
