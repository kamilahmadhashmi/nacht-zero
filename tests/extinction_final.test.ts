import { describe, expect, it } from 'vitest';
import { FACILITY_ZONE_IDS } from '../src/audio/DeadAirAcoustics';
import { HorrorDirector } from '../src/game/HorrorDirector';
import { sanitizeSettings } from '../src/game/storage';
import { MAPS } from '../src/world/MapData';
import { resolveZoneLighting, ZONE_LIGHTING } from '../src/world/ZoneLighting';

describe('NZ-010..012 Operation Extinction — Final Integration Suite', () => {
  it('defines distinct cinematic lighting & flashlight profiles for all 8 core facility zones', () => {
    expect(Object.keys(ZONE_LIGHTING).sort()).toEqual([...FACILITY_ZONE_IDS].sort());
    const sigs = new Set<string>();
    for (const id of FACILITY_ZONE_IDS) {
      const p = resolveZoneLighting(id);
      expect(p.flashlightIntensity).toBeGreaterThan(5);
      expect(p.flashlightAngle).toBeGreaterThan(0.4);
      expect(p.flashlightAngle).toBeLessThan(0.75);
      sigs.add(`${p.ambientColor}:${p.flashlightColor}:${p.flashlightIntensity}:${p.flashlightAngle}`);
    }
    expect(sigs.size).toBe(8);

    // Every MapData zone resolves cleanly (including expansion zones)
    for (const z of MAPS.depot.zones) {
      expect(resolveZoneLighting(z.id)).toBeDefined();
    }
  });

  it('sanitizes and clamps brightness, touchSensitivity, and reducedFlashing settings', () => {
    const ok = sanitizeSettings({ brightness: 1.25, touchSensitivity: 1.4, reducedFlashing: true });
    expect(ok.brightness).toBe(1.25);
    expect(ok.touchSensitivity).toBe(1.4);
    expect(ok.reducedFlashing).toBe(true);

    const clamped = sanitizeSettings({ brightness: 9.0, touchSensitivity: 0.1, reducedFlashing: 'yes' });
    expect(clamped.brightness).toBe(1.45);
    expect(clamped.touchSensitivity).toBe(0.5);
    expect(clamped.reducedFlashing).toBe(false);
  });

  it('separates triggered lifecycle events from completed entries in anti-repetition checks', () => {
    const dir = new HorrorDirector();
    dir.eventLog.push(
      { t: 10, kind: 'distant_distress', zoneId: 'bay', tension: 0.6, cooldownSec: 44, note: 'triggered' },
      { t: 15, kind: 'distant_distress', zoneId: 'bay', tension: 0.6, cooldownSec: 0, note: 'completed' },
      { t: 28, kind: 'fog_surge', zoneId: 'tunnel', tension: 0.65, cooldownSec: 36, note: 'triggered' },
      { t: 35, kind: 'fog_surge', zoneId: 'vault', tension: 0.65, cooldownSec: 0, note: 'completed' }
    );
    expect(dir.getTriggeredLog().length).toBe(2);
    expect(dir.hasConsecutiveDuplicateTriggers()).toBe(false);

    dir.eventLog.push({ t: 50, kind: 'fog_surge', zoneId: 'yard', tension: 0.65, cooldownSec: 36, note: 'triggered' });
    expect(dir.hasConsecutiveDuplicateTriggers()).toBe(true);
  });
});
