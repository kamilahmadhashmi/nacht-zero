import { describe, expect, it } from 'vitest';
import {
  HOST_ACTIVE_TIMEOUT_MS,
  HOST_LOADING_TIMEOUT_MS,
  getHostWatchdogTimeoutMs,
} from '../src/net/CoopManager';
import {
  SQUAD_SPAWN_OFFSETS,
  TEAMMATE_CAMERA_CLIP_DIST,
  getSquadSpawnOffset,
  shouldShowRemoteAvatar,
} from '../src/net/CoopProtocol';

describe('NZ-007C co-op spawn separation, avatar clipping & phase-aware watchdog', () => {
  it('assigns non-overlapping Bay 04 spawn offsets (>= 1.5m apart) for all 4 squad slots', () => {
    const pts = [0, 1, 2, 3].map((i) => getSquadSpawnOffset(i));
    expect(pts.length).toBe(SQUAD_SPAWN_OFFSETS.length);
    for (let i = 0; i < pts.length; i++) {
      for (let j = i + 1; j < pts.length; j++) {
        const d = Math.hypot(pts[i].dx - pts[j].dx, pts[i].dz - pts[j].dz);
        expect(d, `slots ${i} and ${j} too close`).toBeGreaterThanOrEqual(1.5);
      }
    }
    // Clamps out-of-range slot indices safely
    expect(getSquadSpawnOffset(-5)).toEqual(pts[0]);
    expect(getSquadSpawnOffset(99)).toEqual(pts[3]);
  });

  it('hides remote avatar only inside local FPS camera bubble without hiding distant teammates', () => {
    expect(TEAMMATE_CAMERA_CLIP_DIST).toBeGreaterThanOrEqual(0.7);
    expect(shouldShowRemoteAvatar('alive', 0.0)).toBe(false);
    expect(shouldShowRemoteAvatar('alive', 0.5)).toBe(false);
    expect(shouldShowRemoteAvatar('downed', 0.84)).toBe(false);
    expect(shouldShowRemoteAvatar('alive', 0.85)).toBe(true);
    expect(shouldShowRemoteAvatar('alive', 2.0)).toBe(true);
    expect(shouldShowRemoteAvatar('alive', 18.5)).toBe(true);
    expect(shouldShowRemoteAvatar('downed', 6.0)).toBe(true);
    expect(shouldShowRemoteAvatar('dead', 5.0)).toBe(false);
  });

  it('uses extended watchdog timeout during map load and restores strict 7s timeout in gameplay', () => {
    expect(HOST_LOADING_TIMEOUT_MS).toBeGreaterThanOrEqual(20000);
    expect(HOST_ACTIVE_TIMEOUT_MS).toBe(7000);
    expect(getHostWatchdogTimeoutMs(true)).toBe(HOST_LOADING_TIMEOUT_MS);
    expect(getHostWatchdogTimeoutMs(false)).toBe(7000);
  });
});
