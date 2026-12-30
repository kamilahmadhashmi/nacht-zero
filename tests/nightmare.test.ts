import { describe, expect, it } from 'vitest';
import { DREAD_EVENT_REGISTRY } from '../src/horror/EventRegistry';
import {
  computeCrawlerClingOffset,
  getEntityDisplayName,
  getHorrorIntensityScale,
  isEntityInPlayerGaze,
} from '../src/horror/NightmareEntities';
import { sanitizeSettings } from '../src/game/storage';
import { resolveEffectiveTier } from '../src/game/AutoQuality';

describe('Project Nightmare entities & horror mechanics', () => {
  it('maps all 6 protocol archetypes to distinct non-zombie nightmare entities', () => {
    const names = [
      getEntityDisplayName('walker'),
      getEntityDisplayName('runner'),
      getEntityDisplayName('crawler'),
      getEntityDisplayName('bloated'),
      getEntityDisplayName('brute'),
      getEntityDisplayName('hound'),
    ];
    expect(new Set(names).size).toBe(6);
    expect(names).toContain('THE FLESH MASS');
    expect(names).toContain('THE OBSERVER');
    expect(names).toContain('THE CRAWLER');
    expect(names).toContain('THE MIMIC');
    expect(names).toContain('THE HOLLOW');
    expect(names).toContain('THE FALSE HUMAN');
  });

  it('detects when THE OBSERVER is inside the player gaze cone vs periphery', () => {
    // Camera at (0,0) facing -Z (yaw = 0)
    expect(isEntityInPlayerGaze(0, 0, 0, 0, -10)).toBe(true);
    expect(isEntityInPlayerGaze(0, 0, 0, 0, 10)).toBe(false); // behind player
    expect(isEntityInPlayerGaze(0, 0, 0, 10, 0)).toBe(false); // directly side
    expect(isEntityInPlayerGaze(0, 0, 0, 0, -40)).toBe(false); // beyond maxDist
  });

  it('clings THE CRAWLER along walls outside lunge range and drops on approach', () => {
    expect(computeCrawlerClingOffset(8.0, 1.0, 1, true)).toBeGreaterThan(0.2);
    expect(computeCrawlerClingOffset(2.5, 1.0, 1, true)).toBe(0);
    expect(computeCrawlerClingOffset(8.0, 1.0, 1, false)).toBe(0);
  });

  it('expands DREAD_EVENT_REGISTRY to 26 valid psychological horror events (NZ-006)', () => {
    expect(DREAD_EVENT_REGISTRY.length).toBe(26);
    const ids = DREAD_EVENT_REGISTRY.map((e) => e.id);
    for (const req of [
      'dead_silence', 'walking_knocks', 'hatch_rattle', 'partition_breath', 'rail_release', 'return_signal',
      'mimic_footsteps', 'emergency_announcement', 'object_displacement', 'phantom_door',
      'distant_distress', 'retreating_silhouette', 'dormant_alert', 'stalker_trail',
    ]) {
      expect(ids).toContain(req);
    }
    for (const spec of DREAD_EVENT_REGISTRY) {
      expect(spec.maxDurationSec).toBeGreaterThan(spec.minDurationSec);
      expect(spec.cooldownSec).toBeGreaterThan(0);
    }
  });

  it('supports cinematic graphics preset and horror intensity settings', () => {
    const s = sanitizeSettings({ graphics: 'cinematic', horrorIntensity: 'moderate' });
    expect(s.graphics).toBe('cinematic');
    expect(s.horrorIntensity).toBe('moderate');
    expect(resolveEffectiveTier('cinematic', 'low')).toBe('high');
    expect(getHorrorIntensityScale('full')).toBe(1.0);
    expect(getHorrorIntensityScale('moderate')).toBe(0.6);
    expect(getHorrorIntensityScale('reduced')).toBe(0.25);
  });
});
