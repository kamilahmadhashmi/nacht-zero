import { describe, expect, it } from 'vitest';
import { WEAPON_AUDIO_PROFILES } from '../src/audio/WeaponAudioProfiles';
import {
  BOX_WEAPONS,
  computeMaxActiveZombies,
  computeZombieHealth,
  computeZombiesInRound,
  computeZombieSpeed,
  DEFAULT_LEVEL_FOG_MULT,
  DEFAULT_SETTINGS,
  DIFFICULTIES,
  FIFTH_ROUND_FOG_MULT,
  computeHoundStats,
  getLevelFogDensity,
  isFifthRoundFog,
  isZombieImmuneToTrap,
  PERKS,
  pickRandomBoxWeapon,
  WEAPONS,
} from '../src/game/constants';
import { sanitizeSettings } from '../src/game/storage';
import { sampleVaultPose } from '../src/game/ZombieModels';
import { ASHEN_DEPOT } from '../src/world/MapData';
import { FlowFieldPathfinder } from '../src/world/Pathfinder';

describe('FlowFieldPathfinder', () => {
  it('routes smoothly around a solid center wall', () => {
    const pf = new FlowFieldPathfinder(-10, 10, -10, 10, 1.0);
    // Wall spanning x: -1..1, z: -4..4 blocking direct east-west path
    pf.bakeStaticObstacles([{ minX: -1, maxX: 1, minY: 0, maxY: 3, minZ: -4, maxZ: 4 }], 0);
    pf.updateGoal(6, 0, true);

    const d = pf.getDirection(-6, 0);
    expect(d.reachable).toBe(true);
    // Must steer around (either north or south) instead of slamming straight into wall
    expect(Math.abs(d.dz)).toBeGreaterThan(0.2);
    expect(pf.getDistanceAt(-6, 0)).toBeGreaterThan(12); // detour longer than Euclidean 12
  });

  it('blocks closed doors and reroutes immediately when unlocked', () => {
    const pf = new FlowFieldPathfinder(-10, 10, -10, 10, 1.0);
    // Wall with a doorway gap at z: -1..1
    pf.bakeStaticObstacles(
      [
        { minX: -0.5, maxX: 0.5, minY: 0, maxY: 3, minZ: -10, maxZ: -1 },
        { minX: -0.5, maxX: 0.5, minY: 0, maxY: 3, minZ: 1, maxZ: 10 },
      ],
      0
    );

    const doorBox = { minX: -0.5, maxX: 0.5, minY: 0, maxY: 3, minZ: -1.1, maxZ: 1.1 };
    pf.setDynamicObstacles([doorBox], 0);
    pf.updateGoal(5, 0, true);
    expect(pf.getDirection(-5, 0).reachable).toBe(false);

    // Open the door!
    pf.setDynamicObstacles([], 0);
    pf.updateGoal(5, 0, true);
    const open = pf.getDirection(-5, 0);
    expect(open.reachable).toBe(true);
    expect(open.dx).toBeGreaterThan(0.8);
  });
});

describe('Wave & Economy Scaling', () => {
  it('scales zombie health monotonically and exponentially past round 9', () => {
    const r1 = computeZombieHealth(1, 1);
    const r5 = computeZombieHealth(5, 1);
    const r9 = computeZombieHealth(9, 1);
    const r15 = computeZombieHealth(15, 1);
    expect(r1).toBe(150);
    expect(r5).toBeGreaterThan(r1);
    expect(r9).toBe(950);
    expect(r15).toBeGreaterThan(r9 * 1.5);
    expect(computeZombieHealth(5, 0.5)).toBe(Math.round(r5 * 0.5));
  });

  it('caps active zombies and zombie counts cleanly', () => {
    expect(computeZombiesInRound(1, false)).toBe(6);
    expect(computeZombiesInRound(5, true)).toBeGreaterThan(4);
    expect(computeZombiesInRound(40, false)).toBeLessThanOrEqual(54);
    expect(computeMaxActiveZombies(1, 0)).toBeGreaterThanOrEqual(6);
    expect(computeMaxActiveZombies(99, 10)).toBeLessThanOrEqual(28);
  });

  it('ramps zombie speed across rounds', () => {
    expect(computeZombieSpeed(1)).toBeLessThan(computeZombieSpeed(3));
    expect(computeZombieSpeed(3)).toBeLessThan(computeZombieSpeed(8));
    expect(computeZombieSpeed(50)).toBeLessThanOrEqual(5.2);
  });
});

describe('Weapons, Perks & Mystery Box', () => {
  it('ensures every weapon has valid stats and PaP upgrade strictly improves damage', () => {
    for (const w of Object.values(WEAPONS)) {
      expect(w.magSize).toBeGreaterThan(0);
      expect(w.maxReserve).toBeGreaterThanOrEqual(w.magSize);
      expect(w.fireRate).toBeGreaterThan(0);
      expect(w.papDamage).toBeGreaterThanOrEqual(w.damage);
      expect(w.papName.length).toBeGreaterThan(2);
    }
    expect(Object.keys(PERKS)).toHaveLength(5);
  });

  it('picks Mystery Box weapons from the valid pool excluding held items', () => {
    for (let i = 0; i < 30; i++) {
      const picked = pickRandomBoxWeapon(['viper', 'trencher']);
      expect(BOX_WEAPONS).toContain(picked);
      expect(picked).not.toBe('viper');
      expect(picked).not.toBe('trencher');
      expect(picked).not.toBe('ironhand');
    }
  });
});

describe('Settings Sanitization', () => {
  it('clamps invalid values and preserves valid overrides', () => {
    const clean = sanitizeSettings({
      sensitivity: 99,
      fov: 10,
      masterVolume: -5,
      graphics: 'ultra_fake',
      difficulty: 'nightmare',
      mapId: 'depot',
      invertY: true,
    });
    expect(clean.sensitivity).toBe(3.0);
    expect(clean.fov).toBe(60);
    expect(clean.masterVolume).toBe(0);
    expect(clean.graphics).toBe(DEFAULT_SETTINGS.graphics);
    expect(clean.difficulty).toBe('nightmare');
    expect(clean.mapId).toBe('depot');
    expect(clean.invertY).toBe(true);
  });
});

describe('Map Blueprints Structural Integrity', () => {
  for (const map of [ASHEN_DEPOT]) {
    it(`${map.name} keeps all interactables inside bounds and has walkable path from spawn`, () => {
      const { minX, maxX, minZ, maxZ } = map.bounds;
      expect(map.spawn.x).toBeGreaterThan(minX);
      expect(map.spawn.x).toBeLessThan(maxX);
      expect(map.spawn.z).toBeGreaterThan(minZ);
      expect(map.spawn.z).toBeLessThan(maxZ);
      expect(map.windows.length).toBeGreaterThanOrEqual(4);
      expect(map.doors.length).toBeGreaterThanOrEqual(2);
      expect(map.perks.length).toBe(5);
      expect(map.wallBuys.length).toBe(Object.keys(WEAPONS).length);
      expect(map.medkitWallBuy.x).toBeGreaterThan(minX);
      expect(map.medkitWallBuy.x).toBeLessThan(maxX);
      expect(map.medkitWallBuy.z).toBeGreaterThan(minZ);
      expect(map.medkitWallBuy.z).toBeLessThan(maxZ);
      expect(map.grenadeWallBuy.x).toBeGreaterThan(minX);
      expect(map.grenadeWallBuy.x).toBeLessThan(maxX);
      expect(map.grenadeWallBuy.z).toBeGreaterThan(minZ);
      expect(map.grenadeWallBuy.z).toBeLessThan(maxZ);
      const medToGrenade = Math.hypot(
        map.medkitWallBuy.x - map.grenadeWallBuy.x,
        map.medkitWallBuy.z - map.grenadeWallBuy.z
      );
      expect(medToGrenade).toBeGreaterThanOrEqual(1.5);
      expect(medToGrenade).toBeLessThanOrEqual(2.5);
      const wallIds = new Set(map.wallBuys.map((wb) => wb.weaponId));
      for (const id of Object.keys(WEAPONS) as (keyof typeof WEAPONS)[]) {
        expect(wallIds.has(id)).toBe(true);
        expect((WEAPONS[id].wallCost ?? 0)).toBeGreaterThan(0);
      }

      for (const wb of map.wallBuys) {
        expect(WEAPONS[wb.weaponId]).toBeDefined();
      }
      for (const pk of map.perks) {
        expect(PERKS[pk.perkId]).toBeDefined();
      }

      // Verify electric trap bars sit strictly inside a doorway frame
      const trapCenterX = (map.trap.minX + map.trap.maxX) / 2;
      const trapCenterZ = (map.trap.minZ + map.trap.maxZ) / 2;
      const matchingDoor = map.doors.find(
        (d) => Math.abs(d.x - trapCenterX) < 0.05 && Math.abs(d.z - trapCenterZ) < 0.05
      );
      expect(matchingDoor).toBeDefined();
      expect(map.trap.maxX - map.trap.minX).toBeLessThanOrEqual(matchingDoor!.width);
      expect(map.trap.maxZ - map.trap.minZ).toBeLessThanOrEqual(matchingDoor!.depth);

      // Verify spawn isn't embedded in a wall
      const pf = new FlowFieldPathfinder(minX, maxX, minZ, maxZ, 1.0);
      pf.bakeStaticObstacles(
        map.walls
          .filter((w) => w.collides !== false)
          .map((w) => ({
            minX: w.x - w.w / 2,
            maxX: w.x + w.w / 2,
            minY: w.y - w.h / 2,
            maxY: w.y + w.h / 2,
            minZ: w.z - w.d / 2,
            maxZ: w.z + w.d / 2,
          })),
        0.34
      );
      expect(pf.isWorldBlocked(map.spawn.x, map.spawn.z)).toBe(false);
    });

    it(`${map.name} keeps locked-sector windows unreachable until their doors unlock`, () => {
      const { minX, maxX, minZ, maxZ } = map.bounds;
      const pf = new FlowFieldPathfinder(minX, maxX, minZ, maxZ, 1.0);
      pf.bakeStaticObstacles(
        map.walls
          .filter((w) => w.collides !== false)
          .map((w) => ({
            minX: w.x - w.w / 2,
            maxX: w.x + w.w / 2,
            minY: w.y - w.h / 2,
            maxY: w.y + w.h / 2,
            minZ: w.z - w.d / 2,
            maxZ: w.z + w.d / 2,
          })),
        0.34
      );
      pf.setDynamicObstacles(
        map.doors.map((d) => ({
          minX: d.x - d.width / 2,
          maxX: d.x + d.width / 2,
          minY: 0,
          maxY: d.height,
          minZ: d.z - d.depth / 2,
          maxZ: d.z + d.depth / 2,
        })),
        0.2
      );
      pf.updateGoal(map.spawn.x, map.spawn.z, true);

      const reachableLocked = map.windows.filter((w) => pf.getDistanceAt(w.entryX, w.entryZ) !== -1);
      // Spawn room has 3 windows in both maps; locked Armory/Trench/Yard windows must NOT be reachable yet
      expect(reachableLocked.length).toBe(3);

      // Once all doors open, EVERY window on the map becomes reachable
      pf.setDynamicObstacles([], 0.2);
      pf.updateGoal(map.spawn.x, map.spawn.z, true);
      const reachableOpen = map.windows.filter((w) => pf.getDistanceAt(w.entryX, w.entryZ) !== -1);
      expect(reachableOpen.length).toBe(map.windows.length);
    });
  }
});

describe('Zombie Window Climb / Vault Animation', () => {
  it('lifts feet cleanly over the 1.0m window sill, leans forward, and lands flush at floor height', () => {
    for (const arch of ['walker', 'runner', 'brute', 'crawler', 'bloated', 'hound'] as const) {
      const start = sampleVaultPose(0, arch);
      const mid = sampleVaultPose(0.53, arch);
      const end = sampleVaultPose(1, arch);

      expect(start.horiz).toBe(0);
      expect(start.y).toBe(0);
      expect(start.pitch).toBe(0);

      expect(mid.horiz).toBeGreaterThan(0.35);
      expect(mid.horiz).toBeLessThan(0.68);
      expect(mid.y).toBeGreaterThan(0.75);
      expect(mid.pitch).toBeGreaterThan(0.4);
      expect(mid.tuck).toBeGreaterThan(0.7);

      expect(end.horiz).toBe(1);
      expect(end.y).toBe(0);
      expect(end.pitch).toBe(0);
      expect(end.roll).toBe(0);
      expect(end.tuck).toBe(0);
    }
  });
});

describe('Unique Weapon Audio Identities', () => {
  it('assigns a unique primary firing recording and complete mechanical profile to every weapon', () => {
    const weaponIds = Object.keys(WEAPONS) as (keyof typeof WEAPONS)[];
    const primarySet = new Set<string>();

    for (const id of weaponIds) {
      const profile = WEAPON_AUDIO_PROFILES[id];
      expect(profile).toBeDefined();
      expect(profile.fireSamples.length).toBeGreaterThan(0);

      for (const rel of profile.fireSamples) {
        expect(rel.startsWith('./audio/')).toBe(true);
        expect(primarySet.has(rel)).toBe(false);
        primarySet.add(rel);
      }

      expect(profile.mechSample.startsWith('./audio/')).toBe(true);
      expect(profile.dryClickSample.startsWith('./audio/')).toBe(true);
      expect(profile.fireGain).toBeGreaterThan(0);
      expect(profile.maxDist).toBeGreaterThan(profile.refDist);
    }

    expect(primarySet.size).toBe(weaponIds.length);
  });
});

describe('Constant Default Fog & 3x Fifth-Round Fog', () => {
  it('keeps former Round 5 fog constant across normal rounds and multiplies by 3x every 5th round', () => {
    const base = 0.025;
    const expectedDefault = base * DEFAULT_LEVEL_FOG_MULT;
    expect(FIFTH_ROUND_FOG_MULT).toBe(3);
    for (const r of [1, 2, 3, 4, 6, 9, 11, 14]) {
      expect(isFifthRoundFog(r)).toBe(false);
      expect(getLevelFogDensity(base, r)).toBeCloseTo(expectedDefault, 6);
    }
    for (const r of [5, 10, 15, 20, 25]) {
      expect(isFifthRoundFog(r)).toBe(true);
      expect(getLevelFogDensity(base, r)).toBeCloseTo(expectedDefault * 3, 6);
    }
  });
});

describe('Hound Power, Trap Immunity & Unique Death Audio', () => {
  it('grants electrical arc trap immunity exclusively to hounds', () => {
    expect(isZombieImmuneToTrap('hound')).toBe(true);
    for (const arch of ['walker', 'runner', 'crawler', 'brute', 'bloated'] as const) {
      expect(isZombieImmuneToTrap(arch)).toBe(false);
    }
  });

  it('scales hounds to be faster, deadlier, and more aggressive than regular zombies with readable windup', () => {
    for (const diff of Object.values(DIFFICULTIES)) {
      const h1 = computeHoundStats(1, diff);
      const h5 = computeHoundStats(5, diff);
      expect(h5.speed).toBeGreaterThan(computeZombieSpeed(5, diff.speedMult));
      expect(h5.speed).toBeLessThanOrEqual(7.4);
      expect(h5.damage).toBeGreaterThan(diff.damagePerHit);
      expect(h5.attackCooldown).toBeLessThan(0.95);
      expect(h5.attackRange).toBeGreaterThan(1.48);
      expect(h5.attackWindup).toBeGreaterThan(0.15);
      expect(h5.hp).toBeGreaterThan(h1.hp);
    }
  });
});
