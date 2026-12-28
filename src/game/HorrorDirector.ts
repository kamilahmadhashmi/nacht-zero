export type HorrorEventKind =
  | 'blackout'
  | 'fog_surge'
  | 'window_silhouette'
  | 'behind_step'
  | 'dead_silence'
  | 'machinery_groan';

export interface HorrorEventState {
  /** 0..1 facility-wide power blackout factor (drops fluorescents, triggers red emergency strobes) */
  blackout: number;
  /** 0..1 extra claustrophobic fog surge injected into `heightFogUniforms.uNzEventFog` */
  eventFog: number;
  /** 0..1 ambient bed ducking factor for uncomfortable `dead_silence` moments */
  silenceDuck: number;
  /** 0..1 flashlight sputter factor during blackout/EMP tension */
  flashlightFlicker: number;
  /** 0..1 subtle structural camera micro-shake during distant machinery rumbles */
  rumbleShake: number;
  /** Active distant window/switchyard silhouette state (`slotIndex` >= 0 when visible) */
  silhouetteSlot: number;
  silhouetteAlpha: number;
  /** Currently active event name for telemetry/debug */
  activeEvent: HorrorEventKind | null;
}

export interface HorrorDirectorCallbacks {
  onPowerFail?: (isOff: boolean) => void;
  onBehindCue?: () => void;
  onMachineryRumble?: () => void;
  onFogSurge?: () => void;
  onDeadSilenceEnd?: () => void;
}

const ALL_EVENTS: readonly HorrorEventKind[] = [
  'blackout',
  'fog_surge',
  'window_silhouette',
  'behind_step',
  'dead_silence',
  'machinery_groan',
];

/**
 * Intensity-paced Survival-Horror Event Director (inspired by *Dead Space Remake*
 * Intensity Director & *Alien: Isolation*).
 *
 * Design principles:
 * - Zero constant jump scares: breathes with calm -> anticipation -> eerie event -> release.
 * - Non-repeating random pool selection.
 * - Respects `reducedMotion` (dampens blackout flicker & camera vibration).
 * - Zero per-frame heap allocations.
 */
export class HorrorDirector {
  public readonly state: HorrorEventState = {
    blackout: 0,
    eventFog: 0,
    silenceDuck: 0,
    flashlightFlicker: 0,
    rumbleShake: 0,
    silhouetteSlot: -1,
    silhouetteAlpha: 0,
    activeEvent: null,
  };

  private nextEventIn = 11.5;
  private activeKind: HorrorEventKind | null = null;
  private elapsed = 0;
  private duration = 0;
  private lastKind: HorrorEventKind | null = null;
  private powerFailEmitted = false;
  private endCueEmitted = false;
  private rng: () => number;

  constructor(rng: () => number = Math.random) {
    this.rng = rng;
  }

  public reset(initialDelay = 11.5): void {
    this.nextEventIn = initialDelay;
    this.activeKind = null;
    this.elapsed = 0;
    this.duration = 0;
    this.lastKind = null;
    this.powerFailEmitted = false;
    this.endCueEmitted = false;
    this.state.blackout = 0;
    this.state.eventFog = 0;
    this.state.silenceDuck = 0;
    this.state.flashlightFlicker = 0;
    this.state.rumbleShake = 0;
    this.state.silhouetteSlot = -1;
    this.state.silhouetteAlpha = 0;
    this.state.activeEvent = null;
  }

  /** Triggers a specific horror event immediately (useful for Round-5 escalation or tests). */
  public trigger(kind: HorrorEventKind, cb?: HorrorDirectorCallbacks, silhouetteSlotCount = 4, forceSlot?: number): void {
    this.activeKind = kind;
    this.lastKind = kind;
    this.elapsed = 0;
    this.powerFailEmitted = false;
    this.endCueEmitted = false;
    this.state.activeEvent = kind;

    switch (kind) {
      case 'blackout':
        this.duration = 5.5 + this.rng() * 3.5;
        this.powerFailEmitted = true;
        cb?.onPowerFail?.(true);
        break;
      case 'fog_surge':
        this.duration = 11.0 + this.rng() * 3.5;
        cb?.onFogSurge?.();
        break;
      case 'window_silhouette':
        this.duration = 4.2 + this.rng() * 2.6;
        this.state.silhouetteSlot =
          forceSlot !== undefined
            ? Math.max(0, Math.min(Math.max(0, silhouetteSlotCount - 1), forceSlot))
            : Math.floor(this.rng() * Math.max(1, silhouetteSlotCount));
        break;
      case 'behind_step':
        this.duration = 2.6;
        cb?.onBehindCue?.();
        break;
      case 'dead_silence':
        this.duration = 6.5 + this.rng() * 2.5;
        break;
      case 'machinery_groan':
        this.duration = 4.5 + this.rng() * 1.8;
        cb?.onMachineryRumble?.();
        break;
    }
  }

  public update(
    dt: number,
    active: boolean,
    round: number,
    fogBlend: number,
    reducedMotion: boolean,
    cb?: HorrorDirectorCallbacks,
    silhouetteSlotCount = 4
  ): HorrorEventState {
    if (!active) {
      this.state.blackout = Math.max(0, this.state.blackout - dt * 2.0);
      this.state.eventFog = Math.max(0, this.state.eventFog - dt * 0.8);
      this.state.silenceDuck = Math.max(0, this.state.silenceDuck - dt * 1.5);
      this.state.flashlightFlicker = 0;
      this.state.rumbleShake = 0;
      this.state.silhouetteAlpha = 0;
      return this.state;
    }

    if (this.activeKind === null) {
      this.state.blackout = Math.max(0, this.state.blackout - dt * 1.2);
      this.state.eventFog = Math.max(0, this.state.eventFog - dt * 0.45);
      this.state.silenceDuck = Math.max(0, this.state.silenceDuck - dt * 0.9);
      this.state.flashlightFlicker = Math.max(0, this.state.flashlightFlicker - dt * 3.0);
      this.state.rumbleShake = Math.max(0, this.state.rumbleShake - dt * 2.4);
      this.state.silhouetteAlpha = Math.max(0, this.state.silhouetteAlpha - dt * 1.8);
      if (this.state.silhouetteAlpha <= 0.01) this.state.silhouetteSlot = -1;

      this.nextEventIn -= dt;
      if (this.nextEventIn <= 0) {
        const chosen = this.pickNextEvent(fogBlend);
        this.trigger(chosen, cb, silhouetteSlotCount);
      }
      return this.state;
    }

    this.elapsed += dt;
    const t = Math.min(1, this.elapsed / Math.max(0.01, this.duration));
    const smoothInOut = Math.sin(t * Math.PI);

    switch (this.activeKind) {
      case 'blackout': {
        const ramp = t < 0.08 ? t / 0.08 : t > 0.86 ? (1 - t) / 0.14 : 1;
        this.state.blackout = Math.max(0, Math.min(1, ramp));
        const sputter =
          !reducedMotion && Math.sin(this.elapsed * 31) * Math.sin(this.elapsed * 13.7) > 0.66 ? 0.82 : 0;
        this.state.flashlightFlicker = sputter * this.state.blackout;
        if (t >= 0.86 && this.powerFailEmitted) {
          this.powerFailEmitted = false;
          cb?.onPowerFail?.(false);
        }
        break;
      }
      case 'fog_surge': {
        const env = t < 0.25 ? t / 0.25 : t > 0.72 ? (1 - t) / 0.28 : 1;
        this.state.eventFog = Math.max(0, Math.min(1, env * 0.92));
        break;
      }
      case 'window_silhouette': {
        const fadeIn = Math.min(1, t / 0.18);
        const fadeOut = Math.min(1, (1 - t) / 0.18);
        // Barely-there apparition that dissolves right before you focus on it
        this.state.silhouetteAlpha = Math.max(0, Math.min(fadeIn, fadeOut) * 0.88);
        break;
      }
      case 'behind_step': {
        this.state.silenceDuck = smoothInOut * 0.35;
        break;
      }
      case 'dead_silence': {
        const env = t < 0.15 ? t / 0.15 : t > 0.88 ? (1 - t) / 0.12 : 1;
        this.state.silenceDuck = env * 0.78;
        if (t > 0.92 && !this.endCueEmitted) {
          this.endCueEmitted = true;
          cb?.onDeadSilenceEnd?.();
        }
        break;
      }
      case 'machinery_groan': {
        this.state.rumbleShake = reducedMotion ? 0 : smoothInOut * 0.65;
        this.state.flashlightFlicker = reducedMotion ? 0 : smoothInOut * 0.24;
        break;
      }
    }

    if (t >= 1) {
      this.activeKind = null;
      this.state.activeEvent = null;
      this.state.blackout = 0;
      this.state.flashlightFlicker = 0;
      this.state.rumbleShake = 0;
      this.state.silhouetteAlpha = 0;
      this.state.silhouetteSlot = -1;
      // Intelligent breathing room: tighter during Round 5+ nightmare waves, calmer early on
      const roundScale = Math.max(0.55, 1.0 - (round - 1) * 0.045);
      const baseGap = fogBlend > 0.4 ? 10.5 : 17.5;
      this.nextEventIn = (baseGap + this.rng() * 11.5) * roundScale;
    }

    return this.state;
  }

  private pickNextEvent(fogBlend: number): HorrorEventKind {
    const candidates = ALL_EVENTS.filter((k) => k !== this.lastKind);
    // Favor blackouts & window silhouettes subtly more during heavy Round-5 dark fog
    if (fogBlend > 0.4 && this.rng() < 0.42) {
      const heavy: HorrorEventKind[] = ['blackout', 'window_silhouette', 'behind_step'];
      const filtered = heavy.filter((k) => k !== this.lastKind);
      if (filtered.length > 0) return filtered[Math.floor(this.rng() * filtered.length)];
    }
    return candidates[Math.floor(this.rng() * candidates.length)];
  }
}
