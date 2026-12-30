import { describe, expect, it } from 'vitest';
import {
  computeDirectionalCaption,
  computeSilenceFactor,
  CREATURE_VOCAL_PROFILES,
  FACILITY_ZONE_IDS,
  resolveZoneAcousticProfile,
  shouldVirtualizeVoice,
  ZONE_ACOUSTICS,
} from '../src/audio/DeadAirAcoustics';
import { sanitizeSettings } from '../src/game/storage';
import { MAPS } from '../src/world/MapData';
import type { ZombieArchetype } from '../src/game/types';

describe('NZ-009 Operation Dead Air — Acoustics, Silence, Captions & Settings', () => {
  it('defines distinct acoustic identities for all 8 core zones and maps every expansion zone', () => {
    const mapZoneIds = MAPS.depot.zones.map((z) => z.id);
    for (const coreId of FACILITY_ZONE_IDS) {
      expect(mapZoneIds).toContain(coreId);
    }
    expect(Object.keys(ZONE_ACOUSTICS).sort()).toEqual([...FACILITY_ZONE_IDS].sort());
    for (const zId of mapZoneIds) {
      const resolved = resolveZoneAcousticProfile(zId);
      expect(FACILITY_ZONE_IDS).toContain(resolved.id);
      if (zId !== 'bay') expect(resolved.id).not.toBe('bay');
    }

    const sigs = new Set<string>();
    for (const id of FACILITY_ZONE_IDS) {
      const p = resolveZoneAcousticProfile(id);
      expect(p.id).toBe(id);
      expect(p.transitionSec).toBeGreaterThan(0);
      expect(p.ventGain).toBeGreaterThan(0);
      sigs.add(`${p.bunkerWet}:${p.outdoorWet}:${p.rumbleGain}:${p.ventGain}:${p.metalResGain}:${p.machineryGain}`);
    }
    expect(sigs.size).toBe(8);

    // Metallic boxcar & tunnel resonate much higher than office/ward
    expect(ZONE_ACOUSTICS.boxcar.metalResGain).toBeGreaterThan(ZONE_ACOUSTICS.admin.metalResGain * 5);
    expect(ZONE_ACOUSTICS.tunnel.metalResGain).toBeGreaterThan(ZONE_ACOUSTICS.ward.metalResGain * 5);
    // Generator Hall dominates machinery hum; Switchyard is outdoor
    expect(ZONE_ACOUSTICS.power.machineryGain).toBeGreaterThan(ZONE_ACOUSTICS.ward.machineryGain * 3);
    expect(ZONE_ACOUSTICS.yard.isOutdoor).toBe(true);
    // Alias safety (`chamber` -> `vault`)
    expect(resolveZoneAcousticProfile('chamber').id).toBe('vault');
  });

  it('gives all 6 creature archetypes unique vocal & stride-footstep signatures', () => {
    const archetypes: ZombieArchetype[] = ['walker', 'runner', 'brute', 'bloated', 'crawler', 'hound'];
    const sigs = new Set<string>();
    for (const a of archetypes) {
      const v = CREATURE_VOCAL_PROFILES[a];
      expect(v.stepIntervalSec).toBeGreaterThan(0.2);
      sigs.add(`${v.pitchBase}:${v.stepIntervalSec}:${v.groanCooldownMs}`);
    }
    expect(sigs.size).toBe(6);
    // Blind Stalker (`hound`) has fastest predatory cadence & distinct caption
    expect(CREATURE_VOCAL_PROFILES.hound.stepIntervalSec).toBeLessThan(CREATURE_VOCAL_PROFILES.walker.stepIntervalSec);
    expect(CREATURE_VOCAL_PROFILES.hound.captionLabel).toContain('BLIND STALKER');
  });

  it('computes accurate directional sound captions relative to player yaw', () => {
    expect(computeDirectionalCaption(0, 0, 0, 0, -5, 'TEST').dir).toBe('↑ AHEAD');
    expect(computeDirectionalCaption(0, 0, 0, 5, 0, 'TEST').dir).toBe('→ RIGHT');
    expect(computeDirectionalCaption(0, 0, 0, -5, 0, 'TEST').dir).toBe('← LEFT');
    expect(computeDirectionalCaption(0, 0, 0, 0, 5, 'TEST').dir).toBe('↓ BEHIND');
    expect(computeDirectionalCaption(0, 0, 0, 4, -4, 'WALL').text).toBe('[↗ FRONT-RIGHT] WALL');
  });

  it('virtualizes non-critical distant voices and preserves combat-critical audio', () => {
    expect(shouldVirtualizeVoice(30, 25, false)).toBe(true);
    expect(shouldVirtualizeVoice(12, 25, false)).toBe(false);
    expect(shouldVirtualizeVoice(45, 25, true)).toBe(false);
  });

  it('shapes dynamic silence >= 10 dB when idle while protecting combat and reduced-intensity mode', () => {
    const idleDuck = computeSilenceFactor(0.9, false, 0.92, false);
    const idleMult = Math.max(0.06, 1.0 - idleDuck * 0.94);
    const idleDb = 20 * Math.log10(idleMult);
    expect(idleDb).toBeLessThanOrEqual(-10);

    const combatDuck = computeSilenceFactor(0.9, true, 0.92, false);
    expect(combatDuck).toBeLessThanOrEqual(0.12);
    const combatMult = Math.max(0.06, 1.0 - combatDuck * 0.94);
    expect(20 * Math.log10(combatMult)).toBeGreaterThan(-1.5);

    const reducedDuck = computeSilenceFactor(0.9, false, 0.92, true);
    expect(reducedDuck).toBeLessThanOrEqual(0.5);
    expect(reducedDuck).toBeLessThan(idleDuck);
  });

  it('sanitizes and persists new NZ-009 audio preferences', () => {
    const clean = sanitizeSettings({
      creatureVolume: 0.4,
      audioReducedIntensity: true,
      directionalCaptions: true,
    });
    expect(clean.creatureVolume).toBe(0.4);
    expect(clean.audioReducedIntensity).toBe(true);
    expect(clean.directionalCaptions).toBe(true);

    const clamped = sanitizeSettings({ creatureVolume: 99, audioReducedIntensity: 'bad' });
    expect(clamped.creatureVolume).toBe(1);
    expect(clamped.audioReducedIntensity).toBe(false);
  });
});
