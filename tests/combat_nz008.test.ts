import { describe, expect, it } from 'vitest';
import {
  classifyHitZone,
  computeDirectionalHitAngle,
  computeImpactReaction,
  computePlayerTraumaState,
  WEAPON_HANDLING,
} from '../src/game/CombatFeel';
import { WEAPONS } from '../src/game/constants';
import type { WeaponId } from '../src/game/types';

describe('NZ-008 Operation Terminal Trauma — Combat Feel & Impact Integrity', () => {
  const ALL_WEAPONS: WeaponId[] = [
    'ironhand',
    'stahl',
    'viper',
    'trencher',
    'valkyrie',
    'buzzsaw',
    'wraith',
    'solaris',
    'volt',
  ];

  it('defines distinct physical handling profiles for all 9 weapons', () => {
    expect(Object.keys(WEAPON_HANDLING).sort()).toEqual([...ALL_WEAPONS].sort());
    expect(Object.keys(WEAPONS).sort()).toEqual([...ALL_WEAPONS].sort());

    const signatures = new Set<string>();
    for (const id of ALL_WEAPONS) {
      const p = WEAPON_HANDLING[id];
      expect(p.id).toBe(id);
      expect(p.kickBackZ).toBeGreaterThan(0);
      expect(p.recoveryRate).toBeGreaterThan(0);
      expect(p.inertiaLag).toBeGreaterThan(0);
      expect(p.flashIntensity).toBeGreaterThan(0);
      expect(p.camShake).toBeLessThanOrEqual(0.06); // restrained, zero excessive shake
      signatures.add(`${p.kickBackZ}:${p.kickUpPitch}:${p.recoveryRate}:${p.inertiaLag}:${p.flashIntensity}`);
    }
    expect(signatures.size).toBe(9);
  });

  it('gives heavy weapons heavier inertia and stronger stagger than pistols/SMGs', () => {
    expect(WEAPON_HANDLING.wraith.inertiaLag).toBeLessThan(WEAPON_HANDLING.ironhand.inertiaLag);
    expect(WEAPON_HANDLING.trencher.staggerPower).toBeGreaterThan(WEAPON_HANDLING.viper.staggerPower);
    expect(WEAPON_HANDLING.stahl.kickBackZ).toBeGreaterThan(WEAPON_HANDLING.ironhand.kickBackZ);
  });

  it('classifies all 5 anatomical hit zones accurately in zombie local frame', () => {
    // zombie facing +Z (yaw = 0): local right = (+X, 0)
    expect(classifyHitZone(1.65, 0, 0, 0, 0, 0, 0, 1.8, true)).toBe('head');
    expect(classifyHitZone(0.4, 0, 0, 0, 0, 0, 0, 1.8, false)).toBe('legs');
    expect(classifyHitZone(1.1, 0, 0, 0, 0, 0, 0, 1.8, false)).toBe('torso');
    expect(classifyHitZone(1.1, 0.35, 0, 0, 0, 0, 0, 1.8, false)).toBe('right_limb');
    expect(classifyHitZone(1.1, -0.35, 0, 0, 0, 0, 0, 1.8, false)).toBe('left_limb');
  });

  it('produces direction-dependent impact impulses, attack interruption, and non-repetitive collapses', () => {
    // Zombie facing +Z (yaw = 0). Shot traveling -Z hits squarely from the front!
    const frontHead = computeImpactReaction('head', 'rifle', 1.9, 0, -1, 0, false, 1);
    const backTorso = computeImpactReaction('torso', 'pistol', 0.85, 0, 1, 0, false, 2);
    const leftLimb = computeImpactReaction('left_limb', 'smg', 0.72, 1, 0, 0, false, 3);
    const rightLimb = computeImpactReaction('right_limb', 'smg', 0.72, -1, 0, 0, false, 4);

    expect(frontHead.spinePitchDelta).toBeLessThan(0);
    expect(frontHead.headPitchDelta).toBeLessThan(0);
    expect(frontHead.attackInterrupted).toBe(true);
    expect(frontHead.knockVZ).toBeLessThan(0);

    expect(backTorso.spinePitchDelta).toBeGreaterThan(0);
    expect(backTorso.attackInterrupted).toBe(false);
    expect(backTorso.knockVZ).toBeGreaterThan(0);

    expect(leftLimb.spineRollDelta).toBeLessThan(0);
    expect(rightLimb.spineRollDelta).toBeGreaterThan(0);

    // Weighted collapses vary across incoming direction & variant seed
    const kills = new Set<string>();
    for (let seed = 0; seed < 6; seed++) {
      const rx = computeImpactReaction('torso', 'shotgun', 2.35, Math.cos(seed), Math.sin(seed), 0, true, seed);
      kills.add(`${rx.collapsePitch.toFixed(2)}:${rx.collapseRoll.toFixed(2)}:${rx.collapseYawDelta.toFixed(2)}`);
    }
    expect(kills.size).toBeGreaterThanOrEqual(5);
  });

  it('computes accurate directional hit-arc bearing angles relative to player yaw', () => {
    // Facing -Z (yaw = 0): forward=(0,-1), right=(1,0)
    expect(computeDirectionalHitAngle(0, 0, 0, 0, -5)).toBeCloseTo(0, 3);
    expect(computeDirectionalHitAngle(0, 0, 0, 5, 0)).toBeCloseTo(Math.PI / 2, 3);
    expect(computeDirectionalHitAngle(0, 0, 0, -5, 0)).toBeCloseTo(-Math.PI / 2, 3);
    expect(Math.abs(computeDirectionalHitAngle(0, 0, 0, 0, 5))).toBeCloseTo(Math.PI, 3);
  });

  it('scales trauma breathing, weapon sway, and low-HP vignette with accessibility damping', () => {
    const healthy = computePlayerTraumaState(1.0, 10, 1.0, false, false);
    const critical = computePlayerTraumaState(0.2, 0.2, 1.0, false, false);
    const reducedM = computePlayerTraumaState(0.2, 0.2, 1.0, true, false);
    const reducedH = computePlayerTraumaState(0.2, 0.2, 1.0, false, true);

    expect(healthy.lowHpPressure).toBe(0);
    expect(healthy.vignetteOpacity).toBe(0);
    expect(critical.lowHpPressure).toBeGreaterThan(0.5);
    expect(critical.breathFreq).toBeGreaterThan(healthy.breathFreq);
    expect(critical.swayAmp).toBeGreaterThan(healthy.swayAmp);
    expect(critical.vignetteOpacity).toBeGreaterThan(0.15);
    expect(reducedM.swayAmp).toBe(0);
    expect(reducedH.swayAmp).toBeLessThan(critical.swayAmp);
    expect(reducedH.vignetteOpacity).toBeLessThan(critical.vignetteOpacity);

    // Zero-alloc reusable `out` object returns identical instance & values
    const reused = { lowHpPressure: 0, breathFreq: 0, swayAmp: 0, vignetteOpacity: 0 };
    const ret = computePlayerTraumaState(0.2, 0.2, 1.0, false, false, reused);
    expect(ret).toBe(reused);
    expect(reused.lowHpPressure).toBeCloseTo(critical.lowHpPressure, 5);
    expect(reused.vignetteOpacity).toBeCloseTo(critical.vignetteOpacity, 5);
  });
});
