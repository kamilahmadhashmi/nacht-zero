import { describe, expect, it } from 'vitest';
import {
  decodeArchetype,
  decodeZombieState,
  encodeArchetype,
  encodeZombieState,
  isSquadWiped,
  parseCoopMessage,
  pickNearestAliveTarget,
} from '../src/net/CoopProtocol';

describe('CoopProtocol encoding', () => {
  it('round-trips all zombie archetypes and clamps invalid indices safely', () => {
    const archetypes = ['walker', 'runner', 'brute', 'crawler', 'bloated', 'hound'] as const;
    for (const a of archetypes) {
      expect(decodeArchetype(encodeArchetype(a))).toBe(a);
    }
    expect(decodeArchetype(-1)).toBe('walker');
    expect(decodeArchetype(999)).toBe('walker');
    expect(decodeArchetype(Number.NaN)).toBe('walker');
  });

  it('round-trips all zombie states and clamps invalid indices safely', () => {
    const states = ['approaching_window', 'breaking_window', 'vaulting', 'chasing', 'dying'] as const;
    for (const s of states) {
      expect(decodeZombieState(encodeZombieState(s))).toBe(s);
    }
    expect(decodeZombieState(-5)).toBe('chasing');
    expect(decodeZombieState(99)).toBe('chasing');
  });
});

describe('parseCoopMessage', () => {
  it('accepts valid welcome, pose, zsnap, hit, and revive messages', () => {
    const welcome = parseCoopMessage({
      type: 'welcome',
      mapId: 'depot',
      difficulty: 'recruit',
      round: 3,
      zombiesToSpawn: 8,
      powerOn: true,
      openDoors: ['depot_west_gate'],
      windowBoards: { dw_south: 2 },
      activeZombies: [[1, 0, 2.5, 0, -4.1, 1.2, 3, 120, 150]],
      started: true,
    });
    expect(welcome).not.toBeNull();
    expect(welcome?.type).toBe('welcome');

    const pose = parseCoopMessage({
      type: 'pose',
      id: 'p2',
      x: 1,
      y: 0,
      z: -2,
      yaw: 0.5,
      hp: 80,
      weaponId: 'buzzsaw',
      state: 'alive',
    });
    expect(pose).toEqual({
      type: 'pose',
      id: 'p2',
      x: 1,
      y: 0,
      z: -2,
      yaw: 0.5,
      hp: 80,
      weaponId: 'buzzsaw',
      state: 'alive',
    });

    const hit = parseCoopMessage({
      type: 'hit',
      shooterId: 'p2',
      zombieId: 12,
      damage: 45,
      headshot: true,
      isKnife: false,
    });
    expect(hit).toEqual({
      type: 'hit',
      shooterId: 'p2',
      zombieId: 12,
      damage: 45,
      headshot: true,
      isKnife: false,
    });

    const revive = parseCoopMessage({ type: 'revive', targetId: 'p1', reviverId: 'p2' });
    expect(revive).toEqual({ type: 'revive', targetId: 'p1', reviverId: 'p2' });

    const zsnap = parseCoopMessage({
      type: 'zsnap',
      seq: 7,
      round: 2,
      remaining: 5,
      zombies: [[4, 1, 0, 0, 0, 0, 3, 100, 100]],
    });
    expect(zsnap?.type).toBe('zsnap');
  });

  it('rejects null, primitives, unknown types, non-finite numbers, invalid enums, and negative damage', () => {
    expect(parseCoopMessage(null)).toBeNull();
    expect(parseCoopMessage('hello')).toBeNull();
    expect(parseCoopMessage(42)).toBeNull();
    expect(parseCoopMessage({ type: 'unknown_hack' })).toBeNull();
    expect(
      parseCoopMessage({
        type: 'pose',
        id: 'p2',
        x: Number.NaN,
        y: 0,
        z: 0,
        yaw: 0,
        hp: 100,
        weaponId: 'ironhand',
        state: 'alive',
      })
    ).toBeNull();
    expect(
      parseCoopMessage({
        type: 'pose',
        id: 'p2',
        x: 0,
        y: Number.POSITIVE_INFINITY,
        z: 0,
        yaw: 0,
        hp: 100,
        weaponId: 'ironhand',
        state: 'alive',
      })
    ).toBeNull();
    expect(
      parseCoopMessage({
        type: 'pose',
        id: 'p2',
        x: 0,
        y: 0,
        z: 0,
        yaw: 0,
        hp: 100,
        weaponId: 'bfg9000',
        state: 'alive',
      })
    ).toBeNull();
    expect(
      parseCoopMessage({
        type: 'hit',
        shooterId: 'p2',
        zombieId: 1,
        damage: -20,
        headshot: false,
        isKnife: false,
      })
    ).toBeNull();
    expect(
      parseCoopMessage({
        type: 'welcome',
        mapId: 'mars',
        difficulty: 'soldier',
        round: 1,
        zombiesToSpawn: 6,
        powerOn: false,
        openDoors: [],
        windowBoards: {},
        activeZombies: [],
        started: false,
      })
    ).toBeNull();
  });
});

describe('Squad targeting & wipe rules', () => {
  it('picks the nearest alive player and ignores downed/dead players', () => {
    const players = [
      { id: 'downed-close', x: 1, z: 0, alive: false },
      { id: 'far', x: 10, z: 0, alive: true },
      { id: 'near', x: 4, z: 0, alive: true },
    ];
    const target = pickNearestAliveTarget(0, 0, players);
    expect(target).not.toBeNull();
    expect(target!.id).toBe('near');
    expect(target!.dist).toBeCloseTo(4, 5);

    expect(
      pickNearestAliveTarget(0, 0, [
        { id: 'a', x: 1, z: 0, alive: false },
        { id: 'b', x: 2, z: 0, alive: false },
      ])
    ).toBeNull();
  });

  it('detects squad wipe accurately', () => {
    expect(isSquadWiped([])).toBe(true);
    expect(isSquadWiped([{ state: 'downed' }, { state: 'dead' }])).toBe(true);
    expect(isSquadWiped([{ state: 'downed' }, { state: 'alive' }])).toBe(false);
    expect(isSquadWiped([{ state: 'alive' }])).toBe(false);
  });
});
