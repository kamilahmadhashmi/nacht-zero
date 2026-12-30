import type { DifficultyId, MapId, PowerUpType, WeaponId, ZombieArchetype } from '../game/types';

export type ZombieSimState = 'approaching_window' | 'breaking_window' | 'vaulting' | 'chasing' | 'dying';
export type PlayerLifeState = 'alive' | 'downed' | 'dead';

/** Compact zombie network snapshot tuple: [id, archIdx, x, y, z, yaw, stateIdx, hp, maxHp] */
export type ZombieNetState = [
  id: number,
  archetypeIdx: number,
  x: number,
  y: number,
  z: number,
  yaw: number,
  stateIdx: number,
  hp: number,
  maxHp: number,
];

export type CoopMessage =
  | {
      type: 'welcome';
      mapId: MapId;
      difficulty: DifficultyId;
      round: number;
      zombiesToSpawn: number;
      powerOn: boolean;
      openDoors: string[];
      windowBoards: Record<string, number>;
      activeZombies: ZombieNetState[];
      started: boolean;
      slot?: number;
    }
  | { type: 'start'; mapId: MapId; difficulty: DifficultyId; spawnSlots?: Record<string, number> }
  | {
      type: 'pose';
      id: string;
      x: number;
      y: number;
      z: number;
      yaw: number;
      hp: number;
      weaponId: WeaponId;
      state: PlayerLifeState;
      revTargetId?: string;
    }
  | { type: 'shot'; id: string; fx: number; fy: number; fz: number; tx: number; ty: number; tz: number; color: number }
  | { type: 'hit'; shooterId: string; zombieId: number; damage: number; headshot: boolean; isKnife: boolean }
  | { type: 'zsnap'; seq: number; round: number; remaining: number; zombies: ZombieNetState[] }
  | { type: 'zdie'; zombieId: number; killerId: string; headshot: boolean; isKnife: boolean; x: number; y: number; z: number }
  | { type: 'zhit'; targetId: string; damage: number }
  | { type: 'pts'; targetId: string; amount: number; label?: string }
  | { type: 'door'; doorId: string }
  | { type: 'power' }
  | { type: 'board'; windowId: string; boardCount: number }
  | { type: 'trap'; active: boolean; timer: number }
  | { type: 'grenade'; id: string; x: number; y: number; z: number; vx: number; vy: number; vz: number }
  | { type: 'pu_spawn'; puId: number; puType: PowerUpType; x: number; z: number }
  | { type: 'pu_take'; puId: number; takerId: string; puType: PowerUpType }
  | { type: 'box'; state: 'spinning' | 'ready' | 'closing' | 'idle'; weaponId?: WeaponId }
  | { type: 'revive'; targetId: string; reviverId: string }
  | { type: 'round'; round: number; zombiesToSpawn: number }
  | { type: 'gameover' };

const ARCHETYPES: readonly ZombieArchetype[] = ['walker', 'runner', 'brute', 'crawler', 'bloated', 'hound'];
const ZOMBIE_STATES: readonly ZombieSimState[] = ['approaching_window', 'breaking_window', 'vaulting', 'chasing', 'dying'];
const MAP_IDS = new Set<string>(['depot']);
const DIFF_IDS = new Set<string>(['recruit', 'soldier', 'nightmare']);
const WEAPON_IDS = new Set<string>([
  'ironhand',
  'stahl',
  'viper',
  'trencher',
  'valkyrie',
  'buzzsaw',
  'wraith',
  'solaris',
  'volt',
]);
const POWERUP_IDS = new Set<string>(['max_ammo', 'insta_kill', 'double_points', 'nuke', 'carpenter']);
const PLAYER_STATES = new Set<string>(['alive', 'downed', 'dead']);
const BOX_STATES = new Set<string>(['spinning', 'ready', 'closing', 'idle']);

/** Message types a host is allowed to relay directly from one client to other peers. */
export const CLIENT_RELAY_ALLOWED = new Set<CoopMessage['type']>([
  'pose',
  'shot',
  'door',
  'power',
  'board',
  'trap',
  'grenade',
  'box',
  'revive',
]);

export function encodeArchetype(a: ZombieArchetype): number {
  const i = ARCHETYPES.indexOf(a);
  return i >= 0 ? i : 0;
}

export function decodeArchetype(idx: number): ZombieArchetype {
  if (!Number.isFinite(idx)) return 'walker';
  const i = Math.floor(idx);
  return i >= 0 && i < ARCHETYPES.length ? ARCHETYPES[i] : 'walker';
}

export function encodeZombieState(s: ZombieSimState): number {
  const i = ZOMBIE_STATES.indexOf(s);
  return i >= 0 ? i : 3;
}

export function decodeZombieState(idx: number): ZombieSimState {
  if (!Number.isFinite(idx)) return 'chasing';
  const i = Math.floor(idx);
  return i >= 0 && i < ZOMBIE_STATES.length ? ZOMBIE_STATES[i] : 'chasing';
}

export function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

export const SQUAD_SPAWN_OFFSETS: readonly { dx: number; dz: number }[] = [
  { dx: 0, dz: 0 },      // Slot 0: Host
  { dx: -1.7, dz: 0.7 }, // Slot 1: Teammate West-South
  { dx: 1.7, dz: 0.7 },  // Slot 2: Teammate East-South
  { dx: 0, dz: 1.6 },    // Slot 3: Teammate Center-South
];

/** Deterministic non-overlapping spawn offset for squad slots 0..3 inside Bay 04. */
export function getSquadSpawnOffset(slotIndex: number): { dx: number; dz: number } {
  const safe = Math.max(0, Math.min(SQUAD_SPAWN_OFFSETS.length - 1, Math.floor(slotIndex)));
  return SQUAD_SPAWN_OFFSETS[safe];
}

/** Distance below which a teammate avatar hides so it never clips inside the local FPS camera. */
export const TEAMMATE_CAMERA_CLIP_DIST = 0.85;

export function shouldShowRemoteAvatar(state: PlayerLifeState, distToCamera: number): boolean {
  return state !== 'dead' && distToCamera >= TEAMMATE_CAMERA_CLIP_DIST;
}

function isFin(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

function isStr(v: unknown, maxLen = 96): v is string {
  return typeof v === 'string' && v.length > 0 && v.length <= maxLen;
}

function parseZombieTuple(raw: unknown): ZombieNetState | null {
  if (!Array.isArray(raw) || raw.length !== 9) return null;
  for (let i = 0; i < 9; i++) {
    if (!isFin(raw[i])) return null;
  }
  const [id, arch, x, y, z, yaw, st, hp, maxHp] = raw as number[];
  if (id <= 0 || maxHp <= 0) return null;
  return [id, arch, x, y, z, yaw, st, hp, maxHp];
}

function parseZombieArray(raw: unknown): ZombieNetState[] | null {
  if (!Array.isArray(raw) || raw.length > 64) return null;
  const out: ZombieNetState[] = [];
  for (const item of raw) {
    const t = parseZombieTuple(item);
    if (!t) return null;
    out.push(t);
  }
  return out;
}

/**
 * Validates and normalizes incoming WebRTC peer payloads.
 * Returns `null` on malformed, non-finite, or unauthorized shapes.
 */
export function parseCoopMessage(raw: unknown): CoopMessage | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const m = raw as Record<string, unknown>;
  switch (m.type) {
    case 'welcome': {
      if (
        !isStr(m.mapId) || !MAP_IDS.has(m.mapId) ||
        !isStr(m.difficulty) || !DIFF_IDS.has(m.difficulty) ||
        !isFin(m.round) || m.round < 1 ||
        !isFin(m.zombiesToSpawn) || m.zombiesToSpawn < 0 ||
        typeof m.powerOn !== 'boolean' ||
        typeof m.started !== 'boolean' ||
        !Array.isArray(m.openDoors) ||
        !m.windowBoards || typeof m.windowBoards !== 'object'
      ) {
        return null;
      }
      const activeZombies = parseZombieArray(m.activeZombies);
      if (!activeZombies) return null;
      const openDoors = m.openDoors.filter((d): d is string => isStr(d, 48));
      const windowBoards: Record<string, number> = {};
      for (const [k, v] of Object.entries(m.windowBoards as Record<string, unknown>)) {
        if (isStr(k, 48) && isFin(v)) {
          windowBoards[k] = Math.max(0, Math.min(4, Math.floor(v)));
        }
      }
      const msg: CoopMessage = {
        type: 'welcome',
        mapId: m.mapId as MapId,
        difficulty: m.difficulty as DifficultyId,
        round: Math.floor(m.round),
        zombiesToSpawn: Math.floor(m.zombiesToSpawn),
        powerOn: m.powerOn,
        openDoors,
        windowBoards,
        activeZombies,
        started: m.started,
      };
      if (isFin(m.slot) && m.slot >= 1 && m.slot <= 3) msg.slot = Math.floor(m.slot);
      return msg;
    }
    case 'start': {
      if (!isStr(m.mapId) || !MAP_IDS.has(m.mapId) || !isStr(m.difficulty) || !DIFF_IDS.has(m.difficulty)) return null;
      const msg: CoopMessage = { type: 'start', mapId: m.mapId as MapId, difficulty: m.difficulty as DifficultyId };
      if (m.spawnSlots && typeof m.spawnSlots === 'object' && !Array.isArray(m.spawnSlots)) {
        const clean: Record<string, number> = {};
        for (const [k, v] of Object.entries(m.spawnSlots as Record<string, unknown>)) {
          if (isStr(k, 48) && isFin(v) && v >= 1 && v <= 3) clean[k] = Math.floor(v);
        }
        if (Object.keys(clean).length > 0) msg.spawnSlots = clean;
      }
      return msg;
    }
    case 'pose': {
      if (
        !isStr(m.id) ||
        !isFin(m.x) || !isFin(m.y) || !isFin(m.z) || !isFin(m.yaw) || !isFin(m.hp) ||
        !isStr(m.weaponId) || !WEAPON_IDS.has(m.weaponId) ||
        !isStr(m.state) || !PLAYER_STATES.has(m.state)
      ) {
        return null;
      }
      const msg: CoopMessage = {
        type: 'pose',
        id: m.id,
        x: m.x,
        y: m.y,
        z: m.z,
        yaw: m.yaw,
        hp: Math.max(0, m.hp),
        weaponId: m.weaponId as WeaponId,
        state: m.state as PlayerLifeState,
      };
      if (isStr(m.revTargetId)) msg.revTargetId = m.revTargetId;
      return msg;
    }
    case 'shot': {
      if (
        !isStr(m.id) ||
        !isFin(m.fx) || !isFin(m.fy) || !isFin(m.fz) ||
        !isFin(m.tx) || !isFin(m.ty) || !isFin(m.tz) ||
        !isFin(m.color)
      ) {
        return null;
      }
      return { type: 'shot', id: m.id, fx: m.fx, fy: m.fy, fz: m.fz, tx: m.tx, ty: m.ty, tz: m.tz, color: m.color >>> 0 };
    }
    case 'hit': {
      if (
        !isStr(m.shooterId) ||
        !isFin(m.zombieId) || m.zombieId <= 0 ||
        !isFin(m.damage) || m.damage <= 0 ||
        typeof m.headshot !== 'boolean' ||
        typeof m.isKnife !== 'boolean'
      ) {
        return null;
      }
      return {
        type: 'hit',
        shooterId: m.shooterId,
        zombieId: Math.floor(m.zombieId),
        damage: Math.min(1_000_000, m.damage),
        headshot: m.headshot,
        isKnife: m.isKnife,
      };
    }
    case 'zsnap': {
      if (!isFin(m.seq) || !isFin(m.round) || m.round < 1 || !isFin(m.remaining) || m.remaining < 0) return null;
      const zombies = parseZombieArray(m.zombies);
      if (!zombies) return null;
      return { type: 'zsnap', seq: Math.floor(m.seq), round: Math.floor(m.round), remaining: Math.floor(m.remaining), zombies };
    }
    case 'zdie': {
      if (
        !isFin(m.zombieId) || m.zombieId <= 0 ||
        !isStr(m.killerId) ||
        typeof m.headshot !== 'boolean' ||
        typeof m.isKnife !== 'boolean' ||
        !isFin(m.x) || !isFin(m.y) || !isFin(m.z)
      ) {
        return null;
      }
      return {
        type: 'zdie',
        zombieId: Math.floor(m.zombieId),
        killerId: m.killerId,
        headshot: m.headshot,
        isKnife: m.isKnife,
        x: m.x,
        y: m.y,
        z: m.z,
      };
    }
    case 'zhit': {
      if (!isStr(m.targetId) || !isFin(m.damage) || m.damage <= 0) return null;
      return { type: 'zhit', targetId: m.targetId, damage: Math.min(500, m.damage) };
    }
    case 'pts': {
      if (!isStr(m.targetId) || !isFin(m.amount) || m.amount <= 0) return null;
      const out: CoopMessage = { type: 'pts', targetId: m.targetId, amount: Math.min(10000, Math.round(m.amount)) };
      if (isStr(m.label, 48)) out.label = m.label;
      return out;
    }
    case 'door':
      return isStr(m.doorId, 48) ? { type: 'door', doorId: m.doorId } : null;
    case 'power':
      return { type: 'power' };
    case 'board':
      if (!isStr(m.windowId, 48) || !isFin(m.boardCount)) return null;
      return { type: 'board', windowId: m.windowId, boardCount: Math.max(0, Math.min(4, Math.floor(m.boardCount))) };
    case 'trap':
      if (typeof m.active !== 'boolean' || !isFin(m.timer)) return null;
      return { type: 'trap', active: m.active, timer: Math.max(0, Math.min(60, m.timer)) };
    case 'grenade':
      if (
        !isStr(m.id) ||
        !isFin(m.x) || !isFin(m.y) || !isFin(m.z) ||
        !isFin(m.vx) || !isFin(m.vy) || !isFin(m.vz)
      ) {
        return null;
      }
      return { type: 'grenade', id: m.id, x: m.x, y: m.y, z: m.z, vx: m.vx, vy: m.vy, vz: m.vz };
    case 'pu_spawn':
      if (!isFin(m.puId) || !isStr(m.puType) || !POWERUP_IDS.has(m.puType) || !isFin(m.x) || !isFin(m.z)) return null;
      return { type: 'pu_spawn', puId: Math.floor(m.puId), puType: m.puType as PowerUpType, x: m.x, z: m.z };
    case 'pu_take':
      if (!isFin(m.puId) || !isStr(m.takerId) || !isStr(m.puType) || !POWERUP_IDS.has(m.puType)) return null;
      return { type: 'pu_take', puId: Math.floor(m.puId), takerId: m.takerId, puType: m.puType as PowerUpType };
    case 'box': {
      if (!isStr(m.state) || !BOX_STATES.has(m.state)) return null;
      const out: CoopMessage = { type: 'box', state: m.state as 'spinning' | 'ready' | 'closing' | 'idle' };
      if (isStr(m.weaponId) && WEAPON_IDS.has(m.weaponId)) out.weaponId = m.weaponId as WeaponId;
      return out;
    }
    case 'revive':
      if (!isStr(m.targetId) || !isStr(m.reviverId)) return null;
      return { type: 'revive', targetId: m.targetId, reviverId: m.reviverId };
    case 'round':
      if (!isFin(m.round) || m.round < 1 || !isFin(m.zombiesToSpawn) || m.zombiesToSpawn < 0) return null;
      return { type: 'round', round: Math.floor(m.round), zombiesToSpawn: Math.floor(m.zombiesToSpawn) };
    case 'gameover':
      return { type: 'gameover' };
    default:
      return null;
  }
}

export function pickNearestAliveTarget(
  zX: number,
  zZ: number,
  players: readonly { id: string; x: number; z: number; alive: boolean }[]
): { id: string; x: number; z: number; dist: number } | null {
  let best: { id: string; x: number; z: number; dist: number } | null = null;
  let bestD2 = Number.POSITIVE_INFINITY;
  for (let i = 0; i < players.length; i++) {
    const p = players[i];
    if (!p.alive) continue;
    const dx = p.x - zX;
    const dz = p.z - zZ;
    const d2 = dx * dx + dz * dz;
    if (d2 < bestD2) {
      bestD2 = d2;
      best = { id: p.id, x: p.x, z: p.z, dist: Math.sqrt(d2) };
    }
  }
  return best;
}

export function isSquadWiped(players: readonly { state: PlayerLifeState }[]): boolean {
  if (players.length === 0) return true;
  for (let i = 0; i < players.length; i++) {
    if (players[i].state === 'alive') return false;
  }
  return true;
}
