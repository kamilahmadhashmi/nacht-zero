import { describe, expect, it } from 'vitest';
import { FramePacer } from '../src/game/FramePacer';
import { ASHEN_DEPOT, resolveSurfaceAt } from '../src/world/MapData';

describe('FramePacer fractional timing', () => {
  const refreshRates = [60, 75, 90, 120, 144, 165, 240];

  for (const hz of refreshRates) {
    it(`yields ~600 frames in 10s at 60 FPS cap on a ${hz} Hz display`, () => {
      const pacer = new FramePacer();
      const dt = 1 / hz;
      let frames = 0;
      for (let i = 0; i < hz * 10; i++) {
        if (pacer.step(dt, 60)) frames++;
      }
      expect(frames).toBeGreaterThanOrEqual(599);
      expect(frames).toBeLessThanOrEqual(601);
    });

    it(`yields ~300 frames in 10s at 30 FPS cap on a ${hz} Hz display`, () => {
      const pacer = new FramePacer();
      const dt = 1 / hz;
      let frames = 0;
      for (let i = 0; i < hz * 10; i++) {
        if (pacer.step(dt, 30)) frames++;
      }
      expect(frames).toBeGreaterThanOrEqual(299);
      expect(frames).toBeLessThanOrEqual(301);
    });
  }
});

describe('resolveSurfaceAt', () => {
  it('reports enclosed metal inside the Containment Boxcar instead of exterior dirt', () => {
    expect(resolveSurfaceAt(ASHEN_DEPOT, 0, -15.2)).toEqual({ surface: 'metal', isIndoor: true });
    expect(resolveSurfaceAt(ASHEN_DEPOT, -2.5, -14.8)).toEqual({ surface: 'metal', isIndoor: true });
  });

  it('keeps outdoor switchyard and indoor loading bay surfaces accurate', () => {
    expect(resolveSurfaceAt(ASHEN_DEPOT, -9, -15)).toEqual({ surface: 'dirt', isIndoor: false });
    expect(resolveSurfaceAt(ASHEN_DEPOT, 0, 2)).toEqual({ surface: 'concrete', isIndoor: true });
  });
});
