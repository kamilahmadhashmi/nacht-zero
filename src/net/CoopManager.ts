import Peer, { type DataConnection } from 'peerjs';
import type { MapId, WeaponId } from '../game/types';

export type CoopRole = 'solo' | 'host' | 'client';

export interface RemotePlayerState {
  id: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  hp: number;
  weaponId: WeaponId;
  alive: boolean;
  lastSeen: number;
}

export type CoopMessage =
  | { type: 'welcome'; mapId: MapId; round: number; powerOn: boolean; openDoors: string[] }
  | { type: 'pose'; id: string; x: number; y: number; z: number; yaw: number; hp: number; weaponId: WeaponId; alive: boolean }
  | { type: 'shot'; id: string; fx: number; fy: number; fz: number; tx: number; ty: number; tz: number; color: number }
  | { type: 'door'; doorId: string }
  | { type: 'power' }
  | { type: 'round'; round: number };

export interface CoopCallbacks {
  onStatus: (status: string, code: string | null, count: number, role: CoopRole) => void;
  onMessage: (msg: CoopMessage, fromId: string) => void;
  onPeerLeave: (id: string) => void;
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

/**
 * Serverless WebRTC co-op manager powered by `PeerJS` (zero backend required —
 * runs cleanly on GitHub Pages for up to 4 players via 5-character room codes).
 */
export class CoopManager {
  private readonly cb: CoopCallbacks;
  private peer: Peer | null = null;
  private conns = new Map<string, DataConnection>();
  public role: CoopRole = 'solo';
  public roomCode: string | null = null;
  public localId = 'local';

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

    try {
      const peer = new Peer(`${PEER_PREFIX}${code}`, { debug: 0 });
      this.peer = peer;

      peer.on('open', (id) => {
        this.localId = id;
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
    } catch (err) {
      this.cb.onStatus(`PeerJS init failed: ${String(err)}`, null, 1, 'solo');
      this.role = 'solo';
      this.roomCode = null;
    }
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
    this.cb.onStatus(`Connecting to ${code}...`, code, 1, 'client');

    try {
      const peer = new Peer({ debug: 0 });
      this.peer = peer;

      peer.on('open', (id) => {
        this.localId = id;
        const conn = peer.connect(`${PEER_PREFIX}${code}`, { reliable: false });
        this.attachConnection(conn);
      });

      peer.on('error', (err) => {
        this.cb.onStatus(`Unable to reach ${code}: ${err.message}`, code, this.connectedCount, 'client');
      });
    } catch (err) {
      this.cb.onStatus(`PeerJS error: ${String(err)}`, null, 1, 'solo');
      this.role = 'solo';
      this.roomCode = null;
    }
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
    });

    conn.on('data', (raw) => {
      if (!raw || typeof raw !== 'object') return;
      const msg = raw as CoopMessage;
      // Host relays messages to other connected squadmates
      if (this.role === 'host') {
        for (const [peerId, other] of this.conns) {
          if (peerId !== conn.peer && other.open) other.send(msg);
        }
      }
      this.cb.onMessage(msg, conn.peer);
    });

    const onClose = (): void => {
      if (this.conns.delete(conn.peer)) {
        this.cb.onPeerLeave(conn.peer);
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

  public broadcast(msg: CoopMessage): void {
    if (this.role === 'solo') return;
    for (const conn of this.conns.values()) {
      if (conn.open) {
        try {
          conn.send(msg);
        } catch {
          // Ignore transient closed data channels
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
    this.cb.onStatus('Solo mode — host or join a squad code.', null, 1, 'solo');
  }
}
