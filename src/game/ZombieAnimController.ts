import * as THREE from 'three';
import type { ZombieArchetype } from './types';
import { markRigSkeletonsDirty, playZombieAnim, type ZombieAnimState, type ZombieRig } from './ZombieModels';

export interface BoneOffsetEntry {
  bone: THREE.Object3D;
  dx: number;
  dy?: number;
  dz?: number;
}

export interface ZombieMotionInput {
  dt: number;
  speed: number;
  baseSpeed: number;
  distToPlayer: number;
  playerYawFromZombie?: number;
  isAttacking: boolean;
  isCrawling: boolean;
  isVaulting: boolean;
  isDead: boolean;
  staggerTimer: number;
  impactWeight?: number;
  impactSpineX?: number;
  impactSpineZ?: number;
  impactHeadX?: number;
  impactHeadY?: number;
  targetYaw: number;
  currentYaw: number;
  worldTime: number;
  seed: number;
  inView: boolean;
  undoOut?: BoneOffsetEntry[];
}

export interface ZombieAnimTelemetry {
  activeState: ZombieAnimState;
  timeScale: number;
  turnDelta: number;
  lodDivider: 1 | 2 | 4;
  mixerTicked: boolean;
}

export interface ZombieMotionProfile {
  turnRate: number;
  minTimeScale: number;
  maxTimeScale: number;
  headTrackYawMax: number;
  spineLean: number;
  strideBob: number;
  jawTremor: number;
  stalkerLungePulse: boolean;
}

const ARCHETYPE_PROFILES: Record<ZombieArchetype, ZombieMotionProfile> = {
  walker: {
    turnRate: 4.6,
    minTimeScale: 0.72,
    maxTimeScale: 1.28,
    headTrackYawMax: 0.34,
    spineLean: 0.08,
    strideBob: 0.015,
    jawTremor: 0.02,
    stalkerLungePulse: false,
  },
  runner: {
    turnRate: 7.4,
    minTimeScale: 0.85,
    maxTimeScale: 1.48,
    headTrackYawMax: 0.28,
    spineLean: 0.18,
    strideBob: 0.025,
    jawTremor: 0.04,
    stalkerLungePulse: false,
  },
  brute: {
    turnRate: 3.1,
    minTimeScale: 0.65,
    maxTimeScale: 1.12,
    headTrackYawMax: 0.26,
    spineLean: 0.05,
    strideBob: 0.02,
    jawTremor: 0.03,
    stalkerLungePulse: false,
  },
  crawler: {
    turnRate: 4.2,
    minTimeScale: 0.75,
    maxTimeScale: 1.32,
    headTrackYawMax: 0.4,
    spineLean: 0.0,
    strideBob: 0.008,
    jawTremor: 0.025,
    stalkerLungePulse: false,
  },
  bloated: {
    turnRate: 3.4,
    minTimeScale: 0.68,
    maxTimeScale: 1.15,
    headTrackYawMax: 0.28,
    spineLean: 0.04,
    strideBob: 0.018,
    jawTremor: 0.03,
    stalkerLungePulse: false,
  },
  // Signature Blind Stalker: lean predatory low posture, sensory head snaps, uneven pursuit cadence
  hound: {
    turnRate: 10.5,
    minTimeScale: 0.88,
    maxTimeScale: 1.62,
    headTrackYawMax: 0.56,
    spineLean: 0.22,
    strideBob: 0.03,
    jawTremor: 0.075,
    stalkerLungePulse: true,
  },
};

export function getZombieMotionProfile(archetype: ZombieArchetype): ZombieMotionProfile {
  return ARCHETYPE_PROFILES[archetype] ?? ARCHETYPE_PROFILES.walker;
}

export function shortestAngleDelta(from: number, to: number): number {
  let diff = to - from;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

/**
 * Genuine enemy animation controller handling:
 * - archetype-weighted directional turning & momentum
 * - speed-synchronized animation timeScale (reduces foot sliding)
 * - smooth attack/stagger/death state selection & blending
 * - anatomical head-tracking & Blind Stalker sensory posture
 * - distance/visibility animation mixer LOD (1x <12m, 2x 12-22m, 4x >22m)
 */
/** Shared animation LOD cadence divider (1 = every frame, 2 = half-rate, 4 = quarter-rate). */
export function computeZombieLodDivider(inView: boolean, distToPlayer: number): 1 | 2 | 4 {
  if (!inView) return 4;
  if (distToPlayer < 10) return 1;
  if (distToPlayer < 18) return 2;
  return 4;
}

/** Returns true when a GLB zombie's mixer & additive pose should tick on `frameCount`. */
export function shouldTickZombieMixer(
  frameCount: number,
  seed: number,
  inView: boolean,
  distToPlayer: number,
  isDead: boolean
): boolean {
  if (isDead) return true;
  const div = computeZombieLodDivider(inView, distToPlayer);
  return frameCount % div === ((seed % div) + div) % div;
}

export function updateZombieAnimController(
  rig: ZombieRig,
  archetype: ZombieArchetype,
  frameCount: number,
  input: ZombieMotionInput
): { nextYaw: number; telemetry: ZombieAnimTelemetry } {
  const profile = getZombieMotionProfile(archetype);
  const diff = shortestAngleDelta(input.currentYaw, input.targetYaw);
  const maxTurn = profile.turnRate * input.dt;
  const stepTurn = Math.max(-maxTurn, Math.min(maxTurn, diff));
  const nextYaw = input.isDead ? input.currentYaw : input.currentYaw + stepTurn;

  // Choose animation state deterministically from combat/locomotion state
  let desired: ZombieAnimState = 'walk';
  if (input.isDead) {
    desired = 'death';
  } else if (input.staggerTimer > 0) {
    desired = 'hit';
  } else if (input.isAttacking) {
    desired = archetype === 'hound' ? 'attack' : input.seed % 3 === 0 ? 'bite' : 'attack';
  } else if (input.isCrawling || archetype === 'crawler') {
    desired = 'crawl';
  } else if (input.speed < 0.2) {
    desired = 'idle';
  } else if (archetype === 'hound' || archetype === 'runner' || input.speed > input.baseSpeed * 1.15) {
    desired = 'run';
  }

  playZombieAnim(rig, desired);

  // Speed-synced timeScale minimizes foot-sliding across waves & stun states
  const ratio = input.baseSpeed > 0.05 ? input.speed / input.baseSpeed : 1;
  let timeScale = THREE.MathUtils.clamp(ratio, profile.minTimeScale, profile.maxTimeScale);
  if (input.isDead || desired === 'hit' || desired === 'attack' || desired === 'bite') {
    timeScale = desired === 'hit' ? 1.15 : input.isAttacking ? (archetype === 'hound' ? 1.24 : 1.08) : 1.0;
  } else if (profile.stalkerLungePulse && desired === 'run') {
    // Uneven predatory lunge cadence so Blind Stalkers feel organic and unsettling
    timeScale *= 0.88 + Math.sin(input.worldTime * 3.8 + input.seed) * 0.16 + Math.sin(input.worldTime * 9.1 + input.seed * 0.7) * 0.06;
  } else if (desired === 'walk' && archetype !== 'brute') {
    // Unpredictable dragging limp asymmetry unique to each infected body
    timeScale *= 0.88 + Math.sin(input.worldTime * 2.1 + input.seed * 1.9) * 0.14;
  }

  // Distance + real frustum animation mixer LOD (tighter for Radeon iGPU while keeping close combat 100% 1x!)
  const lodDivider: 1 | 2 | 4 = computeZombieLodDivider(input.inView, input.distToPlayer);

  let mixerTicked = false;
  if (rig.mixer) {
    const activeAction = rig.currentActionName ? rig.actions?.[rig.currentActionName] : undefined;
    if (activeAction) {
      activeAction.timeScale = timeScale;
    }
    if (shouldTickZombieMixer(frameCount, input.seed, input.inView, input.distToPlayer, input.isDead)) {
      rig.mixer.update(input.dt * (input.isDead ? 1 : lodDivider));
      mixerTicked = true;
      // Always mark dirty even when offscreen so re-entry renders the latest pose immediately
      markRigSkeletonsDirty(rig);
    }
  }

  // NZ-007B: Sync additive procedural bone poses with mixerTicked (zero 1-frame snap, keeps 10–18m upload throttle!)
  if (!input.isDead && !input.isVaulting && rig.isGlb && input.inView && input.distToPlayer < 22 && mixerTicked) {
    const t = input.worldTime;
    const s = input.seed;
    const asymSign = s % 2 === 0 ? 1 : -1;
    const pushOffset = (bone: THREE.Object3D | null | undefined, dx: number, dy: number, dz: number) => {
      if (!bone) return;
      if (Math.abs(dx) < 0.0005 && Math.abs(dy) < 0.0005 && Math.abs(dz) < 0.0005) return;
      bone.rotation.x += dx;
      bone.rotation.y += dy;
      bone.rotation.z += dz;
      if (input.undoOut) input.undoOut.push({ bone, dx, dy, dz });
    };

    const ab = rig.animBones;
    // Irregular double-peak ragged breathing heave
    const breathFreq = archetype === 'hound' ? 3.4 : archetype === 'runner' ? 2.8 : archetype === 'brute' ? 1.15 : 1.45;
    const ragged = Math.sin(t * breathFreq + s * 1.3) + 0.45 * Math.sin(t * breathFreq * 2.17 + s * 0.7);
    const breathX = ragged * (archetype === 'brute' ? 0.045 : archetype === 'hound' ? 0.055 : 0.036);

    // Dead-weight shoulder slump & crooked hunch (breaks upright human silhouette at rest!)
    const spineRef = ab?.spine ?? rig.vaultBones?.spine;
    const idleHunch = desired === 'idle' ? profile.spineLean * 1.35 + 0.06 : profile.spineLean;
    const atkCoil = input.isAttacking ? (archetype === 'hound' ? 0.22 : 0.16) : 0;
    const limpRoll = desired === 'walk' || desired === 'run'
      ? Math.sin(t * (archetype === 'runner' ? 6.2 : 3.2) + s) * 0.055 * asymSign
      : 0.04 * asymSign;
    const impW = input.impactWeight ?? 0;
    const impSX = impW > 0.01 ? (input.impactSpineX ?? 0) * impW : 0;
    const impSZ = impW > 0.01 ? (input.impactSpineZ ?? 0) * impW : 0;
    const impHX = impW > 0.01 ? (input.impactHeadX ?? 0) * impW : 0;
    const impHY = impW > 0.01 ? (input.impactHeadY ?? 0) * impW : 0;
    pushOffset(spineRef, idleHunch + breathX + atkCoil + impSX, 0, limpRoll + impSZ);

    if (ab?.spine2) {
      pushOffset(ab.spine2, breathX * 0.85 + impSX * 0.45, Math.sin(t * 1.6 + s * 2.1) * 0.04, -limpRoll * 0.6 + impSZ * 0.4);
    }
    if (ab?.leftShoulder) {
      pushOffset(ab.leftShoulder, 0, 0, asymSign > 0 ? 0.14 + breathX * 0.5 : -0.05);
    }
    if (ab?.rightShoulder) {
      pushOffset(ab.rightShoulder, 0, 0, asymSign < 0 ? -0.14 - breathX * 0.5 : 0.05);
    }

    // Live clamped anatomical head tracking + disturbing erratic micro-snaps
    let trackYaw = 0;
    if (input.playerYawFromZombie !== undefined) {
      trackYaw = THREE.MathUtils.clamp(
        shortestAngleDelta(input.currentYaw, input.playerYawFromZombie),
        -profile.headTrackYawMax,
        profile.headTrackYawMax
      );
    }
    const snapWave = Math.sin(t * (archetype === 'hound' ? 2.6 : 1.7) + s * 2.3);
    const twitch = Math.sign(snapWave) * Math.pow(Math.abs(snapWave), 6.0) * (archetype === 'hound' ? 0.26 : 0.14);
    const crookedCant = asymSign * (archetype === 'hound' ? 0.18 : 0.15) + Math.sin(t * 0.9 + s) * 0.04;
    if (ab?.neck) {
      pushOffset(ab.neck, -idleHunch * 0.45, trackYaw * 0.42, crookedCant * 0.55);
    }
    if (ab?.head) {
      pushOffset(ab.head, -idleHunch * 0.35 + (desired === 'idle' ? 0.08 : 0) + impHX, trackYaw * 0.58 + twitch + impHY, crookedCant * 0.65);
    }

    // Jaw tremor / gape synced to proximity & attacks
    if (rig.jawBone && rig.jawBaseX !== undefined) {
      const threatBoost = input.distToPlayer < 5.5 ? 2.1 : 1.0;
      const tremor =
        Math.sin(t * (archetype === 'hound' ? 19.5 : 8.2) + s) *
        profile.jawTremor *
        threatBoost;
      const gape = input.isAttacking ? 0.28 : desired === 'idle' ? 0.09 + Math.max(0, ragged) * 0.06 : 0.05;
      rig.jawBone.rotation.x = rig.jawBaseX + gape + Math.abs(tremor);
    }
  }

  return {
    nextYaw,
    telemetry: {
      activeState: desired,
      timeScale,
      turnDelta: stepTurn,
      lodDivider,
      mixerTicked,
    },
  };
}
