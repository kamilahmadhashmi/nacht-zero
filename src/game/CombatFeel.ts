import type { WeaponId } from './types';

export type WeaponCategory = 'pistol' | 'smg' | 'ar' | 'rifle' | 'shotgun' | 'lmg' | 'wonder';
export type HitZone = 'head' | 'torso' | 'left_limb' | 'right_limb' | 'legs';

export interface WeaponHandlingProfile {
  id: WeaponId;
  /** Viewmodel backward kick (meters) */
  kickBackZ: number;
  /** Viewmodel upward muzzle rise factor */
  kickUpPitch: number;
  /** Subtle torsional roll kick (radians, random or biased sign) */
  kickRoll: number;
  /** Slight horizontal drift per consecutive shot (radians) */
  driftYawBias: number;
  /** Recoil camera/viewmodel recovery damping speed */
  recoveryRate: number;
  /** Weighted directional inertia lag (higher = snappier, lower = heavier) */
  inertiaLag: number;
  /** Positional sway magnitude from mouse turning & strafing */
  inertiaAmt: number;
  /** Reload animation peak drop (meters) */
  reloadDip: number;
  /** Reload animation inward cant roll (radians) */
  reloadCant: number;
  /** Mechanical rack/bolt/pump kick amplitude at end of reload */
  reloadRackKick: number;
  /** Muzzle flash sprite scale */
  flashScale: number;
  /** Peak muzzle point-light intensity (indoor baseline) */
  flashIntensity: number;
  /** Muzzle light radius (meters) */
  flashDistance: number;
  /** Muzzle flash duration (seconds) */
  flashDuration: number;
  /** Camera recoil punch cap (radians) */
  camShake: number;
  /** Stopping-power stagger multiplier on infected targets */
  staggerPower: number;
}

/**
 * Distinct, grounded physical handling personality for every one of NACHT ZERO's 9 weapons.
 * Preserves existing weapon stats/damage/ROF/magSize while giving each firearm unmistakable weight.
 */
export const WEAPON_HANDLING: Record<WeaponId, WeaponHandlingProfile> = {
  ironhand: {
    id: 'ironhand',
    kickBackZ: 0.052,
    kickUpPitch: 2.35,
    kickRoll: 0.045,
    driftYawBias: 0.001,
    recoveryRate: 17.5,
    inertiaLag: 13.5,
    inertiaAmt: 0.85,
    reloadDip: 0.125,
    reloadCant: 0.28,
    reloadRackKick: 0.17,
    flashScale: 0.24,
    flashIntensity: 11.5,
    flashDistance: 9.0,
    flashDuration: 0.042,
    camShake: 0.015,
    staggerPower: 0.85,
  },
  stahl: {
    id: 'stahl',
    kickBackZ: 0.105,
    kickUpPitch: 3.1,
    kickRoll: 0.068,
    driftYawBias: -0.002,
    recoveryRate: 9.5,
    inertiaLag: 8.2,
    inertiaAmt: 1.25,
    reloadDip: 0.165,
    reloadCant: 0.36,
    reloadRackKick: 0.26,
    flashScale: 0.34,
    flashIntensity: 17.5,
    flashDistance: 13.5,
    flashDuration: 0.065,
    camShake: 0.042,
    staggerPower: 1.9,
  },
  viper: {
    id: 'viper',
    kickBackZ: 0.04,
    kickUpPitch: 1.95,
    kickRoll: 0.032,
    driftYawBias: 0.0022,
    recoveryRate: 16.0,
    inertiaLag: 12.2,
    inertiaAmt: 0.92,
    reloadDip: 0.14,
    reloadCant: 0.3,
    reloadRackKick: 0.15,
    flashScale: 0.22,
    flashIntensity: 10.5,
    flashDistance: 8.5,
    flashDuration: 0.036,
    camShake: 0.014,
    staggerPower: 0.72,
  },
  trencher: {
    id: 'trencher',
    kickBackZ: 0.128,
    kickUpPitch: 3.65,
    kickRoll: 0.088,
    driftYawBias: -0.003,
    recoveryRate: 7.8,
    inertiaLag: 7.6,
    inertiaAmt: 1.32,
    reloadDip: 0.18,
    reloadCant: 0.38,
    reloadRackKick: 0.31,
    flashScale: 0.42,
    flashIntensity: 20.0,
    flashDistance: 14.5,
    flashDuration: 0.072,
    camShake: 0.056,
    staggerPower: 2.35,
  },
  valkyrie: {
    id: 'valkyrie',
    kickBackZ: 0.062,
    kickUpPitch: 2.45,
    kickRoll: 0.038,
    driftYawBias: 0.0028,
    recoveryRate: 13.0,
    inertiaLag: 9.8,
    inertiaAmt: 1.12,
    reloadDip: 0.155,
    reloadCant: 0.34,
    reloadRackKick: 0.19,
    flashScale: 0.27,
    flashIntensity: 13.0,
    flashDistance: 10.5,
    flashDuration: 0.044,
    camShake: 0.02,
    staggerPower: 1.08,
  },
  buzzsaw: {
    id: 'buzzsaw',
    kickBackZ: 0.046,
    kickUpPitch: 2.05,
    kickRoll: 0.052,
    driftYawBias: -0.0018,
    recoveryRate: 14.8,
    inertiaLag: 9.4,
    inertiaAmt: 1.18,
    reloadDip: 0.175,
    reloadCant: 0.36,
    reloadRackKick: 0.2,
    flashScale: 0.26,
    flashIntensity: 12.2,
    flashDistance: 9.8,
    flashDuration: 0.034,
    camShake: 0.017,
    staggerPower: 0.88,
  },
  wraith: {
    id: 'wraith',
    kickBackZ: 0.088,
    kickUpPitch: 2.85,
    kickRoll: 0.064,
    driftYawBias: 0.0032,
    recoveryRate: 9.2,
    inertiaLag: 6.2,
    inertiaAmt: 1.55,
    reloadDip: 0.215,
    reloadCant: 0.42,
    reloadRackKick: 0.28,
    flashScale: 0.36,
    flashIntensity: 16.5,
    flashDistance: 12.8,
    flashDuration: 0.048,
    camShake: 0.028,
    staggerPower: 1.45,
  },
  solaris: {
    id: 'solaris',
    kickBackZ: 0.064,
    kickUpPitch: 2.2,
    kickRoll: 0.03,
    driftYawBias: 0.0,
    recoveryRate: 15.2,
    inertiaLag: 11.4,
    inertiaAmt: 0.96,
    reloadDip: 0.145,
    reloadCant: 0.3,
    reloadRackKick: 0.14,
    flashScale: 0.32,
    flashIntensity: 15.0,
    flashDistance: 12.0,
    flashDuration: 0.055,
    camShake: 0.034,
    staggerPower: 1.85,
  },
  volt: {
    id: 'volt',
    kickBackZ: 0.098,
    kickUpPitch: 2.95,
    kickRoll: 0.058,
    driftYawBias: 0.0,
    recoveryRate: 8.6,
    inertiaLag: 7.4,
    inertiaAmt: 1.38,
    reloadDip: 0.19,
    reloadCant: 0.37,
    reloadRackKick: 0.22,
    flashScale: 0.4,
    flashIntensity: 19.0,
    flashDistance: 14.0,
    flashDuration: 0.078,
    camShake: 0.045,
    staggerPower: 2.1,
  },
};

export interface ImpactReaction {
  zone: HitZone;
  staggerSec: number;
  attackInterrupted: boolean;
  spinePitchDelta: number;
  spineRollDelta: number;
  headPitchDelta: number;
  headYawDelta: number;
  knockVX: number;
  knockVZ: number;
  collapsePitch: number;
  collapseRoll: number;
  collapseYawDelta: number;
}

/**
 * Classifies bullet impact into head / torso / left_limb / right_limb / legs
 * in the creature's local facing frame without altering host-authoritative damage math.
 */
export function classifyHitZone(
  hitY: number,
  hitX: number,
  hitZ: number,
  zombieX: number,
  zombieY: number,
  zombieZ: number,
  zombieYaw: number,
  bodyMaxY: number,
  hitHeadSphere: boolean
): HitZone {
  if (hitHeadSphere) return 'head';
  const relY = hitY - zombieY;
  if (relY < bodyMaxY * 0.34) return 'legs';
  // Project lateral offset onto zombie's local right vector (cos(yaw), -sin(yaw))
  const dx = hitX - zombieX;
  const dz = hitZ - zombieZ;
  const rightDot = dx * Math.cos(zombieYaw) - dz * Math.sin(zombieYaw);
  if (Math.abs(rightDot) > 0.22) {
    return rightDot > 0 ? 'right_limb' : 'left_limb';
  }
  return 'torso';
}

/**
 * Computes direction-dependent creature impact pose, attack interruption, momentum-aware
 * knockback, and weighted non-repetitive death collapse vectors.
 */
export function computeImpactReaction(
  zone: HitZone,
  weaponCategory: WeaponCategory,
  staggerPower: number,
  rayDirX: number,
  rayDirZ: number,
  zombieYaw: number,
  isKill: boolean,
  variantSeed: number
): ImpactReaction {
  const len = Math.hypot(rayDirX, rayDirZ) || 1;
  const ndx = rayDirX / len;
  const ndz = rayDirZ / len;

  // Transform incoming shot direction into zombie local frame so hits snap backward/sideways realistically!
  const fwdX = Math.sin(zombieYaw);
  const fwdZ = Math.cos(zombieYaw);
  const rightX = Math.cos(zombieYaw);
  const rightZ = -Math.sin(zombieYaw);
  const frontDot = ndx * fwdX + ndz * fwdZ; // -1 = hit squarely in front, +1 = shot from behind
  const sideDot = ndx * rightX + ndz * rightZ; // +1 = pushed right, -1 = pushed left

  const heavy = weaponCategory === 'shotgun' || weaponCategory === 'rifle' || weaponCategory === 'wonder';
  const baseStagger =
    zone === 'head'
      ? 0.26 * staggerPower
      : zone === 'legs'
        ? 0.24 * staggerPower
        : zone === 'torso'
          ? 0.16 * staggerPower
          : 0.14 * staggerPower;
  const staggerSec = Math.min(0.65, baseStagger);
  const attackInterrupted = zone === 'head' || heavy || (zone === 'legs' && staggerPower >= 1.0);

  const spinePitchDelta = (frontDot < 0 ? -0.34 : 0.34) * (zone === 'torso' ? 1.15 : 0.85) * Math.min(1.4, staggerPower);
  const spineRollDelta =
    zone === 'left_limb' ? -0.32 : zone === 'right_limb' ? 0.32 : sideDot * 0.22;
  const headPitchDelta = zone === 'head' ? (frontDot < 0 ? -0.58 : 0.5) : 0;
  const headYawDelta = zone === 'head' ? sideDot * 0.45 : 0;

  const kbBase = isKill
    ? (zone === 'head' ? 4.4 : heavy ? 3.8 : 2.3) * Math.min(1.4, staggerPower * 0.78 + 0.35)
    : (zone === 'head' ? 1.4 : 0.85) * Math.min(1.35, staggerPower * 0.65 + 0.35);

  const jitterSign = variantSeed % 2 === 0 ? 1 : -1;
  // Weighted collapse tilts away from incoming momentum with subtle asymmetry per seed
  const collapsePitch = frontDot < 0 ? -0.36 - (variantSeed % 3) * 0.07 : 0.32 + (variantSeed % 3) * 0.06;
  const collapseRoll = sideDot * 0.34 + jitterSign * (zone === 'left_limb' ? -0.2 : zone === 'right_limb' ? 0.2 : 0.1);
  const collapseYawDelta = sideDot * 0.28 + jitterSign * 0.14;

  return {
    zone,
    staggerSec,
    attackInterrupted,
    spinePitchDelta,
    spineRollDelta,
    headPitchDelta,
    headYawDelta,
    knockVX: ndx * kbBase,
    knockVZ: ndz * kbBase,
    collapsePitch,
    collapseRoll,
    collapseYawDelta,
  };
}

/**
 * Computes attacker bearing angle (radians, 0 = directly in front, +π/2 = right, -π/2 = left, π = behind)
 * for restrained directional trauma HUD arcs.
 */
export function computeDirectionalHitAngle(
  playerX: number,
  playerZ: number,
  playerYaw: number,
  attackerX: number,
  attackerZ: number
): number {
  const dx = attackerX - playerX;
  const dz = attackerZ - playerZ;
  if (dx * dx + dz * dz < 0.0001) return 0;
  // In Three.js FPS camera (forward = (-sin(yaw), -cos(yaw)), right = (cos(yaw), -sin(yaw)))
  const fwdX = -Math.sin(playerYaw);
  const fwdZ = -Math.cos(playerYaw);
  const rightX = Math.cos(playerYaw);
  const rightZ = -Math.sin(playerYaw);
  return Math.atan2(dx * rightX + dz * rightZ, dx * fwdX + dz * fwdZ);
}

export interface PlayerTraumaState {
  lowHpPressure: number;
  breathFreq: number;
  swayAmp: number;
  vignetteOpacity: number;
}

/**
 * Restrained injury-dependent breathing, weapon instability & low-HP psychological pressure.
 * Automatically dampens motion & pulsing under accessibility settings.
 */
export function computePlayerTraumaState(
  hpRatio: number,
  timeSinceHit: number,
  worldTime: number,
  reducedMotion: boolean,
  reducedHorror: boolean,
  out?: PlayerTraumaState
): PlayerTraumaState {
  const safeHp = Math.max(0, Math.min(1, hpRatio));
  const lowHpPressure = safeHp < 0.45 ? (0.45 - safeHp) / 0.45 : 0;
  const recentHit = Math.max(0, 1 - timeSinceHit / 1.4);
  const breathFreq = 1.65 + lowHpPressure * 1.9 + recentHit * 0.6;
  const accessScale = reducedMotion ? 0 : reducedHorror ? 0.45 : 1.0;
  const swayAmp = (1.0 + lowHpPressure * 1.45 + recentHit * 0.75) * accessScale;
  const pulse = reducedMotion || reducedHorror ? 0.5 : 0.5 + 0.5 * Math.sin(worldTime * (2.6 + lowHpPressure * 2.4));
  const vignetteOpacity = Math.min(0.68, lowHpPressure * (0.34 + pulse * 0.16) * (reducedHorror ? 0.55 : 1.0));
  if (out) {
    out.lowHpPressure = lowHpPressure;
    out.breathFreq = breathFreq;
    out.swayAmp = swayAmp;
    out.vignetteOpacity = vignetteOpacity;
    return out;
  }
  return { lowHpPressure, breathFreq, swayAmp, vignetteOpacity };
}
