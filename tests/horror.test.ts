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
});
