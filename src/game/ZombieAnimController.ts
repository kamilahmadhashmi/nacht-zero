import * as THREE from 'three';
import type { ZombieArchetype } from './types';
import { playZombieAnim, type ZombieAnimState, type ZombieRig } from './ZombieModels';

export interface ZombieMotionInput {
  dt: number;
  speed: number;
  baseSpeed: number;
  distToPlayer: number;
  isAttacking: boolean;
  isCrawling: boolean;
  isVaulting: boolean;
  isDead: boolean;
  staggerTimer: number;
  targetYaw: number;
  currentYaw: number;
  worldTime: number;
  seed: number;
  inView: boolean;
}

export interface ZombieAnimTelemetry {
  activeState: ZombieAnimState;
  timeScale: number;
  turnDelta: number;
  lodDivider: 1 | 2 | 4;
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
    timeScale = desired === 'hit' ? 1.15 : 1.0;
  } else if (profile.stalkerLungePulse && desired === 'run') {
    // Uneven predatory cadence so Blind Stalkers feel organic and unsettling
    timeScale *= 0.92 + Math.sin(input.worldTime * 3.8 + input.seed) * 0.14;
  }

  // Distance + frustum animation mixer LOD
  const lodDivider: 1 | 2 | 4 = !input.inView
    ? 4
    : input.distToPlayer < 12
      ? 1
      : input.distToPlayer < 22
        ? 2
        : 4;

  if (rig.mixer) {
    const activeAction = rig.currentActionName ? rig.actions?.[rig.currentActionName] : undefined;
    if (activeAction) {
      activeAction.timeScale = timeScale;
    }
    if (input.isDead || frameCount % lodDivider === (input.seed % lodDivider)) {
      rig.mixer.update(input.dt * (input.isDead ? 1 : lodDivider));
    }
  }

  // Subtle anatomical upper-body posture, jaw tremor & Blind Stalker sensory head-twitch
  if (!input.isDead && !input.isVaulting && rig.isGlb) {
    if (rig.jawBone && rig.jawBaseX !== undefined) {
      const threatBoost = input.distToPlayer < 5.5 ? 2.1 : 1.0;
      const tremor =
        Math.sin(input.worldTime * (archetype === 'hound' ? 19.5 : 8.2) + input.seed) *
        profile.jawTremor *
        threatBoost;
      rig.jawBone.rotation.x = rig.jawBaseX + Math.abs(tremor);
    }
    if (rig.vaultBones?.spine && archetype === 'hound' && input.distToPlayer > 1.2) {
      // Blind Stalker predatory sensory snap-tilt when hunting through fog
      const snap = Math.sin(input.worldTime * 2.4 + input.seed * 1.7);
      const sharp = Math.sign(snap) * Math.pow(Math.abs(snap), 4.0) * 0.085;
      rig.vaultBones.spine.rotation.y += sharp;
    }
  }

  return {
    nextYaw,
    telemetry: {
      activeState: desired,
      timeScale,
      turnDelta: stepTurn,
      lodDivider,
    },
  };
}
