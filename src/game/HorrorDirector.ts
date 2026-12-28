import { DREAD_EVENT_MAP, DREAD_EVENT_REGISTRY, type DreadEventKind } from '../horror/EventRegistry';
import { evaluateTension, type TensionSnapshot } from '../horror/TensionModel';

export type HorrorEventKind =
  | 'blackout'
  | 'fog_surge'
  | 'window_silhouette'
  | 'behind_step'
  | 'dead_silence'
  | 'machinery_groan'
  | DreadEventKind;

export interface HorrorEventState {
  /** 0..1 facility-wide power blackout factor (drops fluorescents, triggers red emergency strobes) */
  blackout: number;
  /** 0..1 extra claustrophobic fog surge injected into `heightFogUniforms.uNzEventFog` */
  eventFog: number;
  /** 0..1 ambient bed ducking factor for uncomfortable `dead_silence` moments */
  silenceDuck: number;
  /** 0..1 flashlight sputter factor during blackout/EMP tension */
  flashlightFlicker: number;
  /** 0..1 subtle structural camera micro-shake during distant machinery rumbles / freight shifts */
  rumbleShake: number;
  /** 0..1 sudden draft impulse driving hanging chain sway (`chain_movement`) */
  chainImpulse: number;
  /** 0..1 sterile air-handling gust billowing Quarantine Ward isolation curtains (`quarantine_curtain`) */
  curtainGust: number;
  /** 0..1 subtle environmental lamp/lighting drift (`environmental_change`) */
  envFlickerShift: number;
  /** Latest computed contextual tension score (0..1) */
  tensionScore: number;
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
  onDoorPressure?: () => void;
  onFailedIntercom?: () => void;
  onFreightShift?: () => void;
  onUndercarriageScrape?: () => void;
  onChainImpulse?: () => void;
  onQuarantineCurtain?: () => void;
  onEnvironmentalChange?: () => void;
}

export interface HorrorUpdateContext {
  tension?: TensionSnapshot;
  hasSealedDoor?: boolean;
}

/** Map legacy alias IDs to canonical EventRegistry specs */
function toRegistryKey(kind: HorrorEventKind): DreadEventKind {
  if (kind === 'window_silhouette') return 'window_apparition';
  if (kind === 'behind_step') return 'interrupted_footsteps';
  if (kind === 'machinery_groan') return 'freight_movement';
  return kind;
}

const ALL_EVENTS: readonly HorrorEventKind[] = [
  'blackout',
  'fog_surge',
  'window_silhouette',
  'behind_step',
  'dead_silence',
  'machinery_groan',
  'freight_movement',
  'door_pressure',
  'quarantine_curtain',
  'chain_movement',
  'failed_intercom',
  'undercarriage_movement',
  'distant_shadow',
  'environmental_change',
  'walking_knocks',
  'hatch_rattle',
  'partition_breath',
  'rail_release',
  'return_signal',
];

/**
 * Intensity-paced Survival-Horror Event Director powered by `TensionModel` and `DREAD_EVENT_REGISTRY`.
 *
 * Design principles:
 * - Zero constant jump scares: breathes with calm -> anticipation -> eerie event -> release.
 * - Evaluates live player zone, HP/ammo pressure, combat calm, darkness & fog via `evaluateTension()`.
 * - Enforces per-event cooldowns, zone eligibility, sealed-door checks & non-repeating selection.
 * - Respects `reducedMotion` (dampens blackout flicker, chain swing & camera vibration).
 */
export class HorrorDirector {
  public readonly state: HorrorEventState = {
    blackout: 0,
    eventFog: 0,
    silenceDuck: 0,
    flashlightFlicker: 0,
    rumbleShake: 0,
    chainImpulse: 0,
    curtainGust: 0,
    envFlickerShift: 0,
    tensionScore: 0.2,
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
  private cooldowns = new Map<DreadEventKind, number>();
  private rng: () => number;

  constructor(rng: () => number = Math.random) {
    this.rng = rng;
  }

  public static listEvents(): readonly HorrorEventKind[] {
    return ALL_EVENTS;
  }

  public reset(initialDelay = 11.5): void {
    this.nextEventIn = initialDelay;
    this.activeKind = null;
    this.elapsed = 0;
    this.duration = 0;
    this.lastKind = null;
    this.powerFailEmitted = false;
    this.endCueEmitted = false;
    this.cooldowns.clear();
    this.state.blackout = 0;
    this.state.eventFog = 0;
    this.state.silenceDuck = 0;
    this.state.flashlightFlicker = 0;
    this.state.rumbleShake = 0;
    this.state.chainImpulse = 0;
    this.state.curtainGust = 0;
    this.state.envFlickerShift = 0;
    this.state.tensionScore = 0.2;
    this.state.silhouetteSlot = -1;
    this.state.silhouetteAlpha = 0;
    this.state.activeEvent = null;
  }

  /** Triggers a specific horror event immediately (live scheduler, Round-5 escalation, or dev tests). */
  public trigger(kind: HorrorEventKind, cb?: HorrorDirectorCallbacks, silhouetteSlotCount = 4, forceSlot?: number): void {
    this.activeKind = kind;
    this.lastKind = kind;
    this.elapsed = 0;
    this.powerFailEmitted = false;
    this.endCueEmitted = false;
    this.state.activeEvent = kind;

    const regKey = toRegistryKey(kind);
    const spec = DREAD_EVENT_MAP[regKey];
    if (spec) {
      this.cooldowns.set(regKey, spec.cooldownSec);
    }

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
      case 'window_apparition':
        this.duration = 4.2 + this.rng() * 2.6;
        this.state.silhouetteSlot =
          forceSlot !== undefined
            ? Math.max(0, Math.min(Math.max(0, silhouetteSlotCount - 1), forceSlot))
            : Math.floor(this.rng() * Math.max(1, silhouetteSlotCount));
        break;
      case 'distant_shadow':
        this.duration = 4.4 + this.rng() * 1.4;
        // Favor the exterior open Containment Boxcar doorway / Switchyard edge slot
        this.state.silhouetteSlot =
          forceSlot !== undefined
            ? Math.max(0, Math.min(Math.max(0, silhouetteSlotCount - 1), forceSlot))
            : Math.max(0, silhouetteSlotCount - 1);
        break;
      case 'behind_step':
      case 'interrupted_footsteps':
        this.duration = 2.6 + this.rng() * 0.6;
        cb?.onBehindCue?.();
        break;
      case 'dead_silence':
        this.duration = 6.5 + this.rng() * 2.5;
        break;
      case 'machinery_groan':
        this.duration = 4.5 + this.rng() * 1.8;
        cb?.onMachineryRumble?.();
        break;
      case 'freight_movement':
        this.duration = 3.4 + this.rng() * 1.4;
        cb?.onFreightShift?.();
        break;
      case 'door_pressure':
        this.duration = 2.6 + this.rng() * 1.0;
        cb?.onDoorPressure?.();
        break;
      case 'quarantine_curtain':
        this.duration = 4.0 + this.rng() * 1.4;
        cb?.onQuarantineCurtain?.();
        break;
      case 'chain_movement':
        this.duration = 4.8 + this.rng() * 1.6;
        cb?.onChainImpulse?.();
        break;
      case 'failed_intercom':
        this.duration = 3.4 + this.rng() * 1.0;
        cb?.onFailedIntercom?.();
        break;
      case 'undercarriage_movement':
        this.duration = 3.0 + this.rng() * 1.0;
        cb?.onUndercarriageScrape?.();
        break;
      case 'environmental_change':
        this.duration = 5.4 + this.rng() * 2.2;
        cb?.onEnvironmentalChange?.();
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
    silhouetteSlotCount = 4,
    ctx?: HorrorUpdateContext
  ): HorrorEventState {
    if (!active) {
      this.state.blackout = Math.max(0, this.state.blackout - dt * 2.0);
      this.state.eventFog = Math.max(0, this.state.eventFog - dt * 0.8);
      this.state.silenceDuck = Math.max(0, this.state.silenceDuck - dt * 1.5);
      this.state.flashlightFlicker = 0;
      this.state.rumbleShake = 0;
      this.state.chainImpulse = 0;
      this.state.curtainGust = 0;
      this.state.envFlickerShift = 0;
      this.state.silhouetteAlpha = 0;
      return this.state;
    }

    // Tick per-event cooldowns
    for (const [k, rem] of this.cooldowns.entries()) {
      const next = rem - dt;
      if (next <= 0) this.cooldowns.delete(k);
      else this.cooldowns.set(k, next);
    }

    const tension = ctx?.tension ? evaluateTension(ctx.tension) : null;
    if (tension) {
      this.state.tensionScore = tension.score;
    }

    if (this.activeKind === null) {
      this.state.blackout = Math.max(0, this.state.blackout - dt * 1.2);
      this.state.eventFog = Math.max(0, this.state.eventFog - dt * 0.45);
      this.state.silenceDuck = Math.max(0, this.state.silenceDuck - dt * 0.9);
      this.state.flashlightFlicker = Math.max(0, this.state.flashlightFlicker - dt * 3.0);
      this.state.rumbleShake = Math.max(0, this.state.rumbleShake - dt * 2.4);
      this.state.chainImpulse = Math.max(0, this.state.chainImpulse - dt * 0.9);
      this.state.curtainGust = Math.max(0, this.state.curtainGust - dt * 1.0);
      this.state.envFlickerShift = Math.max(0, this.state.envFlickerShift - dt * 0.6);
      this.state.silhouetteAlpha = Math.max(0, this.state.silhouetteAlpha - dt * 1.8);
      if (this.state.silhouetteAlpha <= 0.01) this.state.silhouetteSlot = -1;

      this.nextEventIn -= dt;
      if (this.nextEventIn <= 0) {
        const chosen = this.pickNextEvent(fogBlend, ctx);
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
      case 'window_silhouette':
      case 'window_apparition': {
        const fadeIn = Math.min(1, t / 0.18);
        const fadeOut = Math.min(1, (1 - t) / 0.18);
        this.state.silhouetteAlpha = Math.max(0, Math.min(fadeIn, fadeOut) * 0.88);
        break;
      }
      case 'distant_shadow': {
        const fadeIn = Math.min(1, t / 0.22);
        const fadeOut = Math.min(1, (1 - t) / 0.22);
        this.state.silhouetteAlpha = Math.max(0, Math.min(fadeIn, fadeOut) * 0.56);
        break;
      }
      case 'behind_step':
      case 'interrupted_footsteps': {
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
      case 'freight_movement': {
        this.state.rumbleShake = reducedMotion ? 0 : smoothInOut * 0.52;
        this.state.chainImpulse = reducedMotion ? 0 : smoothInOut * 0.45;
        break;
      }
      case 'door_pressure': {
        // Twin sharp pressure thuds against a sealed door
        const pulse = Math.max(0, Math.sin(t * Math.PI * 3));
        this.state.rumbleShake = reducedMotion ? 0 : pulse * 0.36;
        this.state.silenceDuck = smoothInOut * 0.22;
        break;
      }
      case 'quarantine_curtain': {
        this.state.curtainGust = reducedMotion ? 0 : smoothInOut * 0.95;
        break;
      }
      case 'chain_movement': {
        this.state.chainImpulse = reducedMotion ? 0 : smoothInOut * 1.0;
        break;
      }
      case 'failed_intercom': {
        this.state.silenceDuck = smoothInOut * 0.42;
        this.state.flashlightFlicker = reducedMotion ? 0 : smoothInOut * 0.18;
        break;
      }
      case 'undercarriage_movement': {
        this.state.silenceDuck = smoothInOut * 0.32;
        this.state.rumbleShake = reducedMotion ? 0 : smoothInOut * 0.18;
        break;
      }
      case 'environmental_change': {
        this.state.envFlickerShift = reducedMotion ? 0 : smoothInOut * 0.85;
        break;
      }
      case 'walking_knocks': {
        this.state.silenceDuck = smoothInOut * 0.52;
        if (t > 0.45 && t < 0.5 && !this.endCueEmitted) {
          this.endCueEmitted = true;
          cb?.onBehindCue?.();
        }
        break;
      }
      case 'hatch_rattle': {
        const rattle = Math.abs(Math.sin(t * Math.PI * 5));
        this.state.rumbleShake = reducedMotion ? 0 : rattle * 0.28;
        this.state.chainImpulse = reducedMotion ? 0 : rattle * 0.65;
        break;
      }
      case 'partition_breath': {
        this.state.silenceDuck = smoothInOut * 0.62;
        break;
      }
      case 'rail_release': {
        const slam = t > 0.58 && t < 0.72 ? 1.0 : 0.25;
        this.state.rumbleShake = reducedMotion ? 0 : smoothInOut * slam * 0.68;
        this.state.chainImpulse = reducedMotion ? 0 : smoothInOut * 0.55;
        break;
      }
      case 'return_signal': {
        this.state.silenceDuck = smoothInOut * 0.58;
        this.state.flashlightFlicker = reducedMotion ? 0 : smoothInOut * 0.22;
        if (t > 0.82 && !this.endCueEmitted) {
          this.endCueEmitted = true;
          cb?.onFailedIntercom?.();
        }
        break;
      }
    }

    if (t >= 1) {
      this.activeKind = null;
      this.state.activeEvent = null;
      this.state.blackout = 0;
      this.state.flashlightFlicker = 0;
      this.state.rumbleShake = 0;
      this.state.chainImpulse = 0;
      this.state.curtainGust = 0;
      this.state.envFlickerShift = 0;
      this.state.silhouetteAlpha = 0;
      this.state.silhouetteSlot = -1;
      // Intelligent breathing room driven by live TensionModel + round pacing
      const roundScale = Math.max(0.55, 1.0 - (round - 1) * 0.045);
      const tScale = tension ? tension.cooldownScale : 1.0;
      const baseGap = fogBlend > 0.4 ? 10.5 : 16.5;
      this.nextEventIn = Math.max(6.0, (baseGap + this.rng() * 10.5) * roundScale * tScale);
    }

    return this.state;
  }

  private pickNextEvent(fogBlend: number, ctx?: HorrorUpdateContext): HorrorEventKind {
    const zoneId = ctx?.tension?.zoneId;
    const score = ctx?.tension ? evaluateTension(ctx.tension).score : 0.4;
    const lastKey = this.lastKind ? toRegistryKey(this.lastKind) : null;

    // Filter full 12-event registry by zone eligibility, sealed door, cooldown, tension floor & anti-repeat
    let eligible = DREAD_EVENT_REGISTRY.filter((spec) => {
      if (spec.id === lastKey) return false;
      if (this.cooldowns.has(spec.id)) return false;
      if (zoneId && spec.zones.length > 0 && !spec.zones.includes(zoneId)) return false;
      if (spec.requiresSealedDoor && ctx?.hasSealedDoor === false) return false;
      if (score < spec.minTension * 0.75) return false;
      return true;
    }).map((s) => s.id);

    if (eligible.length === 0) {
      eligible = DREAD_EVENT_REGISTRY.filter((s) => s.id !== lastKey).map((s) => s.id);
    }

    // Favor atmospheric silhouettes & blackout slightly more during Round-5 dark fog
    if (fogBlend > 0.4 && this.rng() < 0.42) {
      const heavy = eligible.filter((id) => id === 'blackout' || id === 'window_apparition' || id === 'distant_shadow' || id === 'interrupted_footsteps');
      if (heavy.length > 0) return heavy[Math.floor(this.rng() * heavy.length)];
    }

    return eligible[Math.floor(this.rng() * eligible.length)] ?? 'fog_surge';
  }
}
