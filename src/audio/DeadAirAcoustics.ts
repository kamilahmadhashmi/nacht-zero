import type { ZombieArchetype } from '../game/types';

export type FacilityZoneId = 'ward' | 'admin' | 'power' | 'bay' | 'boxcar' | 'tunnel' | 'vault' | 'yard';

export const FACILITY_ZONE_IDS: readonly FacilityZoneId[] = [
  'ward',
  'admin',
  'power',
  'bay',
  'boxcar',
  'tunnel',
  'vault',
  'yard',
];

export interface ZoneAcousticProfile {
  id: FacilityZoneId;
  label: string;
  isOutdoor: boolean;
  dims: { width: number; height: number; depth: number };
  materials: {
    left: string;
    right: string;
    front: string;
    back: string;
    down: string;
    up: string;
  };
  bunkerWet: number;
  outdoorWet: number;
  /** Distant underground structural vibration level (0..1) */
  rumbleGain: number;
  /** Low-frequency underground rumble pitch (Hz) */
  rumbleHz: number;
  /** Directional ventilation duct airflow level (0..1) */
  ventGain: number;
  /** Ventilation bandpass center frequency (Hz) */
  ventHz: number;
  /** 3D world position of the zone's active ventilation source */
  ventPos: { x: number; y: number; z: number };
  /** Metallic carriage/flooring harmonic resonance (0..1) */
  metalResGain: number;
  /** Machinery hum level that winds down cleanly on power loss (0..1) */
  machineryGain: number;
  /** Fundamental machinery pitch when powered (Hz) */
  machineryHz: number;
  /** Smooth crossfade time constant when entering zone (seconds) */
  transitionSec: number;
}

/**
 * Distinct acoustic identities for all 8 exact zones defined in `src/world/MapData.ts`.
 * Verified IDs: `ward`, `admin`, `power`, `bay`, `boxcar`, `tunnel`, `vault`, `yard`.
 */
export const ZONE_ACOUSTICS: Record<FacilityZoneId, ZoneAcousticProfile> = {
  ward: {
    id: 'ward',
    label: 'QUARANTINE WARD',
    isOutdoor: false,
    dims: { width: 7.3, height: 4.8, depth: 6.1 },
    materials: { left: 'ceramic-tile', right: 'ceramic-tile', front: 'glass-thin', back: 'brick-bare', down: 'linoleum-on-concrete', up: 'concrete-block-coarse' },
    bunkerWet: 0.29,
    outdoorWet: 0.03,
    rumbleGain: 0.04,
    rumbleHz: 39,
    ventGain: 0.14,
    ventHz: 620,
    ventPos: { x: -10.8, y: 3.1, z: -4.2 },
    metalResGain: 0.02,
    machineryGain: 0.04,
    machineryHz: 60,
    transitionSec: 0.45,
  },
  admin: {
    id: 'admin',
    label: 'DISPATCH OFFICE',
    isOutdoor: false,
    dims: { width: 7.3, height: 4.8, depth: 6.1 },
    materials: { left: 'plaster-smooth', right: 'plaster-smooth', front: 'glass-thin', back: 'brick-bare', down: 'linoleum-on-concrete', up: 'acoustic-ceiling-tiles' },
    bunkerWet: 0.19,
    outdoorWet: 0.03,
    rumbleGain: 0.03,
    rumbleHz: 42,
    ventGain: 0.1,
    ventHz: 780,
    ventPos: { x: 10.6, y: 3.0, z: -4.5 },
    metalResGain: 0.01,
    machineryGain: 0.05,
    machineryHz: 50,
    transitionSec: 0.42,
  },
  power: {
    id: 'power',
    label: 'GENERATOR HALL',
    isOutdoor: false,
    dims: { width: 8.4, height: 5.2, depth: 5.4 },
    materials: { left: 'concrete-block-coarse', right: 'concrete-block-coarse', front: 'brick-bare', back: 'brick-bare', down: 'concrete-block-coarse', up: 'metal' },
    bunkerWet: 0.31,
    outdoorWet: 0.04,
    rumbleGain: 0.09,
    rumbleHz: 46,
    ventGain: 0.16,
    ventHz: 490,
    ventPos: { x: 0.0, y: 3.6, z: -6.8 },
    metalResGain: 0.06,
    machineryGain: 0.2,
    machineryHz: 58,
    transitionSec: 0.5,
  },
  bay: {
    id: 'bay',
    label: 'LOADING BAY 04',
    isOutdoor: false,
    dims: { width: 23.0, height: 5.4, depth: 13.3 },
    materials: { left: 'concrete-block-coarse', right: 'concrete-block-coarse', front: 'brick-bare', back: 'brick-bare', down: 'concrete-block-coarse', up: 'metal' },
    bunkerWet: 0.26,
    outdoorWet: 0.05,
    rumbleGain: 0.05,
    rumbleHz: 36,
    ventGain: 0.11,
    ventHz: 540,
    ventPos: { x: -8.5, y: 4.2, z: 4.8 },
    metalResGain: 0.03,
    machineryGain: 0.06,
    machineryHz: 54,
    transitionSec: 0.55,
  },
  boxcar: {
    id: 'boxcar',
    label: 'CONTAINMENT BOXCAR',
    isOutdoor: false,
    dims: { width: 7.8, height: 2.8, depth: 2.8 },
    materials: { left: 'metal', right: 'metal', front: 'metal', back: 'metal', down: 'wood-panel', up: 'metal' },
    bunkerWet: 0.38,
    outdoorWet: 0.02,
    rumbleGain: 0.11,
    rumbleHz: 33,
    ventGain: 0.05,
    ventHz: 940,
    ventPos: { x: 3.2, y: 2.1, z: -15.2 },
    metalResGain: 0.2,
    machineryGain: 0.02,
    machineryHz: 48,
    transitionSec: 0.35,
  },
  tunnel: {
    id: 'tunnel',
    label: 'MAINTENANCE TUNNEL',
    isOutdoor: false,
    dims: { width: 4.9, height: 3.4, depth: 11.5 },
    materials: { left: 'metal', right: 'concrete-block-coarse', front: 'metal', back: 'metal', down: 'metal', up: 'metal' },
    bunkerWet: 0.35,
    outdoorWet: 0.03,
    rumbleGain: 0.13,
    rumbleHz: 31,
    ventGain: 0.19,
    ventHz: 410,
    ventPos: { x: 15.6, y: 2.6, z: -14.8 },
    metalResGain: 0.16,
    machineryGain: 0.08,
    machineryHz: 52,
    transitionSec: 0.45,
  },
  vault: {
    id: 'vault',
    label: 'CONTAINMENT CHAMBER',
    isOutdoor: false,
    dims: { width: 5.2, height: 4.6, depth: 3.7 },
    materials: { left: 'concrete-block-coarse', right: 'concrete-block-coarse', front: 'glass-thin', back: 'concrete-block-coarse', down: 'ceramic-tile', up: 'metal' },
    bunkerWet: 0.34,
    outdoorWet: 0.02,
    rumbleGain: 0.12,
    rumbleHz: 34,
    ventGain: 0.15,
    ventHz: 680,
    ventPos: { x: 0.0, y: 3.4, z: -22.8 },
    metalResGain: 0.09,
    machineryGain: 0.12,
    machineryHz: 62,
    transitionSec: 0.4,
  },
  yard: {
    id: 'yard',
    label: 'ASHEN SWITCHYARD',
    isOutdoor: true,
    dims: { width: 42.0, height: 18.0, depth: 26.0 },
    materials: { left: 'transparent', right: 'transparent', front: 'brick-bare', back: 'transparent', down: 'gravel', up: 'transparent' },
    bunkerWet: 0.06,
    outdoorWet: 0.3,
    rumbleGain: 0.06,
    rumbleHz: 29,
    ventGain: 0.04,
    ventHz: 340,
    ventPos: { x: -12.0, y: 3.2, z: -18.0 },
    metalResGain: 0.02,
    machineryGain: 0.03,
    machineryHz: 46,
    transitionSec: 0.65,
  },
};

export function resolveZoneAcousticProfile(zoneId: string): ZoneAcousticProfile {
  if (zoneId === 'chamber' || zoneId === 'containment') return ZONE_ACOUSTICS.vault;
  if (zoneId === 'switchyard') return ZONE_ACOUSTICS.yard;
  if (zoneId === 'sewers' || zoneId === 'cistern' || zoneId === 'sump' || zoneId === 'crosstunnel' || zoneId === 'airlock') {
    return ZONE_ACOUSTICS.tunnel;
  }
  return ZONE_ACOUSTICS[zoneId as FacilityZoneId] ?? ZONE_ACOUSTICS.bay;
}

export interface CreatureVocalProfile {
  pitchBase: number;
  pitchSpread: number;
  groanCooldownMs: number;
  stepIntervalSec: number;
  stepGain: number;
  breathGain: number;
  closePresenceDist: number;
  captionLabel: string;
}

export const CREATURE_VOCAL_PROFILES: Record<ZombieArchetype, CreatureVocalProfile> = {
  walker: { pitchBase: 0.96, pitchSpread: 0.12, groanCooldownMs: 900, stepIntervalSec: 0.68, stepGain: 0.12, breathGain: 0.1, closePresenceDist: 7.0, captionLabel: 'SHAMBLING FOOTSTEPS' },
  runner: { pitchBase: 1.18, pitchSpread: 0.16, groanCooldownMs: 650, stepIntervalSec: 0.38, stepGain: 0.15, breathGain: 0.16, closePresenceDist: 8.5, captionLabel: 'HURRIED RASPY BREATH' },
  brute: { pitchBase: 0.7, pitchSpread: 0.08, groanCooldownMs: 1100, stepIntervalSec: 0.78, stepGain: 0.24, breathGain: 0.18, closePresenceDist: 10.0, captionLabel: 'HEAVY THUDDING STEPS' },
  bloated: { pitchBase: 0.8, pitchSpread: 0.1, groanCooldownMs: 1050, stepIntervalSec: 0.82, stepGain: 0.16, breathGain: 0.17, closePresenceDist: 8.0, captionLabel: 'WET LABOURED BREATH' },
  crawler: { pitchBase: 0.9, pitchSpread: 0.14, groanCooldownMs: 850, stepIntervalSec: 0.56, stepGain: 0.11, breathGain: 0.12, closePresenceDist: 6.5, captionLabel: 'LOW SCRAPING MOVEMENT' },
  hound: { pitchBase: 0.92, pitchSpread: 0.2, groanCooldownMs: 520, stepIntervalSec: 0.32, stepGain: 0.17, breathGain: 0.21, closePresenceDist: 11.0, captionLabel: 'BLIND STALKER CLICKING' },
};

export interface DirectionalCaption {
  dir: string;
  label: string;
  text: string;
  relAngleDeg: number;
}

/** Formats an accessible directional sound caption relative to player facing yaw. */
export function computeDirectionalCaption(
  playerX: number,
  playerZ: number,
  playerYaw: number,
  srcX: number,
  srcZ: number,
  label: string
): DirectionalCaption {
  const dx = srcX - playerX;
  const dz = srcZ - playerZ;
  if (dx * dx + dz * dz < 0.04) {
    return { dir: '• NEAR', label, text: `[• NEAR] ${label}`, relAngleDeg: 0 };
  }
  const fwdX = -Math.sin(playerYaw);
  const fwdZ = -Math.cos(playerYaw);
  const rightX = Math.cos(playerYaw);
  const rightZ = -Math.sin(playerYaw);
  const rad = Math.atan2(dx * rightX + dz * rightZ, dx * fwdX + dz * fwdZ);
  const deg = Math.round((rad * 180) / Math.PI);
  let dir = '↑ AHEAD';
  if (deg >= -22 && deg <= 22) dir = '↑ AHEAD';
  else if (deg > 22 && deg <= 67) dir = '↗ FRONT-RIGHT';
  else if (deg > 67 && deg <= 112) dir = '→ RIGHT';
  else if (deg > 112 && deg <= 157) dir = '↘ REAR-RIGHT';
  else if (deg < -22 && deg >= -67) dir = '↖ FRONT-LEFT';
  else if (deg < -67 && deg >= -112) dir = '← LEFT';
  else if (deg < -112 && deg >= -157) dir = '↙ REAR-LEFT';
  else dir = '↓ BEHIND';
  return { dir, label, text: `[${dir}] ${label}`, relAngleDeg: deg };
}

/** Distance-based audio virtualization gate preserving combat-critical cues. */
export function shouldVirtualizeVoice(dist: number, maxDist: number, critical: boolean): boolean {
  if (critical) return false;
  return dist > maxDist * 0.96;
}

/**
 * Unpredictable dynamic-silence factor removing selected ambient layers for anticipation.
 * Preserves combat-critical audio and dampens abrupt contrast under reduced-intensity mode.
 */
export function computeSilenceFactor(
  tension: number,
  inActiveCombat: boolean,
  currentDuck: number,
  reducedIntensity: boolean
): number {
  const safeT = Math.max(0, Math.min(1, tension));
  if (inActiveCombat) return Math.min(currentDuck, 0.12);
  const cap = reducedIntensity ? 0.5 : 0.96;
  return Math.max(0, Math.min(cap, currentDuck * (0.88 + safeT * 0.12)));
}
