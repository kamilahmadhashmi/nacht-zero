import { describe, expect, it } from 'vitest';
import { ASHEN_DEPOT, resolveSurfaceAt } from '../src/world/MapData';
import { FlowFieldPathfinder } from '../src/world/Pathfinder';
import { EXPANSION_COLLIDER_SHELLS } from '../src/world/WorldExpansion';
import type { AABB } from '../src/game/types';

function makePathfinder(): FlowFieldPathfinder {
  const pf = new FlowFieldPathfinder(
    ASHEN_DEPOT.bounds.minX,
    ASHEN_DEPOT.bounds.maxX,
    ASHEN_DEPOT.bounds.minZ,
    ASHEN_DEPOT.bounds.maxZ,
    1.0
  );
  const allWalls = [...ASHEN_DEPOT.walls, ...EXPANSION_COLLIDER_SHELLS];
  const colliders: AABB[] = allWalls
    .filter((w) => w.collides !== false)
    .map((w) => ({
      minX: w.x - w.w * 0.5,
      maxX: w.x + w.w * 0.5,
      minY: w.y - w.h * 0.5,
      maxY: w.y + w.h * 0.5,
      minZ: w.z - w.d * 0.5,
      maxZ: w.z + w.d * 0.5,
    }));
  pf.bakeStaticObstacles(colliders, 0.34);
  return pf;
}

describe('Seamless Map Expansion (Sewers + Bio-Containment)', () => {
  it('keeps full 360-degree enemy navigation loop connected to Ashen Depot', () => {
    const pf = makePathfinder();
    // Goal: spawn inside Loading Bay 04 (with bay blast doors open)
    pf.updateGoal(0, 6.2, true);

    const waypoints: [string, number, number][] = [
      ['Switchyard west approach', -14.5, -19.0],
      ['Portal W threshold', -17.0, -19.0],
      ['West sewer corridor', -23.0, -19.0],
      ['West sewer T-junction', -27.0, -19.0],
      ['Dead-end cistern basin', -27.0, -15.0],
      ['West sewer north spine', -27.0, -27.0],
      ['North cross-tunnel sewer', -15.0, -31.0],
      ['North sump alcove', -11.0, -35.0],
      ['Transition airlock', 3.0, -31.0],
      ['Sci-fi north corridor', 13.0, -31.0],
      ['Chamber west entry', 20.0, -31.0],
      ['Bio-containment north lane', 27.0, -30.5],
      ['Bio-containment east lane', 30.2, -27.0],
      ['Chamber south doorway', 27.0, -21.0],
      ['East entry vestibule', 27.0, -19.0],
      ['East entry corridor', 21.0, -19.0],
      ['Portal E threshold', 17.0, -19.0],
      ['Switchyard east tunnel', 14.5, -19.0],
    ];

    for (const [label, x, z] of waypoints) {
      const dist = pf.getDistanceAt(x, z);
      expect(dist, `Expected ${label} (${x}, ${z}) to be reachable from spawn`).toBeGreaterThanOrEqual(0);
    }
  });

  it('blocks outer sewer/containment walls and central containment cryo pod', () => {
    const pf = makePathfinder();
    expect(pf.isWorldBlocked(-29.05, -19.0)).toBe(true); // west sewer outer wall
    expect(pf.isWorldBlocked(-27.0, -12.95)).toBe(true); // cistern south wall
    expect(pf.isWorldBlocked(-11.0, -37.05)).toBe(true); // north sump outer wall
    expect(pf.isWorldBlocked(33.05, -27.0)).toBe(true);  // chamber east outer wall
    expect(pf.isWorldBlocked(27.0, -33.05)).toBe(true);  // chamber north outer wall
    expect(pf.isWorldBlocked(27.0, -27.0)).toBe(true);   // central cryo pod pedestal
    expect(pf.isWorldBlocked(0.0, -28.95)).toBe(true);   // cross-tunnel south wall
  });

  it('keeps existing map bounds enclosing every expansion zone', () => {
    const b = ASHEN_DEPOT.bounds;
    for (const z of ASHEN_DEPOT.zones) {
      expect(z.minX, `${z.id}.minX`).toBeGreaterThanOrEqual(b.minX);
      expect(z.maxX, `${z.id}.maxX`).toBeLessThanOrEqual(b.maxX);
      expect(z.minZ, `${z.id}.minZ`).toBeGreaterThanOrEqual(b.minZ);
      expect(z.maxZ, `${z.id}.maxZ`).toBeLessThanOrEqual(b.maxZ);
    }
  });

  it('classifies indoor footstep & reverb surfaces across old and new zones', () => {
    expect(resolveSurfaceAt(ASHEN_DEPOT, -23.0, -19.0)).toEqual({ surface: 'concrete', isIndoor: true });
    expect(resolveSurfaceAt(ASHEN_DEPOT, -27.0, -15.0)).toEqual({ surface: 'concrete', isIndoor: true });
    expect(resolveSurfaceAt(ASHEN_DEPOT, -11.0, -35.0)).toEqual({ surface: 'concrete', isIndoor: true });
    expect(resolveSurfaceAt(ASHEN_DEPOT, 13.0, -31.0)).toEqual({ surface: 'metal', isIndoor: true });
    expect(resolveSurfaceAt(ASHEN_DEPOT, 27.0, -24.0)).toEqual({ surface: 'metal', isIndoor: true });
    // Existing zones preserved
    expect(resolveSurfaceAt(ASHEN_DEPOT, 0, -15.2)).toEqual({ surface: 'metal', isIndoor: true });
    expect(resolveSurfaceAt(ASHEN_DEPOT, -9, -15)).toEqual({ surface: 'dirt', isIndoor: false });
    expect(resolveSurfaceAt(ASHEN_DEPOT, 0, 2)).toEqual({ surface: 'concrete', isIndoor: true });
  });

  it('keeps expansion horror apparition anchor points inside valid reachable rooms', () => {
    const pf = makePathfinder();
    pf.updateGoal(0, 6.2, true);
    // Cistern Basin & Bio-Containment 04 behind cryo pod
    expect(pf.getDistanceAt(-27.0, -14.2)).toBeGreaterThanOrEqual(0);
    expect(pf.getDistanceAt(27.0, -30.5)).toBeGreaterThanOrEqual(0);
    expect(resolveSurfaceAt(ASHEN_DEPOT, -27.0, -14.2).isIndoor).toBe(true);
    expect(resolveSurfaceAt(ASHEN_DEPOT, 27.0, -30.5).isIndoor).toBe(true);
  });
});
