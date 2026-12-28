import type { HorrorIntensity, ZombieArchetype } from '../game/types';

export interface NightmareEntityProfile {
  protocolId: ZombieArchetype;
  displayName: string;
  classification: string;
  customGlbKey?: 'nm_flesh_mass' | 'nm_observer' | 'nm_crawler';
  gazeSensitive?: boolean;
  wallCrawler?: boolean;
  mimicAudio?: boolean;
  trapImmune?: boolean;
}

export const NIGHTMARE_ENTITIES: Record<ZombieArchetype, NightmareEntityProfile> = {
  walker: {
    protocolId: 'walker',
    displayName: 'THE HOLLOW',
    classification: 'Pallid Bone-Spined Remnant',
  },
  runner: {
    protocolId: 'runner',
    displayName: 'THE MIMIC',
    classification: 'Acoustic-Deception Predator',
    mimicAudio: true,
  },
  crawler: {
    protocolId: 'crawler',
    displayName: 'THE CRAWLER',
    classification: 'Four-Limbed Dorsal Skitterer',
    customGlbKey: 'nm_crawler',
    wallCrawler: true,
  },
  bloated: {
    protocolId: 'bloated',
    displayName: 'THE OBSERVER',
    classification: 'Gaze-Reactive Sentinel',
    customGlbKey: 'nm_observer',
    gazeSensitive: true,
  },
  brute: {
    protocolId: 'brute',
    displayName: 'THE FLESH MASS',
    classification: 'Asymmetric Fused Anomaly',
    customGlbKey: 'nm_flesh_mass',
  },
  hound: {
    protocolId: 'hound',
    displayName: 'THE FALSE HUMAN',
    classification: 'Arc-Immune Ambush Mimic',
    trapImmune: true,
  },
};

export function getEntityDisplayName(archetype: ZombieArchetype): string {
  return NIGHTMARE_ENTITIES[archetype]?.displayName ?? 'UNKNOWN SPECIMEN';
}

/**
 * Computes whether a player is looking directly at an entity within `fovCos`.
 * Used by THE OBSERVER (freezes rigidly with uncanny tilt while watched; stalks rapidly in periphery)
 * and attention-reactive audio events (`partition_breath`, `interrupted_footsteps`).
 */
export function isEntityInPlayerGaze(
  playerX: number,
  playerZ: number,
  playerYaw: number,
  entityX: number,
  entityZ: number,
  coneCos = 0.78,
  maxDist = 26
): boolean {
  const dx = entityX - playerX;
  const dz = entityZ - playerZ;
  const distSq = dx * dx + dz * dz;
  if (distSq < 1e-4 || distSq > maxDist * maxDist) return false;
  const invLen = 1 / Math.sqrt(distSq);
  // Three.js camera forward vector for yaw=0 faces -Z
  const fwdX = -Math.sin(playerYaw);
  const fwdZ = -Math.cos(playerYaw);
  const dot = dx * invLen * fwdX + dz * invLen * fwdZ;
  return dot >= coneCos;
}

/**
 * Computes vertical wall/ceiling cling elevation for THE CRAWLER when moving near
 * interior concrete corridors, dropping smoothly to floor height inside attack range.
 */
export function computeCrawlerClingOffset(
  distToPlayer: number,
  timeSec: number,
  seed: number,
  isNearWall: boolean
): number {
  if (!isNearWall || distToPlayer < 3.6) return 0;
  const blend = Math.min(1, Math.max(0, (distToPlayer - 3.6) / 4.2));
  const wave = 0.5 + 0.5 * Math.sin(timeSec * 1.45 + seed * 3.7);
  return blend * (0.28 + wave * 0.42);
}

/** Returns numeric multiplier for bio-growth visibility, gore particles, and dread grading. */
export function getHorrorIntensityScale(intensity: HorrorIntensity): number {
  if (intensity === 'reduced') return 0.25;
  if (intensity === 'moderate') return 0.6;
  return 1.0;
}
