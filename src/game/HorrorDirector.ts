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

export interface HorrorLogEntry {
  t: number;
  kind: HorrorEventKind;
  zoneId: string;
  tension: number;
  cooldownSec: number;
  note: string;
}

export interface HorrorEventState {
  /** 0..1 facility-wide power blackout factor (drops fluorescents, triggers red emergency strobes) */
  blackout: number;
  /** 0..1 extra claustrophobic fog surge injected into `heightFogUniforms.uNzEventFog` */
  eventFog: number;
  /** 0..1 ambient bed ducking factor for uncomfortable `dead_silence` / post-PA silence moments */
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
  /** NZ-006: true when `window_apparition` vanished specifically because player looked away */
  gazeVanished: boolean;
  /** NZ-006: true when active silhouette is a `retreating_silhouette` fleeing flashlight beam */
  silhouettePeripheral: boolean;
  /** NZ-006: 0 (edge of shadow) .. 1 (retreated into darkness) */
  silhouetteRetreat: number;
  /** NZ-006: -1 left periphery, +1 right periphery */
  silhouetteSide: -1 | 0 | 1;
  /** NZ-006: 0..1 open progress for slowly opening non-progression utility doors */
  phantomDoorProgress: number;
  /** NZ-006: active non-progression door identifier (`ward_closet`, `admin_records`, `power_cage`) */
  phantomDoorId: string | null;
  /** NZ-006: 0..1 head-lift alertness for apparently dormant non-combat infected husk */
  dormantAlertLevel: number;
  /** NZ-006: remaining delayed imitation footsteps after player stops */
  mimicExtraSteps: number;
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
  // NZ-006 callbacks
  onApparitionVanish?: () => void;
  onMimicStep?: (isExtraAfterStop: boolean, stepIdx: number) => void;
  onFreightImpact?: (beat: number) => void;
  onEmergencyAnnouncement?: () => void;
  onObjectDisplace?: (zoneId: string) => void;
  onPhantomDoorCreak?: (doorId: string) => void;
  onDistantDistress?: () => void;
  onSilhouetteRetreat?: () => void;
  onDormantAlert?: () => void;
  onStalkerTrail?: () => void;
}

export interface HorrorUpdateContext {
  tension?: TensionSnapshot;
  hasSealedDoor?: boolean;
  /** True when the player's current room has been exited and re-entered at least once */
  hasRoomRevisit?: boolean;
  /** Valid unobserved previously-visited zone eligible for object displacement (null = skip!) */
  canDisplaceZoneId?: string | null;
  /** Valid nearby behind-player non-visible phantom door ID (null = skip encounter cleanly!) */
  eligiblePhantomDoorId?: string | null;
  /** True when player is actively looking directly at the apparition window (dot > 0.62) */
  lookingAtApparition?: boolean;
  /** True when player has looked away from a previously seen apparition (dot < 0.25) */
  lookedAwayFromApparition?: boolean;
  /** True when player sweeps flashlight directly onto the peripheral retreating silhouette */
  illuminatingSilhouette?: boolean;
  /** Distance from player to dormant husk (meters) */
  distToDormant?: number;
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
  'mimic_footsteps',
  'emergency_announcement',
  'object_displacement',
  'phantom_door',
  'distant_distress',
  'retreating_silhouette',
  'dormant_alert',
  'stalker_trail',
];

const PHANTOM_DOOR_IDS = ['ward_closet', 'admin_records', 'power_cage'] as const;
const MAX_EVENT_LOG = 60;

/**
 * Intensity-paced Survival-Horror Event Director (`NZ-006: THE WATCHING FACILITY`).
 * Powered by `TensionModel` and `DREAD_EVENT_REGISTRY` (26 canonical encounters).
 *
 * Principles:
 * - Zero cheap PNG jumpscares or artificial volume spikes.
 * - Deliberate periods of silence between encounters (never simultaneous overload).
 * - Uses LOS/gaze, illumination, room revisit history, power state, movement & cooldowns.
 * - Fully respects `reducedMotion` and preserves multiplayer authority (purely atmospheric).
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
    gazeVanished: false,
    silhouettePeripheral: false,
    silhouetteRetreat: 0,
    silhouetteSide: 0,
    phantomDoorProgress: 0,
    phantomDoorId: null,
    dormantAlertLevel: 0,
    mimicExtraSteps: 0,
    activeEvent: null,
  };

  public readonly eventLog: HorrorLogEntry[] = [];

  /** Returns only event trigger records (excluding paired `completed` lifecycle entries) for anti-repetition checks. */
  public getTriggeredLog(): HorrorLogEntry[] {
    return this.eventLog.filter((e) => e.note === 'triggered');
  }

  /** Returns true when two back-to-back triggered encounters share the same kind. */
  public hasConsecutiveDuplicateTriggers(): boolean {
    const tr = this.getTriggeredLog();
    for (let i = 1; i < tr.length; i++) {
      if (tr[i].kind === tr[i - 1].kind) return true;
    }
    return false;
  }
  /** Incremented ONLY by autonomous scheduler picks (never manual dev trigger calls!) */
  public autonomousScheduledCount = 0;

  private simTime = 0;
  private nextEventIn = 11.5;
  private activeKind: HorrorEventKind | null = null;
  private elapsed = 0;
  private duration = 0;
  private lastKind: HorrorEventKind | null = null;
  private powerFailEmitted = false;
  private endCueEmitted = false;
  private apparitionSeenOnce = false;
  private freightBeatMask = 0;
  private mimicStepAccum = 0;
  private mimicStepsPlayed = 0;
  private wasMoving = false;
  private extraStepsQueued = 0;
  private retreatTriggered = false;
  private dormantTriggered = false;
  private cooldowns = new Map<DreadEventKind, number>();
  private rng: () => number;

  constructor(rng: () => number = Math.random) {
    this.rng = rng;
  }

  public static listEvents(): readonly HorrorEventKind[] {
    return ALL_EVENTS;
  }

  public getCooldownSnapshot(): Record<string, number> {
    const out: Record<string, number> = {};
    for (const [k, v] of this.cooldowns.entries()) {
      out[k] = Math.round(v * 10) / 10;
    }
    return out;
  }

  private pushLog(kind: HorrorEventKind, zoneId: string, cooldownSec: number, note: string): void {
    this.eventLog.push({
      t: Math.round(this.simTime * 100) / 100,
      kind,
      zoneId,
      tension: Math.round(this.state.tensionScore * 100) / 100,
      cooldownSec,
      note,
    });
    if (this.eventLog.length > MAX_EVENT_LOG) this.eventLog.shift();
  }

  public reset(initialDelay = 11.5): void {
    this.simTime = 0;
    this.nextEventIn = initialDelay;
    this.activeKind = null;
    this.elapsed = 0;
    this.duration = 0;
    this.lastKind = null;
    this.powerFailEmitted = false;
    this.endCueEmitted = false;
    this.apparitionSeenOnce = false;
    this.freightBeatMask = 0;
    this.mimicStepAccum = 0;
    this.mimicStepsPlayed = 0;
    this.wasMoving = false;
    this.extraStepsQueued = 0;
    this.retreatTriggered = false;
    this.dormantTriggered = false;
    this.cooldowns.clear();
    this.eventLog.length = 0;
    this.autonomousScheduledCount = 0;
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
    this.state.gazeVanished = false;
    this.state.silhouettePeripheral = false;
    this.state.silhouetteRetreat = 0;
    this.state.silhouetteSide = 0;
    this.state.phantomDoorProgress = 0;
    this.state.phantomDoorId = null;
    this.state.dormantAlertLevel = 0;
    this.state.mimicExtraSteps = 0;
    this.state.activeEvent = null;
  }

  /** Triggers a specific horror event immediately (live scheduler, Round-5 escalation, or dev tests). */
  public trigger(
    kind: HorrorEventKind,
    cb?: HorrorDirectorCallbacks,
    silhouetteSlotCount = 4,
    forceSlot?: number,
    zoneId = 'bay',
    forceDoorId?: string | null
  ): void {
    this.activeKind = kind;
    this.lastKind = kind;
    this.elapsed = 0;
    this.powerFailEmitted = false;
    this.endCueEmitted = false;
    this.apparitionSeenOnce = false;
    this.freightBeatMask = 0;
    this.mimicStepAccum = 0;
    this.mimicStepsPlayed = 0;
    this.extraStepsQueued = 0;
    this.retreatTriggered = false;
    this.dormantTriggered = false;
    this.state.gazeVanished = false;
    this.state.silhouettePeripheral = false;
    this.state.silhouetteRetreat = 0;
    this.state.silhouetteSide = 0;
    this.state.phantomDoorProgress = 0;
    this.state.dormantAlertLevel = 0;
    this.state.mimicExtraSteps = 0;
    this.state.activeEvent = kind;

    const regKey = toRegistryKey(kind);
    const spec = DREAD_EVENT_MAP[regKey];
    const cd = spec ? spec.cooldownSec : 30;
    if (spec) {
      this.cooldowns.set(regKey, spec.cooldownSec);
    }
    this.pushLog(kind, zoneId, cd, 'triggered');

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
        this.duration = 5.2 + this.rng() * 2.2;
        this.state.silhouetteSlot =
          forceSlot !== undefined
            ? Math.max(0, Math.min(Math.max(0, silhouetteSlotCount - 1), forceSlot))
            : Math.floor(this.rng() * Math.max(1, silhouetteSlotCount));
        break;
      case 'distant_shadow':
        this.duration = 4.4 + this.rng() * 1.4;
        this.state.silhouetteSlot =
          forceSlot !== undefined
            ? Math.max(0, Math.min(Math.max(0, silhouetteSlotCount - 1), forceSlot))
            : Math.max(0, silhouetteSlotCount - 1);
        break;
      case 'retreating_silhouette':
        this.duration = 5.4 + this.rng() * 1.8;
        this.state.silhouettePeripheral = true;
        this.state.silhouetteSide = this.rng() < 0.5 ? -1 : 1;
        this.state.silhouetteRetreat = 0;
        this.state.silhouetteSlot = forceSlot ?? 0;
        break;
      case 'behind_step':
      case 'interrupted_footsteps':
        this.duration = 2.6 + this.rng() * 0.6;
        cb?.onBehindCue?.();
        break;
      case 'mimic_footsteps':
        this.duration = 5.2 + this.rng() * 1.4;
        this.extraStepsQueued = 2 + (this.rng() < 0.5 ? 1 : 0);
        this.state.mimicExtraSteps = this.extraStepsQueued;
        break;
      case 'dead_silence':
        this.duration = 6.5 + this.rng() * 2.5;
        break;
      case 'machinery_groan':
        this.duration = 4.5 + this.rng() * 1.8;
        cb?.onMachineryRumble?.();
        break;
      case 'freight_movement':
        this.duration = 3.8 + this.rng() * 1.2;
        this.freightBeatMask = 1;
        cb?.onFreightShift?.();
        cb?.onFreightImpact?.(0);
        break;
      case 'emergency_announcement':
        this.duration = 5.6 + this.rng() * 1.0;
        cb?.onEmergencyAnnouncement?.();
        break;
      case 'door_pressure':
        this.duration = 2.6 + this.rng() * 1.0;
        cb?.onDoorPressure?.();
        break;
      case 'phantom_door':
        this.duration = 5.0 + this.rng() * 1.4;
        this.state.phantomDoorId =
          forceDoorId !== undefined && forceDoorId !== null
            ? forceDoorId
            : forceSlot !== undefined
              ? PHANTOM_DOOR_IDS[Math.abs(forceSlot) % PHANTOM_DOOR_IDS.length]
              : PHANTOM_DOOR_IDS[Math.floor(this.rng() * PHANTOM_DOOR_IDS.length)];
        cb?.onPhantomDoorCreak?.(this.state.phantomDoorId);
        break;
      case 'object_displacement':
        this.duration = 1.8;
        cb?.onObjectDisplace?.(zoneId);
        break;
      case 'distant_distress':
        this.duration = 4.4 + this.rng() * 1.2;
        cb?.onDistantDistress?.();
        break;
      case 'dormant_alert':
        this.duration = 5.2 + this.rng() * 1.4;
        cb?.onDormantAlert?.();
        break;
      case 'stalker_trail':
        this.duration = 2.2;
        cb?.onStalkerTrail?.();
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
      case 'walking_knocks':
      case 'hatch_rattle':
      case 'partition_breath':
      case 'rail_release':
      case 'return_signal':
        this.duration = spec ? spec.minDurationSec + this.rng() * (spec.maxDurationSec - spec.minDurationSec) : 3.6;
        if (kind === 'walking_knocks') cb?.onBehindCue?.();
        if (kind === 'rail_release') cb?.onFreightShift?.();
        if (kind === 'return_signal') cb?.onFailedIntercom?.();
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
      this.state.silhouettePeripheral = false;
      this.state.silhouetteRetreat = 0;
      this.state.dormantAlertLevel = 0;
      return this.state;
    }

    this.simTime += dt;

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
      this.state.dormantAlertLevel = Math.max(0, this.state.dormantAlertLevel - dt * 0.55);
      if (this.state.silhouetteAlpha <= 0.01) {
        this.state.silhouetteSlot = -1;
        this.state.silhouettePeripheral = false;
        this.state.silhouetteSide = 0;
      }

      this.nextEventIn -= dt;
      if (this.nextEventIn <= 0) {
        const chosen = this.pickNextEvent(fogBlend, ctx);
        if (chosen === null) {
          // No eligible encounter (e.g. all on cooldown or context unsuitable) -> stay silently poised!
          this.nextEventIn = 4.0;
        } else {
          this.autonomousScheduledCount++;
          const targetZone = chosen === 'object_displacement' && ctx?.canDisplaceZoneId
            ? ctx.canDisplaceZoneId
            : (ctx?.tension?.zoneId ?? 'bay');
          const doorId = chosen === 'phantom_door' ? (ctx?.eligiblePhantomDoorId ?? null) : undefined;
          this.trigger(chosen, cb, silhouetteSlotCount, undefined, targetZone, doorId);
        }
      }
      return this.state;
    }

    this.elapsed += dt;
    let t = Math.min(1, this.elapsed / Math.max(0.01, this.duration));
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
        // #1: Disappear INSTANTLY when player looks away AFTER seeing it!
        if (ctx?.lookingAtApparition) {
          this.apparitionSeenOnce = true;
        }
        if (this.apparitionSeenOnce && ctx?.lookedAwayFromApparition && !this.state.gazeVanished) {
          this.state.gazeVanished = true;
          this.state.silhouetteAlpha = 0;
          this.pushLog(this.activeKind, ctx?.tension?.zoneId ?? 'bay', 0, 'vanished_on_look_away');
          cb?.onApparitionVanish?.();
          t = 1;
          break;
        }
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
      case 'retreating_silhouette': {
        // #8: Peripheral silhouette that retreats backward into darkness when hit by flashlight!
        if (ctx?.illuminatingSilhouette && !this.retreatTriggered) {
          this.retreatTriggered = true;
          this.pushLog('retreating_silhouette', ctx?.tension?.zoneId ?? 'bay', 0, 'retreated_from_light');
          cb?.onSilhouetteRetreat?.();
        }
        if (this.retreatTriggered) {
          this.state.silhouetteRetreat = Math.min(1, this.state.silhouetteRetreat + dt * 1.45);
          this.state.silhouetteAlpha = Math.max(0, 0.72 * (1 - this.state.silhouetteRetreat));
          if (this.state.silhouetteRetreat >= 1) t = 1;
        } else {
          const fadeIn = Math.min(1, t / 0.22);
          const fadeOut = Math.min(1, (1 - t) / 0.24);
          this.state.silhouetteAlpha = Math.max(0, Math.min(fadeIn, fadeOut) * 0.72);
        }
        break;
      }
      case 'behind_step':
      case 'interrupted_footsteps': {
        this.state.silenceDuck = smoothInOut * 0.35;
        break;
      }
      case 'mimic_footsteps': {
        // #2: Echoes player footsteps while moving, then continues 2-3 eerie steps AFTER stopping!
        const moving = (ctx?.tension?.playerSpeed ?? 0) > 0.4;
        this.state.silenceDuck = Math.max(this.state.silenceDuck, smoothInOut * 0.42);
        if (moving) {
          this.wasMoving = true;
          this.mimicStepAccum += dt;
          if (this.mimicStepAccum >= 0.48) {
            this.mimicStepAccum = 0;
            this.mimicStepsPlayed++;
            cb?.onMimicStep?.(false, this.mimicStepsPlayed);
          }
        } else if (this.wasMoving || this.elapsed > 0.9) {
          // Continue 2-3 uncanny extra steps behind player after they halt!
          this.mimicStepAccum += dt;
          if (this.extraStepsQueued > 0 && this.mimicStepAccum >= 0.62) {
            this.mimicStepAccum = 0;
            this.extraStepsQueued--;
            this.mimicStepsPlayed++;
            this.state.mimicExtraSteps = this.extraStepsQueued;
            cb?.onMimicStep?.(true, this.mimicStepsPlayed);
            if (this.extraStepsQueued === 0) {
              this.pushLog('mimic_footsteps', ctx?.tension?.zoneId ?? 'bay', 0, 'extra_steps_complete');
            }
          }
        }
        break;
      }
      case 'dead_silence': {
        const env = t < 0.15 ? t / 0.15 : t > 0.88 ? (1 - t) / 0.12 : 1;
        this.state.silenceDuck = env * 0.82;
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
        // #3: Multi-beat interior pounding impacts inside sealed railway carriage!
        if (t >= 0.30 && !(this.freightBeatMask & 2)) {
          this.freightBeatMask |= 2;
          cb?.onFreightImpact?.(1);
        }
        if (t >= 0.62 && !(this.freightBeatMask & 4)) {
          this.freightBeatMask |= 4;
          cb?.onFreightImpact?.(2);
        }
        const thudPulse = t > 0.28 && t < 0.36 ? 0.95 : t > 0.60 && t < 0.70 ? 1.0 : 0.32;
        this.state.rumbleShake = reducedMotion ? 0 : smoothInOut * thudPulse * 0.56;
        this.state.chainImpulse = reducedMotion ? 0 : smoothInOut * 0.55;
        break;
      }
      case 'emergency_announcement': {
        // #4: Distorted PA cuts sharply at t=0.52 into unexplained dead silence (0.52..1.0)!
        if (t >= 0.52) {
          this.state.silenceDuck = 0.88;
          this.state.flashlightFlicker = 0;
        } else {
          this.state.silenceDuck = 0.28;
          this.state.flashlightFlicker = reducedMotion ? 0 : Math.max(0, 0.16 * Math.sin(this.elapsed * 19));
        }
        break;
      }
      case 'door_pressure': {
        const pulse = Math.max(0, Math.sin(t * Math.PI * 3));
        this.state.rumbleShake = reducedMotion ? 0 : pulse * 0.36;
        this.state.silenceDuck = smoothInOut * 0.22;
        break;
      }
      case 'phantom_door': {
        // #6: Non-progression utility door slowly creaks ajar behind the player!
        const eased = Math.min(1, t / 0.55);
        this.state.phantomDoorProgress = eased * eased * (3 - 2 * eased);
        this.state.silenceDuck = smoothInOut * 0.45;
        break;
      }
      case 'object_displacement': {
        this.state.silenceDuck = smoothInOut * 0.18;
        break;
      }
      case 'distant_distress': {
        this.state.silenceDuck = smoothInOut * 0.58;
        break;
      }
      case 'dormant_alert': {
        // #9: Slumped husk lifts head smoothly toward player as they approach!
        const near = ctx?.distToDormant === undefined || ctx.distToDormant < 9.5;
        if (near && !this.dormantTriggered) {
          this.dormantTriggered = true;
          this.pushLog('dormant_alert', ctx?.tension?.zoneId ?? 'bay', 0, 'head_lift_alert');
        }
        const target = this.dormantTriggered ? Math.sin(t * Math.PI) : 0.08 * t;
        this.state.dormantAlertLevel = Math.max(0, Math.min(1, target));
        this.state.silenceDuck = smoothInOut * 0.48;
        break;
      }
      case 'stalker_trail': {
        this.state.silenceDuck = smoothInOut * 0.26;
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
      const doneKind = this.activeKind;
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
      this.state.silhouettePeripheral = false;
      this.state.silhouetteRetreat = 0;
      this.state.silhouetteSide = 0;
      this.state.mimicExtraSteps = 0;
      this.pushLog(doneKind, ctx?.tension?.zoneId ?? 'bay', 0, 'completed');
      // Deliberate silence breathing room driven by TensionModel + round pacing
      const roundScale = Math.max(0.55, 1.0 - (round - 1) * 0.045);
      const tGap = tension ? tension.recommendedSilenceGapSec : 12.0;
      const baseGap = fogBlend > 0.4 ? tGap * 0.72 : tGap;
      this.nextEventIn = Math.max(5.5, (baseGap + this.rng() * 7.5) * roundScale);
    }

    return this.state;
  }

  private pickNextEvent(fogBlend: number, ctx?: HorrorUpdateContext): HorrorEventKind | null {
    const zoneId = ctx?.tension?.zoneId;
    const score = ctx?.tension ? evaluateTension(ctx.tension).score : 0.4;
    const speed = ctx?.tension?.playerSpeed ?? 0;
    const lastKey = this.lastKind ? toRegistryKey(this.lastKind) : null;

    let eligible = DREAD_EVENT_REGISTRY.filter((spec) => {
      if (spec.id === lastKey) return false;
      if (this.cooldowns.has(spec.id)) return false;
      if (zoneId && spec.zones.length > 0 && !spec.zones.includes(zoneId)) return false;
      if (spec.requiresSealedDoor && ctx?.hasSealedDoor === false) return false;
      if (spec.requiresRoomRevisit && !ctx?.hasRoomRevisit) return false;
      // NZ-006B strict guards: NEVER displace observed objects; SKIP phantom_door if no valid hidden door behind player!
      if (spec.id === 'object_displacement' && !ctx?.canDisplaceZoneId) return false;
      if (spec.id === 'phantom_door' && !ctx?.eligiblePhantomDoorId) return false;
      if (spec.requiresMovement && speed < 0.4) return false;
      if (spec.requiresPowerOff && ctx?.tension?.powerOn) return false;
      if (score < spec.minTension * 0.75) return false;
      return true;
    }).map((s) => s.id);

    if (eligible.length === 0) {
      // Strictly return null (deliberate silence) instead of breaking cooldowns/LOS/eligibility!
      return null;
    }

    if (fogBlend > 0.4 && this.rng() < 0.42) {
      const heavy = eligible.filter(
        (id) =>
          id === 'blackout' ||
          id === 'window_apparition' ||
          id === 'retreating_silhouette' ||
          id === 'mimic_footsteps' ||
          id === 'distant_shadow' ||
          id === 'interrupted_footsteps'
      );
      if (heavy.length > 0) return heavy[Math.floor(this.rng() * heavy.length)];
    }

    return eligible[Math.floor(this.rng() * eligible.length)] ?? null;
  }
}
