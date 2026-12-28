import { describe, expect, it } from 'vitest';
import { DREAD_EVENT_REGISTRY } from '../src/horror/EventRegistry';
import { evaluateTension } from '../src/horror/TensionModel';
import { getZombieMotionProfile, shortestAngleDelta, updateZombieAnimController } from '../src/game/ZombieAnimController';
import type { ZombieRig } from '../src/game/ZombieModels';
import * as THREE from 'three';

describe('Project Dreadnought Systems', () => {
  it('registers all 10 required contextual horror events plus 2 atmospheric events', () => {
    const ids = new Set(DREAD_EVENT_REGISTRY.map((e) => e.id));
    const required = [
      'window_apparition',
      'freight_movement',
      'interrupted_footsteps',
      'door_pressure',
      'quarantine_curtain',
      'chain_movement',
      'failed_intercom',
      'undercarriage_movement',
      'distant_shadow',
      'environmental_change',
    ];
    for (const r of required) {
      expect(ids.has(r as never)).toBe(true);
    }
    for (const spec of DREAD_EVENT_REGISTRY) {
      expect(spec.maxDurationSec).toBeGreaterThanOrEqual(spec.minDurationSec);
      expect(spec.cooldownSec).toBeGreaterThan(0);
    }
  });

  it('scores tension higher in calm dark isolated low-HP moments than mid-gunfight', () => {
    const calmDread = evaluateTension({
      zoneId: 'ward',
      timeSinceCombatSec: 9,
      activeEnemies: 1,
      remainingEnemies: 4,
      hpRatio: 0.25,
      ammoRatio: 0.2,
      round: 6,
      powerOn: false,
      fogBlend: 0.8,
      playerSpeed: 1.5,
      teammatesNearby: 0,
    });
    const peakCombat = evaluateTension({
      zoneId: 'bay',
      timeSinceCombatSec: 0.2,
      activeEnemies: 14,
      remainingEnemies: 18,
      hpRatio: 1.0,
      ammoRatio: 1.0,
      round: 2,
      powerOn: true,
      fogBlend: 0,
      playerSpeed: 4.2,
      teammatesNearby: 2,
    });
    expect(calmDread.score).toBeGreaterThan(peakCombat.score);
    expect(calmDread.inAnticipationWindow).toBe(true);
    expect(peakCombat.inAnticipationWindow).toBe(false);
    expect(calmDread.cooldownScale).toBeLessThan(peakCombat.cooldownScale);
  });

  it('computes shortest angular turn delta and distinct Blind Stalker motion profile', () => {
    expect(Math.abs(shortestAngleDelta(0.1, Math.PI * 2 - 0.1) + 0.2)).toBeLessThan(1e-6);
    const walker = getZombieMotionProfile('walker');
    const stalker = getZombieMotionProfile('hound');
    expect(stalker.turnRate).toBeGreaterThan(walker.turnRate);
    expect(stalker.stalkerLungePulse).toBe(true);
    expect(walker.stalkerLungePulse).toBe(false);
  });

  it('applies distance animation LOD (1x <12m, 2x 12-22m, 4x >22m) and weighted turning', () => {
    const dummy = new THREE.Object3D();
    const rig: ZombieRig = {
      root: new THREE.Group(),
      body: new THREE.Group(),
      head: dummy,
      leftArm: dummy,
      rightArm: dummy,
      leftLeg: dummy,
      rightLeg: dummy,
      hitRadius: 0.45,
      headCenterY: 1.5,
      headRadius: 0.25,
      bodyMaxY: 1.8,
      bodyMaterials: [],
      isGlb: false,
    };
    const base = {
      dt: 0.016,
      speed: 2.2,
      baseSpeed: 2.2,
      isAttacking: false,
      isCrawling: false,
      isVaulting: false,
      isDead: false,
      staggerTimer: 0,
      targetYaw: Math.PI,
      currentYaw: 0,
      worldTime: 1.0,
      seed: 1,
      inView: true,
    };
    const near = updateZombieAnimController(rig, 'walker', 1, { ...base, distToPlayer: 6 });
    const mid = updateZombieAnimController(rig, 'walker', 1, { ...base, distToPlayer: 16 });
    const far = updateZombieAnimController(rig, 'walker', 1, { ...base, distToPlayer: 28 });
    const offscreen = updateZombieAnimController(rig, 'walker', 1, { ...base, distToPlayer: 8, inView: false });

    expect(near.telemetry.lodDivider).toBe(1);
    expect(mid.telemetry.lodDivider).toBe(2);
    expect(far.telemetry.lodDivider).toBe(4);
    expect(offscreen.telemetry.lodDivider).toBe(4);
    expect(near.nextYaw).toBeGreaterThan(0);
    expect(near.nextYaw).toBeLessThan(Math.PI);
  });
});
