import type { DifficultyConfig, DifficultyId, GameSettings, PerkDef, PerkId, WeaponDef, WeaponId } from './types';

export const WEAPONS: Record<WeaponId, WeaponDef> = {
  ironhand: {
    id: 'ironhand',
    name: 'IRONHAND M11',
    papName: 'DUALBREAKER',
    category: 'pistol',
    magSize: 8,
    maxReserve: 80,
    damage: 32,
    papDamage: 165,
    headshotMult: 2.5,
    fireRate: 5.2,
    papFireRateMult: 1.25,
    reloadTime: 1.45,
    automatic: false,
    pellets: 1,
    spread: 0.018,
    adsSpread: 0.004,
    recoilPitch: 0.024,
    recoilYaw: 0.008,
    range: 65,
    wallCost: 200,
    ammoCost: 100,
    papAmmoCost: 2250,
    boxWeight: 0,
    moveSpeedMult: 1.0,
    adsFov: 60,
    tracerColor: 0xffd584,
    papTracerColor: 0xff5a36,
    muzzleColor: 0xffb347,
    papExplosiveRadius: 3.4,
    bodyColor: 0x3b3d40,
    accentColor: 0x73563c,
  },
  stahl: {
    id: 'stahl',
    name: 'STAHL K98',
    papName: 'THUNDERBOLT',
    category: 'rifle',
    magSize: 5,
    maxReserve: 45,
    damage: 118,
    papDamage: 380,
    headshotMult: 3.2,
    fireRate: 1.05,
    papFireRateMult: 2.1,
    reloadTime: 2.3,
    automatic: false,
    pellets: 1,
    spread: 0.024,
    adsSpread: 0.001,
    recoilPitch: 0.052,
    recoilYaw: 0.01,
    range: 110,
    wallCost: 250,
    ammoCost: 125,
    papAmmoCost: 2250,
    boxWeight: 0,
    moveSpeedMult: 0.96,
    adsFov: 44,
    tracerColor: 0xffe29c,
    papTracerColor: 0x62f6ff,
    muzzleColor: 0xffcc66,
    bodyColor: 0x2c2f33,
    accentColor: 0x6b4423,
  },
  viper: {
    id: 'viper',
    name: 'VIPER MP-40',
    papName: 'TEMPEST-X',
    category: 'smg',
    magSize: 32,
    maxReserve: 192,
    damage: 44,
    papDamage: 115,
    headshotMult: 2.4,
    fireRate: 9.2,
    papFireRateMult: 1.25,
    reloadTime: 1.9,
    automatic: true,
    pellets: 1,
    spread: 0.028,
    adsSpread: 0.009,
    recoilPitch: 0.018,
    recoilYaw: 0.012,
    range: 52,
    wallCost: 500,
    ammoCost: 250,
    papAmmoCost: 2250,
    boxWeight: 10,
    moveSpeedMult: 1.0,
    adsFov: 56,
    tracerColor: 0xffd17a,
    papTracerColor: 0x4ef0d0,
    muzzleColor: 0xffaa44,
    bodyColor: 0x2d3035,
    accentColor: 0x4a453f,
  },
  trencher: {
    id: 'trencher',
    name: 'TRENCHER M97',
    papName: 'HELLSWEEPER',
    category: 'shotgun',
    magSize: 6,
    maxReserve: 42,
    damage: 34,
    papDamage: 62,
    headshotMult: 1.85,
    fireRate: 1.45,
    papFireRateMult: 1.35,
    reloadTime: 2.25,
    automatic: false,
    pellets: 8,
    papPellets: 12,
    spread: 0.082,
    adsSpread: 0.056,
    recoilPitch: 0.068,
    recoilYaw: 0.018,
    range: 26,
    wallCost: 750,
    ammoCost: 375,
    papAmmoCost: 2250,
    boxWeight: 9,
    moveSpeedMult: 0.96,
    adsFov: 58,
    tracerColor: 0xffbc61,
    papTracerColor: 0xff4b1f,
    muzzleColor: 0xff8c2b,
    bodyColor: 0x313438,
    accentColor: 0x704224,
  },
  valkyrie: {
    id: 'valkyrie',
    name: 'VALKYRIE STG',
    papName: 'ARCHANGEL',
    category: 'ar',
    magSize: 30,
    maxReserve: 180,
    damage: 66,
    papDamage: 165,
    headshotMult: 2.6,
    fireRate: 8.1,
    papFireRateMult: 1.2,
    reloadTime: 2.1,
    automatic: true,
    pellets: 1,
    spread: 0.022,
    adsSpread: 0.005,
    recoilPitch: 0.022,
    recoilYaw: 0.011,
    range: 80,
    wallCost: 900,
    ammoCost: 450,
    papAmmoCost: 2250,
    boxWeight: 12,
    moveSpeedMult: 0.94,
    adsFov: 50,
    tracerColor: 0xffe094,
    papTracerColor: 0xa78bfa,
    muzzleColor: 0xffb347,
    bodyColor: 0x26282b,
    accentColor: 0x5c3c24,
  },
  buzzsaw: {
    id: 'buzzsaw',
    name: 'BUZZSAW 71',
    papName: 'ANNIHILATOR',
    category: 'smg',
    magSize: 71,
    maxReserve: 355,
    damage: 42,
    papDamage: 105,
    headshotMult: 2.5,
    fireRate: 14.5,
    papFireRateMult: 1.2,
    reloadTime: 2.55,
    automatic: true,
    pellets: 1,
    spread: 0.036,
    adsSpread: 0.012,
    recoilPitch: 0.014,
    recoilYaw: 0.014,
    range: 56,
    wallCost: 1250,
    ammoCost: 625,
    papAmmoCost: 2250,
    boxWeight: 14,
    moveSpeedMult: 0.98,
    adsFov: 55,
    tracerColor: 0xffd275,
    papTracerColor: 0xf43f5e,
    muzzleColor: 0xffb74d,
    bodyColor: 0x2e3136,
    accentColor: 0x7b4c28,
  },
  wraith: {
    id: 'wraith',
    name: 'WRAITH MG-42',
    papName: 'LEVIATHAN',
    category: 'lmg',
    magSize: 100,
    maxReserve: 400,
    damage: 78,
    papDamage: 195,
    headshotMult: 2.4,
    fireRate: 12.0,
    papFireRateMult: 1.15,
    reloadTime: 3.35,
    automatic: true,
    pellets: 1,
    spread: 0.034,
    adsSpread: 0.01,
    recoilPitch: 0.019,
    recoilYaw: 0.015,
    range: 85,
    wallCost: 1750,
    ammoCost: 875,
    papAmmoCost: 2250,
    boxWeight: 12,
    moveSpeedMult: 0.87,
    adsFov: 52,
    tracerColor: 0xffe4a1,
    papTracerColor: 0xff7043,
    muzzleColor: 0xff9f40,
    bodyColor: 0x22252a,
    accentColor: 0x4b5563,
  },
  solaris: {
    id: 'solaris',
    name: 'SOLARIS RAY-X',
    papName: 'SOLARIS MK-II',
    category: 'wonder',
    magSize: 20,
    maxReserve: 140,
    damage: 340,
    papDamage: 720,
    headshotMult: 1.5,
    fireRate: 3.2,
    papFireRateMult: 1.35,
    reloadTime: 2.1,
    automatic: true,
    pellets: 1,
    spread: 0.01,
    adsSpread: 0.002,
    recoilPitch: 0.028,
    recoilYaw: 0.006,
    range: 95,
    wallCost: 3000,
    ammoCost: 1500,
    papAmmoCost: 2500,
    boxWeight: 8,
    moveSpeedMult: 1.0,
    adsFov: 56,
    tracerColor: 0x34d399,
    papTracerColor: 0xff2e54,
    muzzleColor: 0x10b981,
    explosiveRadius: 4.2,
    papExplosiveRadius: 5.2,
    bodyColor: 0x7f1d1d,
    accentColor: 0x10b981,
  },
  volt: {
    id: 'volt',
    name: 'TESLA-9 VOLT',
    papName: 'STORMFORGE DG-3',
    category: 'wonder',
    magSize: 4,
    maxReserve: 24,
    damage: 9999,
    papDamage: 9999,
    headshotMult: 1.0,
    fireRate: 1.25,
    papFireRateMult: 1.3,
    reloadTime: 2.9,
    automatic: false,
    pellets: 1,
    spread: 0.008,
    adsSpread: 0.001,
    recoilPitch: 0.044,
    recoilYaw: 0.008,
    range: 70,
    wallCost: 4250,
    ammoCost: 2125,
    papAmmoCost: 2750,
    boxWeight: 6,
    moveSpeedMult: 0.94,
    adsFov: 52,
    tracerColor: 0x38bdf8,
    papTracerColor: 0xa855f7,
    muzzleColor: 0x0ea5e9,
    chainCount: 5,
    papChainCount: 9,
    bodyColor: 0x1e293b,
    accentColor: 0x38bdf8,
  },
};

export const BOX_WEAPONS: WeaponId[] = (Object.values(WEAPONS) as WeaponDef[])
  .filter((w) => w.boxWeight > 0)
  .map((w) => w.id);

export const PERKS: Record<PerkId, PerkDef> = {
  juggernog: {
    id: 'juggernog',
    name: 'IRONBLOOD TONIC',
    shortName: 'JUG',
    cost: 1250,
    color: 0xdc2626,
    hex: '#dc2626',
    description: 'MAX HP 100 → 250',
  },
  speedcola: {
    id: 'speedcola',
    name: 'QUICKSILVER BREW',
    shortName: 'SPD',
    cost: 1500,
    color: 0x16a34a,
    hex: '#16a34a',
    description: '50% FASTER RELOAD',
  },
  doubletap: {
    id: 'doubletap',
    name: 'BRASS OVERDRIVE',
    shortName: 'DT2',
    cost: 1000,
    color: 0xea580c,
    hex: '#ea580c',
    description: '+35% ROF & +25% DMG',
  },
  quickrevive: {
    id: 'quickrevive',
    name: 'LAZARUS SERUM',
    shortName: 'REV',
    cost: 250,
    color: 0x2563eb,
    hex: '#2563eb',
    description: 'SELF-REVIVE (MAX 3)',
  },
  staminup: {
    id: 'staminup',
    name: 'MARATHON ELIXIR',
    shortName: 'STM',
    cost: 1000,
    color: 0xd97706,
    hex: '#d97706',
    description: '+25% SPRINT & STAMINA',
  },
};

export const DIFFICULTIES: Record<DifficultyId, DifficultyConfig> = {
  recruit: {
    id: 'recruit',
    label: 'RECRUIT',
    subtitle: 'Relaxed survival, softer hits, boosted economy',
    healthMult: 0.62,
    speedMult: 0.78,
    damagePerHit: 22,
    pointsMult: 1.4,
    spawnCapBonus: -5,
  },
  soldier: {
    id: 'soldier',
    label: 'SOLDIER',
    subtitle: 'Classic 2-hit survival balance',
    healthMult: 1.0,
    speedMult: 1.0,
    damagePerHit: 50,
    pointsMult: 1.0,
    spawnCapBonus: 0,
  },
  nightmare: {
    id: 'nightmare',
    label: 'NIGHTMARE',
    subtitle: 'Relentless sprinters, lethal brutes',
    healthMult: 1.35,
    speedMult: 1.15,
    damagePerHit: 55,
    pointsMult: 1.0,
    spawnCapBonus: 6,
  },
};

export const DEFAULT_SETTINGS: GameSettings = {
  sensitivity: 1.0,
  fov: 76,
  invertY: false,
  masterVolume: 0.78,
  sfxVolume: 0.85,
  creatureVolume: 0.85,
  ambienceVolume: 0.55,
  uiVolume: 0.65,
  musicVolume: 0.45,
  muted: false,
  audioReducedIntensity: false,
  directionalCaptions: false,
  graphics: 'auto',
  frameCap: '60',
  horrorIntensity: 'full',
  visualStyle: 'ps2',
  showCrosshair: true,
  reducedMotion: false,
  reducedFlashing: false,
  brightness: 1.0,
  touchSensitivity: 1.0,
  difficulty: 'soldier',
  mapId: 'depot',
};

export const MYSTERY_BOX_COST = 475;
export const PACK_A_PUNCH_COST = 2500;
export const BASE_PLAYER_HEALTH = 100;
export const JUG_PLAYER_HEALTH = 250;
export const PLAYER_EYE_HEIGHT = 1.68;
export const PLAYER_CROUCH_HEIGHT = 1.1;
export const PLAYER_RADIUS = 0.42;
export const MAX_GRENADES = 5;
export const GRENADE_COST = 50;
export const DEFAULT_MEDKITS = 5;
export const MAX_MEDKITS = 5;
export const MEDKIT_COST = 50;

/**
 * Authentic CoD:WaW / NZ:P inspired zombie health scaling.
 * Round 1: 150 HP, Round 5: 550 HP, Round 10: ~1050 HP, then exponential *1.1x.
 */
export function computeZombieHealth(round: number, healthMult = 1.0): number {
  let base: number;
  if (round <= 1) base = 150;
  else if (round <= 9) base = 150 + (round - 1) * 100;
  else base = Math.round(950 * Math.pow(1.1, round - 9));
  return Math.max(50, Math.round(base * healthMult));
}

export function computeZombiesInRound(round: number, isHoundRound: boolean): number {
  if (isHoundRound) return Math.min(18, 4 + Math.floor(round * 0.9));
  if (round <= 4) return 4 + round * 2;
  return Math.min(54, Math.round(10 + round * 2.8 + Math.pow(round, 1.12)));
}

export function computeMaxActiveZombies(round: number, bonus = 0): number {
  return Math.max(6, Math.min(28, 8 + Math.floor(round * 1.4) + bonus));
}

export function computeZombieSpeed(round: number, speedMult = 1.0): number {
  if (round <= 1) return 1.65 * speedMult;
  if (round === 2) return 2.15 * speedMult;
  if (round <= 4) return (2.4 + (round - 2) * 0.42) * speedMult;
  return Math.min(5.2, (3.25 + (round - 4) * 0.22) * speedMult);
}

/** Hounds completely bypass electrical arc barriers without damage or stun. */
export function isZombieImmuneToTrap(archetype: import('./types').ZombieArchetype): boolean {
  return archetype === 'hound';
}

export interface HoundCombatStats {
  hp: number;
  speed: number;
  damage: number;
  attackCooldown: number;
  attackRange: number;
  attackWindup: number;
  chaseAccel: number;
}

/** Balanced high-threat stats for infected hounds (faster, deadlier, readable lunge). */
export function computeHoundStats(round: number, diff: DifficultyConfig): HoundCombatStats {
  const baseHp = computeZombieHealth(round, diff.healthMult);
  const baseSpd = computeZombieSpeed(round, diff.speedMult);
  return {
    hp: Math.round(baseHp * 0.72),
    speed: Math.min(7.4, baseSpd * 1.72),
    damage: Math.max(32, Math.round(diff.damagePerHit * 1.28)),
    attackCooldown: 0.68,
    attackRange: 1.68,
    attackWindup: 0.24,
    chaseAccel: 11.5,
  };
}

/** Permanent default atmosphere (formerly Round 5 fog) applied to every level. */
export const DEFAULT_LEVEL_FOG_COLOR = 0x090f17;
export const DEFAULT_LEVEL_FOG_MULT = 2.35;
/** Every 5th round multiplies the default fog density by 3x. */
export const FIFTH_ROUND_FOG_MULT = 3.0;

export function isFifthRoundFog(round: number): boolean {
  return round > 0 && round % 5 === 0;
}

export function getLevelFogDensity(baseFogDensity: number, round: number): number {
  const defaultDensity = baseFogDensity * DEFAULT_LEVEL_FOG_MULT;
  return isFifthRoundFog(round) ? defaultDensity * FIFTH_ROUND_FOG_MULT : defaultDensity;
}

export function pickRandomBoxWeapon(currentIds: WeaponId[]): WeaponId {
  const pool = BOX_WEAPONS.filter((id) => !currentIds.includes(id));
  const candidates = pool.length > 0 ? pool : BOX_WEAPONS;
  let total = 0;
  for (const id of candidates) total += WEAPONS[id].boxWeight;
  let roll = Math.random() * total;
  for (const id of candidates) {
    roll -= WEAPONS[id].boxWeight;
    if (roll <= 0) return id;
  }
  return candidates[0];
}
