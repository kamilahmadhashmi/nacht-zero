import { describe, expect, it, vi } from 'vitest';
import { HorrorDirector } from '../src/game/HorrorDirector';

describe('HorrorDirector', () => {
  it('stays calm when inactive and smoothly decays effects', () => {
    const d = new HorrorDirector(() => 0.5);
    d.trigger('blackout');
    d.update(0.6, true, 1, 0, false);
    expect(d.state.blackout).toBeGreaterThan(0.5);

    for (let i = 0; i < 15; i++) {
      d.update(0.2, false, 1, 0, false);
    }
    expect(d.state.blackout).toBe(0);
    expect(d.state.silenceDuck).toBe(0);
    expect(d.state.silhouetteAlpha).toBe(0);
  });

  it('fires blackout callbacks on power drop and recovery', () => {
    const onPowerFail = vi.fn();
    const d = new HorrorDirector(() => 0.0);
    d.trigger('blackout', { onPowerFail });
    expect(onPowerFail).toHaveBeenCalledWith(true);

    // Advance past recovery threshold (duration = 5.5s when rng=0)
    for (let i = 0; i < 30; i++) {
      d.update(0.2, true, 1, 0, false, { onPowerFail });
    }
    expect(onPowerFail).toHaveBeenCalledWith(false);
    expect(d.state.activeEvent).toBeNull();
    expect(d.state.blackout).toBe(0);
  });

  it('suppresses flashlight sputter and rumble shake when reducedMotion is enabled', () => {
    const d = new HorrorDirector(() => 0.5);
    d.trigger('machinery_groan');
    d.update(1.5, true, 3, 0, true);
    expect(d.state.rumbleShake).toBe(0);
    expect(d.state.flashlightFlicker).toBe(0);

    d.trigger('blackout');
    for (let i = 0; i < 20; i++) {
      d.update(0.1, true, 3, 0, true);
      expect(d.state.flashlightFlicker).toBe(0);
    }
  });

  it('drives fog_surge envelope and window_silhouette visibility cleanly', () => {
    const d = new HorrorDirector(() => 0.25);
    d.trigger('fog_surge');
    d.update(4.0, true, 2, 0, false);
    expect(d.state.eventFog).toBeGreaterThan(0.8);

    d.trigger('window_silhouette', undefined, 4);
    expect(d.state.silhouetteSlot).toBe(1);
    d.update(2.0, true, 2, 0, false);
    expect(d.state.silhouetteAlpha).toBeGreaterThan(0.5);

    for (let i = 0; i < 30; i++) d.update(0.2, true, 2, 0, false);
    expect(d.state.silhouetteSlot).toBe(-1);
    expect(d.state.silhouetteAlpha).toBe(0);
  });

  it('ducks ambience for dead_silence and fires end echo once', () => {
    const onDeadSilenceEnd = vi.fn();
    const d = new HorrorDirector(() => 0.0);
    d.trigger('dead_silence', { onDeadSilenceEnd });
    d.update(2.0, true, 1, 0, false, { onDeadSilenceEnd });
    expect(d.state.silenceDuck).toBeGreaterThan(0.7);

    for (let i = 0; i < 30; i++) {
      d.update(0.2, true, 1, 0, false, { onDeadSilenceEnd });
    }
    expect(onDeadSilenceEnd).toHaveBeenCalledTimes(1);
  });

  it('triggers all newly wired Project Dreadnought events with callbacks and visual envelopes', () => {
    const cb = {
      onDoorPressure: vi.fn(),
      onFailedIntercom: vi.fn(),
      onFreightShift: vi.fn(),
      onUndercarriageScrape: vi.fn(),
      onChainImpulse: vi.fn(),
      onQuarantineCurtain: vi.fn(),
      onEnvironmentalChange: vi.fn(),
    };
    const d = new HorrorDirector(() => 0.5);

    d.trigger('door_pressure', cb);
    expect(cb.onDoorPressure).toHaveBeenCalledTimes(1);
    d.update(0.6, true, 1, 0, false, cb);
    expect(d.state.activeEvent).toBe('door_pressure');

    d.trigger('failed_intercom', cb);
    expect(cb.onFailedIntercom).toHaveBeenCalledTimes(1);

    d.trigger('freight_movement', cb);
    expect(cb.onFreightShift).toHaveBeenCalledTimes(1);
    d.update(1.8, true, 1, 0, false, cb);
    expect(d.state.chainImpulse).toBeGreaterThan(0);

    d.trigger('undercarriage_movement', cb);
    expect(cb.onUndercarriageScrape).toHaveBeenCalledTimes(1);

    d.trigger('chain_movement', cb);
    expect(cb.onChainImpulse).toHaveBeenCalledTimes(1);
    d.update(2.4, true, 1, 0, false, cb);
    expect(d.state.chainImpulse).toBeGreaterThan(0.5);

    d.trigger('quarantine_curtain', cb);
    expect(cb.onQuarantineCurtain).toHaveBeenCalledTimes(1);
    d.update(2.0, true, 1, 0, false, cb);
    expect(d.state.curtainGust).toBeGreaterThan(0.5);

    d.trigger('environmental_change', cb);
    expect(cb.onEnvironmentalChange).toHaveBeenCalledTimes(1);
    d.update(2.8, true, 1, 0, false, cb);
    expect(d.state.envFlickerShift).toBeGreaterThan(0.5);

    d.trigger('distant_shadow', cb, 4);
    d.update(2.0, true, 1, 0, false, cb);
    expect(d.state.silhouetteAlpha).toBeGreaterThan(0.3);
    expect(d.state.silhouetteSlot).toBe(3);
  });

  it('respects zone eligibility and TensionModel scoring in automatic scheduling', () => {
    const d = new HorrorDirector(() => 0.0);
    d.reset(0.05);
    d.update(0.2, true, 3, 0.2, false, undefined, 4, {
      hasSealedDoor: false,
      tension: {
        zoneId: 'yard',
        timeSinceCombatSec: 8,
        activeEnemies: 1,
        remainingEnemies: 4,
        hpRatio: 0.4,
        ammoRatio: 0.5,
        round: 3,
        powerOn: false,
        fogBlend: 0.2,
        playerSpeed: 1.2,
        teammatesNearby: 0,
      },
    });
    expect(d.state.tensionScore).toBeGreaterThan(0.5);
    expect(d.state.activeEvent).not.toBeNull();
    // Sealed-door events must NOT fire when hasSealedDoor is false, nor Quarantine-only in yard
    expect(d.state.activeEvent).not.toBe('door_pressure');
    expect(d.state.activeEvent).not.toBe('quarantine_curtain');
  });

  it('NZ-006 #1: vanishes window_apparition immediately when player looks away after seeing it', () => {
    const onApparitionVanish = vi.fn();
    const d = new HorrorDirector(() => 0.2);
    d.trigger('window_apparition', { onApparitionVanish }, 4, 0, 'bay');
    // Look directly at the figure
    d.update(0.6, true, 1, 0, false, { onApparitionVanish }, 4, { lookingAtApparition: true });
    expect(d.state.silhouetteAlpha).toBeGreaterThan(0.4);
    expect(onApparitionVanish).not.toHaveBeenCalled();

    // Look away -> vanishes instantly with soft latch callback
    d.update(0.1, true, 1, 0, false, { onApparitionVanish }, 4, { lookedAwayFromApparition: true });
    expect(onApparitionVanish).toHaveBeenCalledTimes(1);
    expect(d.state.gazeVanished).toBe(true);
    expect(d.state.silhouetteAlpha).toBe(0);
    expect(d.state.activeEvent).toBeNull();
  });

  it('NZ-006 #2: mimic_footsteps echo movement then continue extra steps after player stops', () => {
    const steps: boolean[] = [];
    const d = new HorrorDirector(() => 0.0); // queues 2 extra steps
    d.trigger('mimic_footsteps', undefined, 4, undefined, 'bay');
    const cb = { onMimicStep: (extra: boolean) => steps.push(extra) };
    // Player moves
    for (let i = 0; i < 6; i++) {
      d.update(0.2, true, 1, 0, false, cb, 4, { tension: { zoneId: 'bay', timeSinceCombatSec: 10, activeEnemies: 0, remainingEnemies: 0, hpRatio: 1, ammoRatio: 1, round: 1, powerOn: true, fogBlend: 0, playerSpeed: 3.2, teammatesNearby: 0, enemyFreeMode: true } });
    }
    expect(steps.some((e) => !e)).toBe(true);
    // Player stops -> eerie extra steps continue!
    for (let i = 0; i < 12; i++) {
      d.update(0.2, true, 1, 0, false, cb, 4, { tension: { zoneId: 'bay', timeSinceCombatSec: 12, activeEnemies: 0, remainingEnemies: 0, hpRatio: 1, ammoRatio: 1, round: 1, powerOn: true, fogBlend: 0, playerSpeed: 0, teammatesNearby: 0, enemyFreeMode: true } });
    }
    expect(steps.filter((e) => e).length).toBeGreaterThanOrEqual(2);
  });

  it('NZ-006 #3/#4/#6/#7/#8/#9/#10: triggers impacts, PA silence cut, phantom door, retreat, dormant alert & event log', () => {
    const impacts: number[] = [];
    const cb = {
      onFreightImpact: (b: number) => impacts.push(b),
      onEmergencyAnnouncement: vi.fn(),
      onPhantomDoorCreak: vi.fn(),
      onDistantDistress: vi.fn(),
      onSilhouetteRetreat: vi.fn(),
      onDormantAlert: vi.fn(),
      onStalkerTrail: vi.fn(),
      onObjectDisplace: vi.fn(),
    };
    const d = new HorrorDirector(() => 0.1);

    // #3 multi-beat sealed boxcar impacts
    d.trigger('freight_movement', cb, 4, undefined, 'yard');
    for (let i = 0; i < 20; i++) d.update(0.25, true, 1, 0, false, cb);
    expect(impacts).toEqual([0, 1, 2]);

    // #4 PA cuts abruptly into dead unexplained silence
    d.trigger('emergency_announcement', cb, 4, undefined, 'bay');
    expect(cb.onEmergencyAnnouncement).toHaveBeenCalledTimes(1);
    d.update(3.8, true, 1, 0, false, cb);
    expect(d.state.silenceDuck).toBeGreaterThanOrEqual(0.85);

    // #6 non-progression phantom door slowly creaks ajar
    d.trigger('phantom_door', cb, 4, 0, 'ward');
    expect(cb.onPhantomDoorCreak).toHaveBeenCalledWith('ward_closet');
    d.update(2.8, true, 1, 0, false, cb);
    expect(d.state.phantomDoorProgress).toBeGreaterThan(0.5);

    // #8 peripheral silhouette retreats when illuminated by flashlight
    d.trigger('retreating_silhouette', cb, 4, 0, 'bay');
    expect(d.state.silhouettePeripheral).toBe(true);
    d.update(0.4, true, 1, 0, false, cb, 4, { illuminatingSilhouette: true });
    expect(cb.onSilhouetteRetreat).toHaveBeenCalledTimes(1);
    expect(d.state.silhouetteRetreat).toBeGreaterThan(0.5);
    d.update(0.5, true, 1, 0, false, cb, 4, { illuminatingSilhouette: true });
    expect(d.state.activeEvent).toBeNull(); // finished retreating cleanly into darkness

    // #9 dormant husk lifts head when approached
    d.trigger('dormant_alert', cb, 4, undefined, 'bay');
    expect(cb.onDormantAlert).toHaveBeenCalledTimes(1);
    d.update(2.5, true, 1, 0, false, cb, 4, { distToDormant: 4.5 });
    expect(d.state.dormantAlertLevel).toBeGreaterThan(0.6);

    // #5, #7, #10 + cooldown & telemetry log verification
    d.trigger('object_displacement', cb, 4, undefined, 'ward');
    d.trigger('distant_distress', cb, 4, undefined, 'admin');
    d.trigger('stalker_trail', cb, 4, undefined, 'bay');
    expect(cb.onObjectDisplace).toHaveBeenCalledWith('ward');
    expect(cb.onDistantDistress).toHaveBeenCalledTimes(1);
    expect(cb.onStalkerTrail).toHaveBeenCalledTimes(1);
    expect(d.eventLog.length).toBeGreaterThanOrEqual(8);
    expect(Object.keys(d.getCooldownSnapshot()).length).toBeGreaterThanOrEqual(5);
  });

  it('NZ-006B: deterministic 360s autonomous director respects cooldowns, anti-repeat, silence, power & LOS gates', () => {
    // Deterministic LCG PRNG
    let seed = 1337;
    const rng = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const d = new HorrorDirector(rng);
    d.reset(2.0);
    const triggers: Array<{ t: number; kind: string }> = [];
    const completions: Array<{ t: number; kind: string }> = [];
    const lastFiredAt = new Map<string, number>();

    let simT = 0;
    const dt = 0.25;
    for (let step = 0; step < 1440; step++) {
      simT += dt;
      const before = d.eventLog.length;
      const zoneId = step % 400 < 200 ? 'bay' : 'ward';
      const powerOn = step % 600 < 300;
      const speed = step % 120 < 60 ? 3.2 : 0;
      // Deliberately disallow displacement & phantom door during the first half to prove clean skipping!
      const canDisplace = step > 720 ? 'yard' : null;
      const eligDoor = step > 720 ? 'ward_closet' : null;
      d.update(dt, true, 1, 0, false, undefined, 4, {
        hasSealedDoor: true,
        hasRoomRevisit: step > 720,
        canDisplaceZoneId: canDisplace,
        eligiblePhantomDoorId: eligDoor,
        tension: {
          zoneId,
          timeSinceCombatSec: 15,
          activeEnemies: 0,
          remainingEnemies: 0,
          hpRatio: 1,
          ammoRatio: 1,
          round: 1,
          powerOn,
          fogBlend: 0.1,
          playerSpeed: speed,
          teammatesNearby: 0,
          roomVisits: step > 720 ? 2 : 1,
          flashlightOn: true,
          enemyFreeMode: true,
        },
      });
      for (let i = before; i < d.eventLog.length; i++) {
        const e = d.eventLog[i];
        if (e.note === 'triggered') {
          // ZERO manual triggerEvent calls!
          if (triggers.length > 0) {
            expect(e.kind).not.toBe(triggers[triggers.length - 1].kind); // anti-repeat
          }
          if (completions.length > 0) {
            const gap = e.t - completions[completions.length - 1].t;
            expect(gap).toBeGreaterThanOrEqual(4.5); // deliberate silence gap
          }
          if (step <= 720) {
            expect(e.kind).not.toBe('object_displacement'); // LOS/revisit guard
            expect(e.kind).not.toBe('phantom_door'); // hidden behind-player guard
          }
          if (lastFiredAt.has(e.kind)) {
            expect(e.t - lastFiredAt.get(e.kind)!).toBeGreaterThanOrEqual(18); // cooldown enforced
          }
          lastFiredAt.set(e.kind, e.t);
          triggers.push({ t: e.t, kind: e.kind });
        } else if (e.note === 'completed') {
          completions.push({ t: e.t, kind: e.kind });
        }
      }
    }
    expect(d.autonomousScheduledCount).toBe(triggers.length);
    expect(triggers.length).toBeGreaterThanOrEqual(8);
  });

  it('NZ-006B: WatchingFacility strictly refuses observed object displacement & front-facing phantom doors', async () => {
    const { WatchingFacility } = await import('../src/horror/WatchingFacility');
    const wf = new WatchingFacility();
    // Never moves a prop when inside its zone or visible in frustum!
    expect(wf.displaceZonePropSafe('bay', 'bay', () => false)).toBe(false);
    expect(wf.displaceZonePropSafe('ward', 'bay', () => true)).toBe(false);
    expect(wf.displacementCount).toBe(0);
    // Allowed ONLY when out-of-room AND unobserved
    expect(wf.displaceZonePropSafe('ward', 'bay', () => false)).toBe(true);
    expect(wf.displacementCount).toBe(1);

    // Facing -X toward ward_closet (-10.56, -2.4): NEVER picks ward_closet; with 11.5m maxDist returns null!
    expect(wf.pickPhantomDoorBehindPlayer(-4, -2.4, Math.PI / 2, () => false, 2.5, 11.5, 'bay')).toBeNull();
    expect(wf.pickPhantomDoorBehindPlayer(-4, -2.4, Math.PI / 2, () => false, 2.5, 14.0, 'bay')).not.toBe('ward_closet');
    // Selected cleanly when player faces AWAY (-X is behind player at yaw = -pi/2!) in suitable room and not visible
    expect(wf.pickPhantomDoorBehindPlayer(-4, -2.4, -Math.PI / 2, () => false, 2.5, 14.0, 'bay')).toBe('ward_closet');
    // Rejected when player is in an unsuitable room ('yard')!
    expect(wf.pickPhantomDoorBehindPlayer(-4, -2.4, -Math.PI / 2, () => false, 2.5, 14.0, 'yard')).toBeNull();
    // Still rejected if frustum claims Box3 visible!
    expect(wf.pickPhantomDoorBehindPlayer(-4, -2.4, -Math.PI / 2, () => true, 2.5, 14.0, 'bay')).toBeNull();
    wf.dispose();
  });
});
