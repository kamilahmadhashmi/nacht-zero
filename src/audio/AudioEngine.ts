import type ResonanceAudio from 'resonance-audio';
import type { ResonanceSource } from 'resonance-audio';
import type { WeaponId, ZombieArchetype } from '../game/types';
import { ProceduralDrone } from './ProceduralDrone';
import { WEAPON_AUDIO_PROFILES, type WeaponAudioProfile } from './WeaponAudioProfiles';
import {
  computeDirectionalCaption,
  computeSilenceFactor,
  CREATURE_VOCAL_PROFILES,
  resolveZoneAcousticProfile,
  shouldVirtualizeVoice,
} from './DeadAirAcoustics';

export type SurfaceType = 'concrete' | 'dirt' | 'metal' | 'wood';

const SAMPLE_POOLS = {
  footsteps: {
    concrete: {
      walk: ['./audio/foley/step_concrete_w1.ogg', './audio/foley/step_concrete_w2.ogg', './audio/foley/step_concrete_w3.ogg'],
      run: ['./audio/foley/step_concrete_r1.ogg', './audio/foley/step_concrete_r2.ogg', './audio/foley/step_concrete_r3.ogg'],
      land: ['./audio/foley/land_concrete.ogg'],
    },
    dirt: {
      walk: ['./audio/foley/step_dirt_w1.ogg', './audio/foley/step_dirt_w2.ogg', './audio/foley/step_dirt_w3.ogg'],
      run: ['./audio/foley/step_dirt_r1.ogg', './audio/foley/step_dirt_r2.ogg'],
      land: ['./audio/foley/land_dirt.ogg'],
    },
    metal: {
      walk: ['./audio/foley/step_metal_w1.ogg', './audio/foley/step_metal_w2.ogg'],
      run: ['./audio/foley/step_metal_w1.ogg', './audio/foley/step_metal_w2.ogg'],
      land: ['./audio/foley/land_concrete.ogg'],
    },
    wood: {
      walk: ['./audio/foley/step_wood_w1.ogg', './audio/foley/step_wood_w2.ogg'],
      run: ['./audio/foley/step_wood_w1.ogg', './audio/foley/step_wood_w2.ogg'],
      land: ['./audio/foley/land_concrete.ogg'],
    },
  },
  shells: {
    concrete: ['./audio/impacts/shell_concrete_1.ogg', './audio/impacts/shell_concrete_2.ogg'],
    dirt: ['./audio/impacts/shell_dirt_1.ogg'],
    metal: ['./audio/impacts/shell_metal_1.ogg'],
    wood: ['./audio/impacts/shell_concrete_1.ogg'],
  },
  gear: ['./audio/foley/gear_1.ogg', './audio/foley/gear_2.ogg', './audio/foley/cloth_1.ogg'],
  playerHurt: ['./audio/foley/player_hurt_1.ogg', './audio/foley/player_hurt_2.ogg'],
  headshot: ['./audio/impacts/headshot_1.ogg', './audio/impacts/headshot_2.ogg'],
  flesh: ['./audio/impacts/flesh_1.ogg', './audio/impacts/flesh_2.ogg'],
  bulletMetal: ['./audio/impacts/bullet_metal_1.ogg', './audio/impacts/bullet_metal_2.ogg'],
  zombie: {
    walker: {
      groan: ['./audio/zombies/walker_groan_1.ogg', './audio/zombies/walker_groan_2.ogg', './audio/zombies/walker_groan_3.ogg'],
      hurt: ['./audio/zombies/walker_groan_3.ogg'],
      death: ['./audio/zombies/bloated_death.ogg', './audio/impacts/bone_break_1.ogg'],
    },
    runner: {
      groan: ['./audio/zombies/runner_1.ogg'],
      hurt: ['./audio/zombies/runner_hurt.ogg'],
      death: ['./audio/zombies/runner_death.ogg'],
    },
    brute: {
      groan: ['./audio/zombies/brute_1.ogg'],
      hurt: ['./audio/zombies/brute_hurt.ogg'],
      death: ['./audio/zombies/brute_death.ogg'],
    },
    bloated: {
      groan: ['./audio/zombies/bloated_1.ogg'],
      hurt: ['./audio/zombies/bloated_hurt.ogg'],
      death: ['./audio/zombies/bloated_death.ogg'],
    },
    crawler: {
      groan: ['./audio/zombies/bloated_1.ogg', './audio/zombies/walker_groan_2.ogg'],
      hurt: ['./audio/zombies/runner_hurt.ogg'],
      death: ['./audio/zombies/bloated_death.ogg'],
    },
    hound: {
      groan: ['./audio/zombies/hound_bark_1.ogg', './audio/zombies/hound_bark_2.ogg'],
      hurt: ['./audio/zombies/hound_bark_2.ogg'],
      death: ['./audio/zombies/hound_death_1.ogg', './audio/zombies/hound_death_2.ogg'],
    },
  },
  ambEvents: [
    './audio/ambience/wood_creak.ogg',
    './audio/ambience/metal_creak.ogg',
    './audio/ambience/chains_creak.ogg',
    './audio/ambience/creepy_impact.ogg',
    './audio/ambience/water_drops.ogg',
  ],
} as const;

const ALL_PRELOAD_URLS: string[] = Array.from(
  new Set([
    // Weapons
    ...Object.values(WEAPON_AUDIO_PROFILES).flatMap((p) =>
      [...p.fireSamples, p.layerSample, p.reloadSample, p.mechSample, p.dryClickSample].filter((u): u is string => Boolean(u))
    ),
    './audio/weapons/grenade_throw.ogg',
    './audio/weapons/knife_swing_1.ogg',
    './audio/weapons/knife_draw.ogg',
    // Foley
    ...SAMPLE_POOLS.footsteps.concrete.walk,
    ...SAMPLE_POOLS.footsteps.concrete.run,
    ...SAMPLE_POOLS.footsteps.concrete.land,
    ...SAMPLE_POOLS.footsteps.dirt.walk,
    ...SAMPLE_POOLS.footsteps.dirt.run,
    ...SAMPLE_POOLS.footsteps.dirt.land,
    ...SAMPLE_POOLS.footsteps.metal.walk,
    ...SAMPLE_POOLS.footsteps.wood.walk,
    ...SAMPLE_POOLS.gear,
    ...SAMPLE_POOLS.playerHurt,
    './audio/foley/slide_whoosh.ogg',
    './audio/foley/player_effort.ogg',
    './audio/foley/player_death.ogg',
    './audio/foley/power_lever.ogg',
    './audio/foley/elec_box.ogg',
    './audio/foley/blast_door_open.ogg',
    './audio/foley/box_open.ogg',
    // Impacts
    ...SAMPLE_POOLS.shells.concrete,
    ...SAMPLE_POOLS.shells.dirt,
    ...SAMPLE_POOLS.shells.metal,
    ...SAMPLE_POOLS.headshot,
    ...SAMPLE_POOLS.flesh,
    ...SAMPLE_POOLS.bulletMetal,
    './audio/impacts/explosion.ogg',
    './audio/impacts/flashbang_boom.ogg',
    './audio/impacts/bone_break_1.ogg',
    './audio/impacts/grenade_bounce.ogg',
    './audio/impacts/pap_forge.ogg',
    './audio/impacts/wood_break.ogg',
    // Zombies
    ...Object.values(SAMPLE_POOLS.zombie).flatMap((z) => [...z.groan, ...z.hurt, ...z.death]),
    './audio/zombies/distant_groan.ogg',
    // Ambience & stingers
    './audio/ambience/bunker_hum.ogg',
    './audio/ambience/night_exterior.ogg',
    './audio/ambience/round_drone.ogg',
    './audio/ambience/gameover_sting.ogg',
    './audio/ambience/gameover_chord.ogg',
    ...SAMPLE_POOLS.ambEvents,
    // UI
    './audio/ui/ui_confirm.ogg',
    './audio/ui/ui_back.ogg',
    './audio/ui/ui_error.ogg',
  ])
);

const MAX_ACTIVE_VOICES = 34;
const MAX_ZOMBIE_VOICES = 5;

/**
 * Centralized Survival-Horror Spatial Audio Engine.
 * - Independent buses: master, sfx, ambience, ui, music + mute toggle + pause ducking
 * - Dual convolution reverbs (concrete bunker vs open night trench) cross-faded live
 * - Real 3D HRTF PannerNode positioning + per-source door/wall occlusion filtering
 * - Per-weapon unique audio profiles (zero shared primary gunshot recordings!)
 * - Voice concurrency governor, cooldown gates, non-repeating take selector, clean disposal
 * - Progressive async decoding with graceful synthesis fallback
 */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private creatureGain: GainNode | null = null;
  private ambienceGain: GainNode | null = null;
  private uiGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private pauseFilter: BiquadFilterNode | null = null;

  private bunkerReverb: ConvolverNode | null = null;
  private outdoorReverb: ConvolverNode | null = null;
  private bunkerWetGain: GainNode | null = null;
  private outdoorWetGain: GainNode | null = null;

  private indoorAmbGain: GainNode | null = null;
  private outdoorAmbGain: GainNode | null = null;
  private sewerDripGain: GainNode | null = null;
  private sewerDripPanner: PannerNode | null = null;
  private cryoHumGain: GainNode | null = null;
  private cryoHumPanner: PannerNode | null = null;
  private lastSewerDripLevel = 0;
  private lastCryoHumLevel = 0;
  private darkFogDroneGain: GainNode | null = null;
  private darkFogWindGain: GainNode | null = null;
  private darkFogActive = false;
  private proceduralDrone: ProceduralDrone | null = null;
  private droneDreadLevel = 0;
  // Lazy-loaded Google Resonance Audio (Apache-2.0) binaural room + pooled sources
  private resonanceScene: ResonanceAudio | null = null;
  private resonanceGain: GainNode | null = null;
  private resonancePool: ResonanceSource[] = [];
  private resonanceCursor = 0;
  private resonanceLoading = false;
  private noiseBuffer: AudioBuffer | null = null;
  private buffers = new Map<string, AudioBuffer>();
  private loadingStarted = false;
  private ambientStarted = false;
  private ambientNodes: AudioNode[] = [];
  private disposed = false;

  // Volumes
  private masterVol = 0.78;
  private sfxVol = 0.85;
  private creatureVol = 0.85;
  private ambienceVol = 0.52;
  private uiVol = 0.65;
  private musicVol = 0.45;
  private audioReducedIntensity = false;
  private directionalCaptions = false;
  private onCaption: ((text: string, dir: string, cue: string) => void) | null = null;
  private muted = false;
  private isPaused = false;
  private tabHidden = false;
  private silenceDuck = 0;
  private inActiveCombat = false;
  private lastTension = 0.2;
  private powerOn = false;
  private isIndoor = true;
  private envInitialized = false;
  private lastListenerX = Number.NaN;
  private lastListenerY = Number.NaN;
  private lastListenerZ = Number.NaN;
  private lastListenerYaw = Number.NaN;
  private lastListenerPitch = Number.NaN;
  private lastListenerAt = 0;

  // NZ-009: 8-zone continuous acoustic beds (pure Web Audio oscillators/noise — zero extra downloads!)
  private zoneRumbleOsc: OscillatorNode | null = null;
  private zoneRumbleGain: GainNode | null = null;
  private zoneVentBp: BiquadFilterNode | null = null;
  private zoneVentPanner: PannerNode | null = null;
  private zoneVentGain: GainNode | null = null;
  private zoneMachOsc: OscillatorNode | null = null;
  private zoneMachGain: GainNode | null = null;
  private zoneMetalOsc: OscillatorNode | null = null;
  private zoneMetalGain: GainNode | null = null;
  private activeZoneId = 'bay';
  private deadAirLog: { t: number; cue: string; zone: string; dir: string; silenceDuck: number; voices: number }[] = [];

  // Concurrency, cooldowns & non-repeating take tracking
  private activeVoices = 0;
  private peakActiveVoices = 0;
  private virtualizedVoices = 0;
  private activeZombieVoices = 0;
  private cooldowns = new Map<string, number>();
  private lastTakeIdx = new Map<string, number>();
  private envEventTimer: number | null = null;
  private lastBreathAt = 0;
  private listenerPos = { x: 0, y: 1.68, z: 0 };

  public unlock(): void {
    if (this.disposed) return;
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();

      // Stage 1: musical bus compressor preserving punchy dynamic range & spatial clarity
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -12;
      comp.knee.value = 12;
      comp.ratio.value = 5;
      comp.attack.value = 0.004;
      comp.release.value = 0.14;

      // Stage 2: fast brick-wall safety limiter + -1.2 dB true-peak ceiling (strictly prevents >0 dBFS clipping!)
      const limiter = this.ctx.createDynamicsCompressor();
      limiter.threshold.value = -2.2;
      limiter.knee.value = 0;
      limiter.ratio.value = 20;
      limiter.attack.value = 0.001;
      limiter.release.value = 0.06;

      const ceilingTrim = this.ctx.createGain();
      ceilingTrim.gain.value = 0.87; // -1.2 dB headroom against Opus/inter-sample overshoot

      this.pauseFilter = this.ctx.createBiquadFilter();
      this.pauseFilter.type = 'lowpass';
      this.pauseFilter.frequency.value = 20000;
      this.pauseFilter.Q.value = 0.5;

      this.masterGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.creatureGain = this.ctx.createGain();
      this.ambienceGain = this.ctx.createGain();
      this.uiGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();

      // Dual convolution reverbs: tight concrete bunker vs wide moonlit courtyard trench
      this.bunkerReverb = this.ctx.createConvolver();
      this.bunkerReverb.buffer = this.createImpulse(1.45, 3.0, true);
      this.bunkerWetGain = this.ctx.createGain();
      this.bunkerWetGain.gain.value = 0.24;

      this.outdoorReverb = this.ctx.createConvolver();
      this.outdoorReverb.buffer = this.createImpulse(2.15, 2.2, false);
      this.outdoorWetGain = this.ctx.createGain();
      this.outdoorWetGain.gain.value = 0.06;

      this.sfxGain.connect(this.pauseFilter);
      this.sfxGain.connect(this.bunkerReverb).connect(this.bunkerWetGain).connect(this.pauseFilter);
      this.sfxGain.connect(this.outdoorReverb).connect(this.outdoorWetGain).connect(this.pauseFilter);
      this.creatureGain.connect(this.pauseFilter);
      this.creatureGain.connect(this.bunkerReverb).connect(this.bunkerWetGain);
      this.ambienceGain.connect(this.pauseFilter);
      this.musicGain.connect(this.pauseFilter);
      this.pauseFilter.connect(this.masterGain);
      // UI stays crisp even when game is paused!
      this.uiGain.connect(this.masterGain);
      this.masterGain.connect(comp).connect(limiter).connect(ceilingTrim).connect(this.ctx.destination);

      this.noiseBuffer = this.createNoiseBuffer(2.0);
      this.initZoneAcousticBeds();
      this.proceduralDrone = new ProceduralDrone(this.ctx, this.ambienceGain, this.noiseBuffer);
      this.proceduralDrone.setIntensity(this.darkFogActive ? 0.95 : this.droneDreadLevel, this.darkFogActive);
      this.applyVolumes();
      this.initResonanceAudio();
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (!this.loadingStarted) {
      this.loadingStarted = true;
      this.preloadAll();
    }
    if (!this.ambientStarted && this.ctx) {
      this.startAmbientBed();
    }
  }

  public setVolumes(master: number, sfx: number, music: number, ambience?: number, ui?: number, muted?: boolean): void {
    this.masterVol = Math.max(0, Math.min(1, master));
    this.sfxVol = Math.max(0, Math.min(1, sfx));
    this.musicVol = Math.max(0, Math.min(1, music));
    if (ambience !== undefined) this.ambienceVol = Math.max(0, Math.min(1, ambience));
    if (ui !== undefined) this.uiVol = Math.max(0, Math.min(1, ui));
    if (muted !== undefined) this.muted = muted;
    this.applyVolumes();
  }

  public setTabHidden(hidden: boolean): void {
    this.tabHidden = hidden;
    if (!this.ctx || this.disposed) return;
    if (hidden) {
      if (this.ctx.state === 'running') {
        this.ctx.suspend().catch(() => {});
      }
    } else if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  public setPaused(paused: boolean): void {
    this.isPaused = paused;
    if (!this.ctx || !this.pauseFilter) return;
    const now = this.ctx.currentTime;
    this.pauseFilter.frequency.setTargetAtTime(paused ? 620 : 20000, now, 0.08);
    this.applyVolumes();
  }

  private applyVolumes(): void {
    if (!this.ctx || !this.masterGain || !this.sfxGain || !this.ambienceGain || !this.uiGain || !this.musicGain) return;
    const now = this.ctx.currentTime;
    const duck = this.isPaused ? 0.32 : 1.0;
    const m = this.muted ? 0 : this.masterVol;
    this.masterGain.gain.setTargetAtTime(m, now, 0.03);
    this.sfxGain.gain.setTargetAtTime(this.sfxVol * duck, now, 0.03);
    if (this.creatureGain) {
      this.creatureGain.gain.setTargetAtTime(this.creatureVol * duck, now, 0.03);
    }
    if (this.resonanceGain) {
      // Keep Resonance FOA creature bus synced live to master + creature slider & pause duck!
      this.resonanceGain.gain.setTargetAtTime(this.creatureVol * duck, now, 0.03);
    }
    const effDuck = computeSilenceFactor(this.lastTension, this.inActiveCombat, this.silenceDuck, this.audioReducedIntensity);
    const silMult = Math.max(0.06, 1.0 - effDuck * 0.94);
    this.ambienceGain.gain.setTargetAtTime(this.ambienceVol * (this.isPaused ? 0.45 : silMult), now, 0.14);
    this.musicGain.gain.setTargetAtTime(this.musicVol * (this.isPaused ? 0.45 : silMult), now, 0.14);
    this.uiGain.gain.setTargetAtTime(this.uiVol, now, 0.02);
  }

  public setAudioPreferences(prefs: {
    creatureVolume?: number;
    reducedIntensity?: boolean;
    directionalCaptions?: boolean;
  }): void {
    if (prefs.creatureVolume !== undefined) this.creatureVol = Math.max(0, Math.min(1, prefs.creatureVolume));
    if (prefs.reducedIntensity !== undefined) this.audioReducedIntensity = prefs.reducedIntensity;
    if (prefs.directionalCaptions !== undefined) this.directionalCaptions = prefs.directionalCaptions;
    this.applyVolumes();
  }

  public setCaptionHandler(cb: ((text: string, dir: string, cue: string) => void) | null): void {
    this.onCaption = cb;
  }

  public setCombatState(inCombat: boolean, tension = 0.2): void {
    this.inActiveCombat = inCombat;
    this.lastTension = tension;
    this.applyVolumes();
  }

  private emitDeadAirCue(cue: string, label: string, pos?: { x: number; y: number; z: number }): void {
    const yaw = Number.isFinite(this.lastListenerYaw) ? this.lastListenerYaw : 0;
    const cap = pos
      ? computeDirectionalCaption(this.listenerPos.x, this.listenerPos.z, yaw, pos.x, pos.z, label)
      : { dir: '• AMBIENT', label, text: `[• AMBIENT] ${label}`, relAngleDeg: 0 };
    if (this.deadAirLog.length >= 80) this.deadAirLog.shift();
    this.deadAirLog.push({
      t: Math.round(performance.now()),
      cue,
      zone: this.activeZoneId,
      dir: cap.dir,
      silenceDuck: Math.round(this.silenceDuck * 100) / 100,
      voices: this.activeVoices,
    });
    if (this.directionalCaptions && this.onCaption) {
      this.onCaption(cap.text, cap.dir, cue);
    }
  }

  private initZoneAcousticBeds(): void {
    if (!this.ctx || !this.ambienceGain) return;
    const ctx = this.ctx;
    // 1) Underground structural vibration
    const rOsc = ctx.createOscillator();
    rOsc.type = 'sine';
    rOsc.frequency.value = 36;
    const rGain = ctx.createGain();
    rGain.gain.value = 0;
    rOsc.connect(rGain).connect(this.ambienceGain);
    rOsc.start();
    this.zoneRumbleOsc = rOsc;
    this.zoneRumbleGain = rGain;
    this.ambientNodes.push(rOsc);

    // 2) Directional 3D ventilation duct airflow
    if (this.noiseBuffer) {
      const vSrc = ctx.createBufferSource();
      vSrc.buffer = this.noiseBuffer;
      vSrc.loop = true;
      const vBp = ctx.createBiquadFilter();
      vBp.type = 'bandpass';
      vBp.frequency.value = 540;
      vBp.Q.value = 2.6;
      const vGain = ctx.createGain();
      vGain.gain.value = 0;
      if (typeof ctx.createPanner === 'function') {
        const vp = ctx.createPanner();
        vp.panningModel = 'HRTF';
        vp.distanceModel = 'inverse';
        vp.refDistance = 3.5;
        vp.maxDistance = 24;
        vp.positionX.value = -8.5;
        vp.positionY.value = 4.2;
        vp.positionZ.value = 4.8;
        vSrc.connect(vBp).connect(vGain).connect(vp).connect(this.ambienceGain);
        this.zoneVentPanner = vp;
      } else {
        vSrc.connect(vBp).connect(vGain).connect(this.ambienceGain);
      }
      vSrc.start();
      this.zoneVentBp = vBp;
      this.zoneVentGain = vGain;
      this.ambientNodes.push(vSrc);
    }

    // 3) Machinery hum (winds down in pitch smoothly on power loss!)
    const mOsc = ctx.createOscillator();
    mOsc.type = 'triangle';
    mOsc.frequency.value = 54;
    const mLp = ctx.createBiquadFilter();
    mLp.type = 'lowpass';
    mLp.frequency.value = 140;
    const mGain = ctx.createGain();
    mGain.gain.value = 0;
    mOsc.connect(mLp).connect(mGain).connect(this.ambienceGain);
    mOsc.start();
    this.zoneMachOsc = mOsc;
    this.zoneMachGain = mGain;
    this.ambientNodes.push(mOsc);

    // 4) Hollow metallic railway carriage / grating resonance
    const mtOsc = ctx.createOscillator();
    mtOsc.type = 'sine';
    mtOsc.frequency.value = 118;
    const mtGain = ctx.createGain();
    mtGain.gain.value = 0;
    mtOsc.connect(mtGain).connect(this.ambienceGain);
    mtOsc.start();
    this.zoneMetalOsc = mtOsc;
    this.zoneMetalGain = mtGain;
    this.ambientNodes.push(mtOsc);
  }

  public setListenerTransform(x: number, y: number, z: number, yaw: number, pitch = 0): void {
    this.listenerPos.x = x;
    this.listenerPos.y = y;
    this.listenerPos.z = z;
    if (!this.ctx || this.tabHidden) return;
    const nowMs = performance.now();
    if (nowMs - this.lastListenerAt < 45) return; // ~22 Hz max — stops AudioParam timeline spam
    if (
      Math.abs(x - this.lastListenerX) < 0.02 &&
      Math.abs(y - this.lastListenerY) < 0.02 &&
      Math.abs(z - this.lastListenerZ) < 0.02 &&
      Math.abs(yaw - this.lastListenerYaw) < 0.01 &&
      Math.abs(pitch - this.lastListenerPitch) < 0.01
    ) {
      return;
    }
    this.lastListenerAt = nowMs;
    this.lastListenerX = x;
    this.lastListenerY = y;
    this.lastListenerZ = z;
    this.lastListenerYaw = yaw;
    this.lastListenerPitch = pitch;
    const L = this.ctx.listener;
    const fx = -Math.sin(yaw) * Math.cos(pitch);
    const fy = Math.sin(pitch);
    const fz = -Math.cos(yaw) * Math.cos(pitch);
    const now = this.ctx.currentTime;
    if (typeof L.positionX !== 'undefined') {
      L.positionX.setTargetAtTime(x, now, 0.02);
      L.positionY.setTargetAtTime(y, now, 0.02);
      L.positionZ.setTargetAtTime(z, now, 0.02);
      L.forwardX.setTargetAtTime(fx, now, 0.02);
      L.forwardY.setTargetAtTime(fy, now, 0.02);
      L.forwardZ.setTargetAtTime(fz, now, 0.02);
      L.upX.value = 0;
      L.upY.value = 1;
      L.upZ.value = 0;
    }
    if (this.resonanceScene) {
      this.resonanceScene.setListenerPosition(x, y, z);
      this.resonanceScene.setListenerOrientation(fx, fy, fz, 0, 1, 0);
    }
  }

  public setEnvironment(isIndoor: boolean, powerOn: boolean): void {
    if (this.envInitialized && isIndoor === this.isIndoor && powerOn === this.powerOn) return;
    this.envInitialized = true;
    this.isIndoor = isIndoor;
    this.powerOn = powerOn;
    if (!this.ctx || !this.bunkerWetGain || !this.outdoorWetGain) return;
    const now = this.ctx.currentTime;
    this.bunkerWetGain.gain.setTargetAtTime(isIndoor ? 0.28 : 0.07, now, 0.25);
    this.outdoorWetGain.gain.setTargetAtTime(isIndoor ? 0.04 : 0.26, now, 0.25);
    this.applyResonanceRoom(isIndoor);
    if (this.indoorAmbGain) {
      const target = isIndoor ? (powerOn ? 0.22 : 0.14) : powerOn ? 0.07 : 0.04;
      this.indoorAmbGain.gain.setTargetAtTime(target, now, 0.45);
    }
    if (this.outdoorAmbGain) {
      this.outdoorAmbGain.gain.setTargetAtTime(isIndoor ? 0.05 : 0.22, now, 0.45);
    }
  }

  private async initResonanceAudio(): Promise<void> {
    if (this.resonanceLoading || this.resonanceScene || !this.ctx || !this.pauseFilter || this.disposed) return;
    this.resonanceLoading = true;
    try {
      const mod = await import('resonance-audio');
      const ResonanceCtor = (mod.default ?? mod) as typeof ResonanceAudio;
      if (this.disposed || !this.ctx || !this.pauseFilter) return;
      const scene = new ResonanceCtor(this.ctx, { ambisonicOrder: 1 });
      const resGain = this.ctx.createGain();
      resGain.gain.value = this.creatureVol;
      scene.output.connect(resGain).connect(this.pauseFilter);
      this.resonanceGain = resGain;
      // Pre-allocate fixed 6-source pool so zombie/world audio never leaks `_sources`.
      const pool: ResonanceSource[] = [];
      for (let i = 0; i < 6; i++) {
        pool.push(
          scene.createSource({
            minDistance: 2.5,
            maxDistance: 36,
            rolloff: 'logarithmic',
            sourceWidth: 12,
          })
        );
      }
      this.resonanceScene = scene;
      this.resonancePool = pool;
      this.applyResonanceRoom(this.isIndoor);
    } catch {
      // Fallback transparently to native Web Audio HRTF PannerNode.
    } finally {
      this.resonanceLoading = false;
    }
  }

  private applyResonanceRoom(isIndoor: boolean): void {
    if (!this.resonanceScene) return;
    if (isIndoor) {
      // Tight coarse-concrete bunker with cold metal doors & bare brick
      this.resonanceScene.setRoomProperties(
        { width: 16, height: 4.6, depth: 18 },
        {
          left: 'concrete-block-coarse',
          right: 'concrete-block-coarse',
          front: 'brick-bare',
          back: 'metal',
          down: 'polished-concrete-or-tile',
          up: 'concrete-block-coarse',
        }
      );
    } else {
      // Open moonlit depot switchyard / trench
      this.resonanceScene.setRoomProperties(
        { width: 42, height: 24, depth: 42 },
        {
          left: 'transparent',
          right: 'transparent',
          front: 'transparent',
          back: 'transparent',
          down: 'grass',
          up: 'transparent',
        }
      );
    }
  }

  private async preloadAll(): Promise<void> {
    if (!this.ctx) return;
    // P0: Starting pistol, concrete footsteps, hurt, UI, door/power cues (bounded concurrency = 4)
    const isP0 = (u: string) =>
      u.includes('pistol') ||
      u.includes('/foley/step_concrete_') ||
      u.includes('/foley/player_hurt') ||
      u.includes('/ui/') ||
      u.includes('blast_door_open') ||
      u.includes('power_lever');
    const isP2 = (u: string) => u.includes('/ambience/');
    const p0 = ALL_PRELOAD_URLS.filter(isP0);
    const p2 = ALL_PRELOAD_URLS.filter((u) => !isP0(u) && isP2(u));
    const p1 = ALL_PRELOAD_URLS.filter((u) => !isP0(u) && !isP2(u));

    const runPool = async (urls: string[], concurrency: number) => {
      let idx = 0;
      await Promise.all(
        Array.from({ length: Math.min(concurrency, urls.length) }, async () => {
          while (idx < urls.length && !this.disposed) {
            await this.loadSample(urls[idx++]);
          }
        })
      );
    };

    await runPool(p0, 4);
    if (this.disposed) return;
    await runPool(p1, 4);
    if (this.disposed) return;
    await runPool(p2, 2);
    if (this.disposed) return;
    // Start looping real studio & spatial ambience beds once decoded!
    this.startLoadedAmbienceLoops();
  }

  private async loadSample(url: string): Promise<void> {
    if (!this.ctx || this.buffers.has(url) || this.disposed) return;
    try {
      const res = await fetch(url);
      if (!res.ok) return;
      const arr = await res.arrayBuffer();
      if (!this.ctx || this.disposed) return;
      const decoded = await this.ctx.decodeAudioData(arr);
      this.buffers.set(url, decoded);
    } catch {
      // Keep fallback silently if a sample fails to fetch/decode
    }
  }

  private canPlay(key: string, minMs: number): boolean {
    const now = performance.now();
    const prev = this.cooldowns.get(key) ?? 0;
    if (now - prev < minMs) return false;
    this.cooldowns.set(key, now);
    return true;
  }

  private pickUrl(poolKey: string, urls: readonly string[]): string {
    if (urls.length <= 1) return urls[0];
    const last = this.lastTakeIdx.get(poolKey) ?? -1;
    let idx = Math.floor(Math.random() * urls.length);
    if (idx === last) idx = (idx + 1 + Math.floor(Math.random() * (urls.length - 1))) % urls.length;
    this.lastTakeIdx.set(poolKey, idx);
    return urls[idx];
  }

  private playBuffer(
    url: string,
    opts: {
      gain?: number;
      rate?: number;
      bus?: 'sfx' | 'ambience' | 'ui' | 'music';
      loop?: boolean;
      offset?: number;
      duration?: number;
      filterHz?: number;
      filterType?: BiquadFilterType;
      pos?: { x: number; y: number; z: number };
      refDist?: number;
      maxDist?: number;
      occluded?: boolean;
      isZombie?: boolean;
    } = {}
  ): AudioBufferSourceNode | null {
    if (!this.ctx || this.disposed) return null;
    const buf = this.buffers.get(url);
    if (!buf) return null;
    if (!opts.loop) {
      if (this.activeVoices >= MAX_ACTIVE_VOICES) return null;
      if (opts.isZombie && this.activeZombieVoices >= MAX_ZOMBIE_VOICES) return null;
      if (opts.pos) {
        const d = Math.hypot(
          opts.pos.x - this.listenerPos.x,
          opts.pos.y - this.listenerPos.y,
          opts.pos.z - this.listenerPos.z
        );
        const critical = opts.bus === 'ui' || (!opts.isZombie && opts.bus === undefined && d < 6);
        if (shouldVirtualizeVoice(d, opts.maxDist ?? 36, critical)) {
          this.virtualizedVoices++;
          return null;
        }
      }
    }

    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = Boolean(opts.loop);
    if (opts.rate) src.playbackRate.value = Math.max(0.25, Math.min(3.5, opts.rate));

    const gainNode = ctx.createGain();
    gainNode.gain.value = Math.max(0, Math.min(1.8, opts.gain ?? 0.6));

    let head: AudioNode = src;

    if (opts.filterHz || opts.occluded) {
      const filt = ctx.createBiquadFilter();
      filt.type = opts.filterType ?? 'lowpass';
      let hz = opts.filterHz ?? 18000;
      // Stronger frequency-dependent door/wall occlusion so locked-room sources sound truly muffled!
      if (opts.occluded) hz = Math.min(hz, 460);
      filt.frequency.value = hz;
      filt.Q.value = opts.occluded ? 0.85 : 0.7;
      head.connect(filt);
      head = filt;
    }

    head.connect(gainNode);
    head = gainNode;

    // Route spatialized ZOMBIE voices through Resonance Audio FOA (controlled live by `resonanceGain` = `creatureVol`).
    // Route spatialized AMBIENT voices through HRTF Panner -> `ambienceGain` so dynamic silence NEVER gets bypassed!
    if (opts.pos && opts.isZombie && this.resonancePool.length > 0 && !opts.loop) {
      const rSrc = this.resonancePool[this.resonanceCursor % this.resonancePool.length];
      this.resonanceCursor++;
      rSrc.setMinDistance(Math.max(1, (opts.refDist ?? 4.5) * 0.7));
      rSrc.setMaxDistance(opts.maxDist ?? 36);
      rSrc.setPosition(opts.pos.x, opts.pos.y, opts.pos.z);
      gainNode.gain.value = Math.max(0, Math.min(1.6, (opts.gain ?? 0.6) * (opts.occluded ? 0.36 : 1.0)));
      head.connect(rSrc.input);
    } else {
      if (opts.occluded) {
        gainNode.gain.value *= 0.36;
      }
      if (opts.pos && typeof ctx.createPanner === 'function') {
        const panner = ctx.createPanner();
        panner.panningModel = 'HRTF';
        panner.distanceModel = 'inverse';
        panner.refDistance = opts.refDist ?? 4.5;
        panner.maxDistance = opts.maxDist ?? 38;
        panner.rolloffFactor = 1.25;
        panner.positionX.value = opts.pos.x;
        panner.positionY.value = opts.pos.y;
        panner.positionZ.value = opts.pos.z;
        head.connect(panner);
        head = panner;
      }

      const dest =
        opts.bus === 'ui'
          ? this.uiGain
          : opts.bus === 'ambience'
            ? this.ambienceGain
            : opts.bus === 'music'
              ? this.musicGain
              : opts.isZombie && this.creatureGain
                ? this.creatureGain
                : this.sfxGain;
      if (!dest) return null;
      head.connect(dest);
    }

    if (!opts.loop) {
      this.activeVoices++;
      if (this.activeVoices > this.peakActiveVoices) this.peakActiveVoices = this.activeVoices;
      if (opts.isZombie) this.activeZombieVoices++;
      src.onended = () => {
        this.activeVoices = Math.max(0, this.activeVoices - 1);
        if (opts.isZombie) this.activeZombieVoices = Math.max(0, this.activeZombieVoices - 1);
      };
    }

    const startOffset = opts.offset ?? 0;
    if (opts.duration && !opts.loop) {
      src.start(ctx.currentTime, startOffset, opts.duration);
    } else {
      src.start(ctx.currentTime, startOffset);
    }
    return src;
  }

  private createImpulse(duration: number, decay: number, earlyConcrete: boolean): AudioBuffer {
    const ctx = this.ctx!;
    const len = Math.floor(ctx.sampleRate * duration);
    const impulse = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        const t = i / len;
        const early = earlyConcrete && i < ctx.sampleRate * 0.048 ? (i % 380 < 5 ? 1.55 : 0.48) : 1.0;
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, decay) * early;
      }
    }
    return impulse;
  }

  private createNoiseBuffer(duration: number): AudioBuffer {
    const ctx = this.ctx!;
    const size = Math.floor(ctx.sampleRate * duration);
    const buf = ctx.createBuffer(1, size, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < size; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }

  private startAmbientBed(): void {
    if (!this.ctx || !this.ambienceGain || !this.noiseBuffer) return;
    this.ambientStarted = true;
    const ctx = this.ctx;

    // Subtle cold bunker vent airflow (continuous procedural base until OGG loops load)
    const wind = ctx.createBufferSource();
    wind.buffer = this.noiseBuffer;
    wind.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 165;
    windFilter.Q.value = 1.5;
    const windLfo = ctx.createOscillator();
    windLfo.frequency.value = 0.075;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 72;
    windLfo.connect(lfoGain).connect(windFilter.frequency);
    const windGain = ctx.createGain();
    windGain.gain.value = 0.055;
    this.darkFogWindGain = windGain;
    wind.connect(windFilter).connect(windGain).connect(this.ambienceGain);
    wind.start();
    windLfo.start();
    this.ambientNodes.push(wind, windLfo);

    // Schedule irregular creepy environmental Foley (wood/metal creaks, distant chains, water drips)
    const scheduleNext = (): void => {
      if (this.disposed) return;
      const delayMs = this.darkFogActive ? 6500 + Math.random() * 9000 : 11000 + Math.random() * 17000;
      this.envEventTimer = window.setTimeout(() => {
        if (!this.disposed && !this.isPaused && this.ctx && this.ctx.state === 'running') {
          const url =
            this.darkFogActive && Math.random() < 0.38
              ? './audio/zombies/distant_groan.ogg'
              : this.pickUrl('ambEvent', SAMPLE_POOLS.ambEvents);
          const angle = Math.random() * Math.PI * 2;
          const dist = this.darkFogActive ? 8 + Math.random() * 16 : 10 + Math.random() * 14;
          this.playBuffer(url, {
            gain: this.darkFogActive ? 0.24 : this.isIndoor ? 0.16 : 0.11,
            rate: (this.darkFogActive ? 0.8 : 0.88) + Math.random() * 0.24,
            bus: 'ambience',
            pos: {
              x: this.listenerPos.x + Math.cos(angle) * dist,
              y: 1.5 + Math.random() * 2.5,
              z: this.listenerPos.z + Math.sin(angle) * dist,
            },
            refDist: 7,
            maxDist: 38,
          });
        }
        scheduleNext();
      }, delayMs);
    };
    scheduleNext();
  }

  public setDarkFogMode(active: boolean, droneLevel = 0.12): void {
    this.darkFogActive = active;
    if (this.proceduralDrone) {
      this.proceduralDrone.setIntensity(active ? Math.max(0.75, this.droneDreadLevel) : this.droneDreadLevel * 0.45, active);
    }
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (this.darkFogDroneGain) {
      this.darkFogDroneGain.gain.setTargetAtTime(active ? droneLevel : 0, now, 1.4);
    }
    if (this.darkFogWindGain) {
      this.darkFogWindGain.gain.setTargetAtTime(active ? 0.13 : 0.055, now, 1.2);
    }
    if (this.indoorAmbGain) {
      const normal = this.isIndoor ? (this.powerOn ? 0.22 : 0.14) : this.powerOn ? 0.07 : 0.04;
      this.indoorAmbGain.gain.setTargetAtTime(active ? normal * 0.4 : normal, now, 1.2);
    }
  }

  public setDreadLevel(level: number): void {
    const next = Math.max(0, Math.min(1, level));
    if (Math.abs(next - this.droneDreadLevel) < 0.04) return;
    this.droneDreadLevel = next;
    this.proceduralDrone?.setIntensity(this.darkFogActive ? Math.max(0.75, next) : next * 0.45, this.darkFogActive);
  }

  /** Smoothly ducks industrial ambience toward eerie near-silence (`dead_silence` event). */
  public setSilenceDuck(level: number): void {
    const next = Math.max(0, Math.min(1, level));
    if (Math.abs(next - this.silenceDuck) < 0.03) return;
    this.silenceDuck = next;
    this.applyVolumes();
  }

  /** Real 3D HRTF metallic scrape / chain rattle / heavy thud strictly behind the player! */
  public playBehindCue(playerX: number, playerZ: number, playerYaw: number): void {
    if (!this.ctx || !this.sfxGain || this.tabHidden || this.isPaused) return;
    if (!this.canPlay('behindCue', 2400)) return;
    const bx = playerX + Math.sin(playerYaw) * (4.6 + Math.random() * 2.4) + (Math.random() - 0.5) * 2.2;
    const bz = playerZ + Math.cos(playerYaw) * (4.6 + Math.random() * 2.4) + (Math.random() - 0.5) * 2.2;
    const url = this.pickUrl('behindCue', [
      './audio/ambience/chains_creak.ogg',
      './audio/ambience/metal_creak.ogg',
      './audio/ambience/creepy_impact.ogg',
      './audio/zombies/distant_groan.ogg',
    ]);
    this.playBuffer(url, {
      gain: 0.34,
      rate: 0.84 + Math.random() * 0.16,
      pos: { x: bx, y: 1.5, z: bz },
      refDist: 3.5,
      maxDist: 28,
      filterHz: 2800,
    });
  }

  /** Facility-wide breaker clunk + electrical whine-down (or surge back on). */
  public playPowerFail(isOff: boolean): void {
    if (!this.ctx || !this.sfxGain || this.tabHidden || this.isPaused) return;
    if (!this.canPlay('pwrFail', 800)) return;
    this.playBuffer('./audio/foley/power_lever.ogg', { gain: isOff ? 0.52 : 0.44, rate: isOff ? 0.68 : 1.05 });
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    if (isOff) {
      osc.frequency.setValueAtTime(165, now);
      osc.frequency.exponentialRampToValueAtTime(28, now + 1.35);
    } else {
      osc.frequency.setValueAtTime(34, now);
      osc.frequency.exponentialRampToValueAtTime(145, now + 1.0);
    }
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = isOff ? 340 : 420;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.14, now + 0.08);
    g.gain.exponentialRampToValueAtTime(0.001, now + (isOff ? 1.4 : 1.1));
    osc.connect(lp).connect(g).connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 1.45);
  }

  /** Distant hydraulic / ventilation industrial rumble echoing down the depot tracks. */
  public playMachineryRumble(): void {
    if (!this.ctx || !this.ambienceGain || this.tabHidden || this.isPaused) return;
    if (!this.canPlay('machRumble', 2000)) return;
    this.playBuffer('./audio/ambience/metal_creak.ogg', {
      gain: 0.28,
      rate: 0.58 + Math.random() * 0.14,
      filterHz: 1100,
      bus: 'ambience',
    });
    this.playSubThump(38, 1.8, 0.24);
  }

  /** Subtle unsettling distant echo when dead silence snaps back. */
  public playDistantDreadEcho(): void {
    if (!this.ctx || !this.ambienceGain || this.tabHidden || this.isPaused) return;
    this.playBuffer('./audio/zombies/distant_groan.ogg', {
      gain: 0.22,
      rate: 0.72 + Math.random() * 0.16,
      filterHz: 1650,
      bus: 'ambience',
    });
  }

  private lastZoneAcousticId = '';

  /**
   * Room-specific Google Resonance Audio + reverb shaping across all 8 facility zones.
   * Keeps audio subtle and distinct (silence is part of the tension).
   */
  public setZoneAcoustics(zoneId: string): void {
    const profile = resolveZoneAcousticProfile(zoneId);
    if (!this.ctx || profile.id === this.lastZoneAcousticId) return;
    this.lastZoneAcousticId = profile.id;
    this.activeZoneId = profile.id;
    if (this.resonanceScene) {
      try {
        this.resonanceScene.setRoomProperties(
          profile.dims,
          profile.materials as unknown as Parameters<ResonanceAudio['setRoomProperties']>[1]
        );
      } catch {
        // Ignore if Resonance room props unavailable
      }
    }
    const now = this.ctx.currentTime;
    const tc = profile.transitionSec;
    if (this.bunkerWetGain && this.outdoorWetGain) {
      this.bunkerWetGain.gain.setTargetAtTime(profile.bunkerWet, now, tc);
      this.outdoorWetGain.gain.setTargetAtTime(profile.outdoorWet, now, tc);
    }
    const intensityScale = this.audioReducedIntensity ? 0.55 : 1.0;
    if (this.zoneRumbleOsc && this.zoneRumbleGain) {
      this.zoneRumbleOsc.frequency.setTargetAtTime(profile.rumbleHz, now, tc);
      this.zoneRumbleGain.gain.setTargetAtTime(profile.rumbleGain * intensityScale, now, tc);
    }
    if (this.zoneVentBp && this.zoneVentGain) {
      this.zoneVentBp.frequency.setTargetAtTime(profile.ventHz, now, tc);
      this.zoneVentGain.gain.setTargetAtTime(profile.ventGain * intensityScale, now, tc);
      if (this.zoneVentPanner) {
        this.zoneVentPanner.positionX.setTargetAtTime(profile.ventPos.x, now, tc);
        this.zoneVentPanner.positionY.setTargetAtTime(profile.ventPos.y, now, tc);
        this.zoneVentPanner.positionZ.setTargetAtTime(profile.ventPos.z, now, tc);
      }
    }
    if (this.zoneMachOsc && this.zoneMachGain) {
      const targetHz = this.powerOn ? profile.machineryHz : Math.max(18, profile.machineryHz * 0.42);
      const targetGain = this.powerOn ? profile.machineryGain : profile.machineryGain * 0.2;
      this.zoneMachOsc.frequency.setTargetAtTime(targetHz, now, this.powerOn ? tc : 1.2);
      this.zoneMachGain.gain.setTargetAtTime(targetGain * intensityScale, now, tc);
    }
    if (this.zoneMetalOsc && this.zoneMetalGain) {
      this.zoneMetalGain.gain.setTargetAtTime(profile.metalResGain * intensityScale, now, tc);
    }
  }

  /** Machinery pitch & hum winding smoothly down into dead air after power loss. */
  public playMachineryWindDown(isOff: boolean): void {
    if (!this.ctx || !this.zoneMachOsc || !this.zoneMachGain) return;
    const now = this.ctx.currentTime;
    const profile = resolveZoneAcousticProfile(this.activeZoneId);
    const scale = this.audioReducedIntensity ? 0.55 : 1.0;
    if (isOff) {
      this.zoneMachOsc.frequency.cancelScheduledValues(now);
      this.zoneMachOsc.frequency.setValueAtTime(profile.machineryHz, now);
      this.zoneMachOsc.frequency.exponentialRampToValueAtTime(16, now + 2.4);
      this.zoneMachGain.gain.setTargetAtTime(0.008 * scale, now + 0.4, 0.85);
      this.emitDeadAirCue('machinery_winddown', 'MACHINERY WINDING DOWN');
    } else {
      this.zoneMachOsc.frequency.setTargetAtTime(profile.machineryHz, now, 0.9);
      this.zoneMachGain.gain.setTargetAtTime(profile.machineryGain * scale, now, 0.7);
      this.emitDeadAirCue('machinery_restart', 'GENERATOR HUM RETURNING');
    }
  }

  /** Heavy metallic thud and hydraulic rattle against a sealed blast door. */
  public playDoorPressure(pos: { x: number; y: number; z: number }): void {
    if (!this.ctx || !this.sfxGain || this.tabHidden || this.isPaused) return;
    if (!this.canPlay('doorPress', 1800)) return;
    this.playBuffer('./audio/ambience/creepy_impact.ogg', { gain: 0.42, rate: 0.72 + Math.random() * 0.14, pos, refDist: 3.5, maxDist: 28, filterHz: 950 });
    this.playBuffer('./audio/ambience/metal_creak.ogg', { gain: 0.28, rate: 0.85, pos, refDist: 3.0, maxDist: 24, filterHz: 1800 });
    this.emitDeadAirCue('door_pressure', 'IMPACT AGAINST SEALED DOOR', pos);
  }

  /** Dead facility PA carrier tone collapsing into filtered static burst. */
  public playFailedIntercom(): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.tabHidden || this.isPaused) return;
    if (!this.canPlay('intercom', 4000)) return;
    const now = this.ctx.currentTime;
    const tone = this.ctx.createOscillator();
    tone.type = 'sine';
    tone.frequency.setValueAtTime(1040, now);
    tone.frequency.exponentialRampToValueAtTime(890, now + 0.38);
    const tg = this.ctx.createGain();
    tg.gain.setValueAtTime(0.001, now);
    tg.gain.linearRampToValueAtTime(0.06, now + 0.04);
    tg.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
    tone.connect(tg).connect(this.sfxGain);
    tone.start(now);
    tone.stop(now + 0.58);

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1750;
    bp.Q.value = 3.2;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.001, now + 0.2);
    ng.gain.linearRampToValueAtTime(0.09, now + 0.35);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 1.65);
    src.connect(bp).connect(ng).connect(this.sfxGain);
    src.start(now + 0.2);
    src.stop(now + 1.7);
  }

  /** Confined steel boxcar suspension shift & undercarriage scrape. */
  public playFreightShift(pos: { x: number; y: number; z: number }): void {
    if (!this.ctx || !this.sfxGain || this.tabHidden || this.isPaused) return;
    if (!this.canPlay('freightShift', 2200)) return;
    this.playBuffer('./audio/ambience/metal_creak.ogg', { gain: 0.36, rate: 0.62, pos, refDist: 4, maxDist: 32, filterHz: 1100 });
    this.playSubThump(42, 1.35, 0.26);
  }

  /** Metallic scraping/skittering directly beneath railway equipment. */
  public playUndercarriageScrape(pos: { x: number; y: number; z: number }): void {
    if (!this.ctx || !this.sfxGain || this.tabHidden || this.isPaused) return;
    if (!this.canPlay('underScrape', 2200)) return;
    this.playBuffer('./audio/ambience/chains_creak.ogg', { gain: 0.30, rate: 1.18 + Math.random() * 0.2, pos, refDist: 3.0, maxDist: 24, filterHz: 2200 });
  }

  // --- NZ-006: THE WATCHING FACILITY (subtle, non-spiking spatial psychological horror audio) ---

  /** #1: Dry metallic tick / latch click when an observation-window figure vanishes behind a turn. */
  public playSoftLatchClick(pos: { x: number; y: number; z: number }): void {
    if (!this.ctx || !this.sfxGain || this.tabHidden || this.isPaused) return;
    if (!this.canPlay('latchClick', 1600)) return;
    this.playBuffer('./audio/ambience/metal_creak.ogg', { gain: 0.18, rate: 1.85, pos, refDist: 2.5, maxDist: 22, filterHz: 2100 });
  }

  /** #2: Echo footstep behind the player imitating their gait, then continuing after they stop. */
  public playMimicFootstep(playerX: number, playerZ: number, playerYaw: number, isExtraAfterStop: boolean, stepIdx: number): void {
    if (!this.ctx || !this.sfxGain || this.tabHidden || this.isPaused) return;
    const dist = isExtraAfterStop ? Math.max(1.8, 3.6 - stepIdx * 0.32) : 3.9 + (stepIdx % 2) * 0.35;
    const lat = (stepIdx % 2 === 0 ? -1 : 1) * 0.28;
    const bx = playerX + Math.sin(playerYaw) * dist + Math.cos(playerYaw) * lat;
    const bz = playerZ + Math.cos(playerYaw) * dist - Math.sin(playerYaw) * lat;
    const url = this.pickUrl('mimicStep', SAMPLE_POOLS.footsteps.concrete.walk);
    this.playBuffer(url, {
      gain: isExtraAfterStop ? 0.34 : 0.24,
      rate: isExtraAfterStop ? 0.78 + (stepIdx % 2) * 0.05 : 0.88 + Math.random() * 0.06,
      pos: { x: bx, y: 0.1, z: bz },
      refDist: 2.5,
      maxDist: 24,
      filterHz: isExtraAfterStop ? 1550 : 1200,
    });
    this.emitDeadAirCue(isExtraAfterStop ? 'mimic_step_stop' : 'mimic_step', 'FOOTSTEPS STOPPING BEHIND', { x: bx, y: 0.1, z: bz });
  }

  /** #3: Heavy pounding impact strictly inside the sealed railway carriage (`z=-15.2`). */
  public playFreightImpact(pos: { x: number; y: number; z: number }, beat: number): void {
    if (!this.ctx || !this.sfxGain || this.tabHidden || this.isPaused) return;
    this.playBuffer('./audio/ambience/creepy_impact.ogg', {
      gain: beat === 2 ? 0.42 : 0.32,
      rate: 0.62 + beat * 0.08,
      pos,
      refDist: 4.0,
      maxDist: 34,
      filterHz: 780 + beat * 120,
    });
    if (beat >= 1) this.playSubThump(44 + beat * 5, 0.55, 0.22);
  }

  /** #4: Distorted emergency PA chime + garbled radio cadence cut sharply mid-sentence into silence. */
  public playEmergencyAnnouncement(pos: { x: number; y: number; z: number }): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.tabHidden || this.isPaused) return;
    if (!this.canPlay('emergPA', 5000)) return;
    const now = this.ctx.currentTime;
    // Two-note institutional evacuation chime (soft, hollow, slightly detuned)
    const freqs = [659, 523];
    freqs.forEach((f, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const o = this.ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.setValueAtTime(f * (i === 1 ? 0.985 : 1), now + i * 0.34);
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1150;
      bp.Q.value = 2.4;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now + i * 0.34);
      g.gain.linearRampToValueAtTime(0.11, now + i * 0.34 + 0.04);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.34 + 0.48);
      o.connect(bp).connect(g).connect(this.sfxGain);
      o.start(now + i * 0.34);
      o.stop(now + i * 0.34 + 0.5);
    });
    // Formant-modulated distorted voice cadence inside radio bandpass — CUT ABRUPTLY at 2.65s into silence!
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(920, now + 0.85);
    bp.frequency.linearRampToValueAtTime(1480, now + 1.25);
    bp.frequency.linearRampToValueAtTime(760, now + 1.72);
    bp.frequency.linearRampToValueAtTime(1320, now + 2.25);
    bp.Q.value = 4.6;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.0001, now + 0.82);
    ng.gain.linearRampToValueAtTime(0.12, now + 0.92);
    // Syllable amplitude modulation simulating broken PA announcement
    ng.gain.setValueAtTime(0.04, now + 1.18);
    ng.gain.linearRampToValueAtTime(0.13, now + 1.32);
    ng.gain.setValueAtTime(0.03, now + 1.62);
    ng.gain.linearRampToValueAtTime(0.11, now + 1.80);
    ng.gain.linearRampToValueAtTime(0.09, now + 2.55);
    // Unexplained abrupt mid-word cut!
    ng.gain.linearRampToValueAtTime(0.0001, now + 2.64);
    src.connect(bp).connect(ng).connect(this.sfxGain);
    src.start(now + 0.8);
    src.stop(now + 2.7);
    this.emitDeadAirCue('emergency_pa', 'DISTORTED PA ANNOUNCEMENT', pos);
  }

  /** #6: Slow lowpass metallic hinge creak as a non-progression utility door eases ajar behind the player. */
  public playPhantomDoorCreak(pos: { x: number; y: number; z: number }): void {
    if (!this.ctx || !this.sfxGain || this.tabHidden || this.isPaused) return;
    if (!this.canPlay('phantomDoor', 3200)) return;
    this.playBuffer('./audio/ambience/metal_creak.ogg', {
      gain: 0.28,
      rate: 0.44 + Math.random() * 0.08,
      pos,
      refDist: 3.0,
      maxDist: 28,
      filterHz: 1150,
    });
    this.emitDeadAirCue('phantom_door', 'DOOR CREAKING AJAR', pos);
  }

  /** #7: Muffled distant human vocal-formant distress + quiet wall thuds from inaccessible sealed rooms. */
  public playDistantDistress(pos: { x: number; y: number; z: number }): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.tabHidden || this.isPaused) return;
    if (!this.canPlay('distress', 4200)) return;
    const now = this.ctx.currentTime;
    // Heavily occluded vocal-formant moan/plea shape (strictly subtle, zero cheap scream spikes!)
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(215, now);
    osc.frequency.exponentialRampToValueAtTime(168, now + 0.9);
    osc.frequency.exponentialRampToValueAtTime(142, now + 1.85);
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'bandpass';
    lp.frequency.setValueAtTime(580, now);
    lp.frequency.linearRampToValueAtTime(420, now + 1.8);
    lp.Q.value = 3.2;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0005, now);
    g.gain.linearRampToValueAtTime(0.085, now + 0.32);
    g.gain.linearRampToValueAtTime(0.035, now + 1.05);
    g.gain.exponentialRampToValueAtTime(0.0005, now + 2.0);
    osc.connect(lp).connect(g).connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 2.05);
    // Two muffled distant wall knocks right after
    this.playBuffer('./audio/ambience/creepy_impact.ogg', {
      gain: 0.20,
      rate: 0.72,
      pos,
      refDist: 3.5,
      maxDist: 32,
      filterHz: 580,
    });
    this.emitDeadAirCue('distant_distress', 'DISTANT HUMAN DISTRESS', pos);
  }

  /** #9: Slow ragged low breath intake when an apparently dormant husk turns toward the player. */
  public playDormantExhale(pos: { x: number; y: number; z: number }): void {
    if (!this.ctx || !this.sfxGain || this.tabHidden || this.isPaused) return;
    if (!this.canPlay('dormantExhale', 3200)) return;
    this.playBuffer('./audio/zombies/distant_groan.ogg', {
      gain: 0.24,
      rate: 0.56 + Math.random() * 0.08,
      pos,
      refDist: 2.5,
      maxDist: 20,
      filterHz: 1100,
    });
    this.emitDeadAirCue('dormant_exhale', 'RAGGED BREATHING', pos);
  }

  // --- NZ-009: OPERATION: DEAD AIR (original procedural spatial psychological audio) ---

  private createScopedPanner(pos: { x: number; y: number; z: number }, refDist = 3.0, maxDist = 26): AudioNode | null {
    if (!this.ctx || typeof this.ctx.createPanner !== 'function') return null;
    const p = this.ctx.createPanner();
    p.panningModel = 'HRTF';
    p.distanceModel = 'inverse';
    p.refDistance = refDist;
    p.maxDistance = maxDist;
    p.rolloffFactor = 1.25;
    p.positionX.value = pos.x;
    p.positionY.value = pos.y;
    p.positionZ.value = pos.z;
    return p;
  }

  /** Dry rhythmic scratching inside sealed bunker walls. */
  public playWallScratch(pos: { x: number; y: number; z: number }): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.tabHidden || this.isPaused) return;
    if (!this.canPlay('wallScratch', 2400)) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const scale = this.audioReducedIntensity ? 0.5 : 1.0;
    const pan = this.createScopedPanner(pos, 2.5, 22);
    for (let i = 0; i < 3; i++) {
      const t0 = now + i * 0.28 + Math.random() * 0.06;
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1650 + i * 240, t0);
      bp.frequency.exponentialRampToValueAtTime(2800 + i * 180, t0 + 0.16);
      bp.Q.value = 5.2;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0005, t0);
      g.gain.linearRampToValueAtTime(0.22 * scale, t0 + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0005, t0 + 0.19);
      src.connect(bp).connect(g);
      if (pan) g.connect(pan);
      else g.connect(this.sfxGain);
      src.start(t0, Math.random() * 0.8, 0.22);
    }
    if (pan) pan.connect(this.sfxGain);
    this.emitDeadAirCue('wall_scratch', 'SCRATCHING INSIDE WALL', pos);
  }

  /** Low hollow metallic scraping & weight shifts beneath metal grating/flooring. */
  public playUnderfloorMovement(pos: { x: number; y: number; z: number }): void {
    if (!this.ctx || !this.sfxGain || this.tabHidden || this.isPaused) return;
    if (!this.canPlay('underfloor', 2600)) return;
    const scale = this.audioReducedIntensity ? 0.5 : 1.0;
    this.playBuffer('./audio/ambience/metal_creak.ogg', {
      gain: 0.28 * scale,
      rate: 0.52 + Math.random() * 0.12,
      pos: { x: pos.x, y: -0.4, z: pos.z },
      refDist: 3.0,
      maxDist: 26,
      filterHz: 740,
      occluded: true,
    });
    this.playSubThump(38, 0.45, 0.2 * scale);
    this.emitDeadAirCue('underfloor_movement', 'MOVEMENT BENEATH FLOOR', pos);
  }

  /** Heavy stretcher/desk dragged slowly across tile/concrete in a previously cleared room. */
  public playFurnitureDrag(pos: { x: number; y: number; z: number }): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.tabHidden || this.isPaused) return;
    if (!this.canPlay('furnDrag', 3200)) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const scale = this.audioReducedIntensity ? 0.5 : 1.0;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(290, now);
    bp.frequency.linearRampToValueAtTime(440, now + 0.65);
    bp.frequency.linearRampToValueAtTime(240, now + 1.3);
    bp.Q.value = 3.8;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0005, now);
    g.gain.linearRampToValueAtTime(0.16 * scale, now + 0.22);
    g.gain.setValueAtTime(0.13 * scale, now + 0.92);
    g.gain.exponentialRampToValueAtTime(0.0005, now + 1.38);
    const pan = this.createScopedPanner(pos, 3.5, 28);
    src.connect(bp).connect(g);
    if (pan) {
      g.connect(pan);
      pan.connect(this.sfxGain);
    } else {
      g.connect(this.sfxGain);
    }
    src.start(now, 0.1, 1.45);
    this.emitDeadAirCue('furniture_drag', 'FURNITURE DRAGGING', pos);
  }

  /** Uncommanded electrical relay snapping on, buzzing at 50 Hz, then snapping silent. */
  public playIndependentRelay(pos: { x: number; y: number; z: number }): void {
    if (!this.ctx || !this.sfxGain || this.tabHidden || this.isPaused) return;
    if (!this.canPlay('indRelay', 3400)) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const scale = this.audioReducedIntensity ? 0.5 : 1.0;
    const pan = this.createScopedPanner(pos, 3.0, 24);
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = 50;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 260;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0005, now);
    g.gain.linearRampToValueAtTime(0.08 * scale, now + 0.04);
    g.gain.setValueAtTime(0.07 * scale, now + 1.15);
    g.gain.exponentialRampToValueAtTime(0.0005, now + 1.24);
    osc.connect(lp).connect(g);
    if (pan) {
      g.connect(pan);
      pan.connect(this.sfxGain);
    } else {
      g.connect(this.sfxGain);
    }
    osc.start(now);
    osc.stop(now + 1.28);
    this.playBuffer('./audio/foley/elec_box.ogg', { gain: 0.24 * scale, rate: 1.08, pos, refDist: 3.0, maxDist: 24, filterHz: 2400 });
    this.emitDeadAirCue('independent_relay', 'EQUIPMENT ACTIVATING', pos);
  }

  /** Unique chilling Blind Stalker (`hound`) sensory clicking + predatory panting synchronized to distance. */
  public playBlindStalkerHunt(pos: { x: number; y: number; z: number }, dist: number): void {
    if (!this.ctx || !this.creatureGain || !this.noiseBuffer || this.tabHidden || this.isPaused) return;
    if (!this.canPlay('stalkerHunt', dist < 6 ? 680 : 1200)) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const scale = (this.audioReducedIntensity ? 0.55 : 1.0) * (dist < 6 ? 1.15 : 0.85);
    const pan = this.createScopedPanner(pos, 3.0, 26);
    // Double mandibular click-rattle unique to Blind Stalkers
    for (let i = 0; i < 2; i++) {
      const t0 = now + i * 0.095;
      const o = ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.setValueAtTime(520 - i * 90, t0);
      o.frequency.exponentialRampToValueAtTime(140, t0 + 0.045);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0005, t0);
      g.gain.linearRampToValueAtTime(0.14 * scale, t0 + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0005, t0 + 0.055);
      o.connect(g);
      if (pan) g.connect(pan);
      else g.connect(this.creatureGain);
      o.start(t0);
      o.stop(t0 + 0.06);
    }
    if (pan) pan.connect(this.creatureGain);
    this.emitDeadAirCue('stalker_hunt', 'BLIND STALKER CLICKING', pos);
  }

  /** Positional creature locomotion footstep synchronized with stride timing. */
  public playZombieLocomotionStep(
    archetype: ZombieArchetype,
    pos: { x: number; y: number; z: number },
    surface: SurfaceType = 'concrete',
    occluded = false
  ): void {
    if (!this.ctx || this.tabHidden || this.isPaused) return;
    const vp = CREATURE_VOCAL_PROFILES[archetype] ?? CREATURE_VOCAL_PROFILES.walker;
    if (!this.canPlay(`zStep_${archetype}`, Math.round(vp.stepIntervalSec * 720))) return;
    const bank = SAMPLE_POOLS.footsteps[surface] ?? SAMPLE_POOLS.footsteps.concrete;
    const url = this.pickUrl(`zs_${surface}`, bank.walk);
    this.playBuffer(url, {
      gain: vp.stepGain * (this.audioReducedIntensity ? 0.65 : 1.0),
      rate: vp.pitchBase * (0.9 + Math.random() * 0.16),
      pos,
      refDist: 3.0,
      maxDist: 18,
      occluded,
      isZombie: true,
    });
  }

  public getDeadAirTelemetry(): {
    activeZone: string;
    activeZoneLabel: string;
    activeVoices: number;
    peakActiveVoices: number;
    maxActiveVoices: number;
    virtualizedVoices: number;
    activeZombieVoices: number;
    maxZombieVoices: number;
    silenceDuck: number;
    inActiveCombat: boolean;
    powerOn: boolean;
    audioReducedIntensity: boolean;
    directionalCaptions: boolean;
    creatureVolume: number;
    ambienceGainValue: number;
    resonanceGainValue: number;
    recentLog: { t: number; cue: string; zone: string; dir: string; silenceDuck: number; voices: number }[];
  } {
    const profile = resolveZoneAcousticProfile(this.activeZoneId);
    return {
      activeZone: this.activeZoneId,
      activeZoneLabel: profile.label,
      activeVoices: this.activeVoices,
      peakActiveVoices: this.peakActiveVoices,
      maxActiveVoices: MAX_ACTIVE_VOICES,
      virtualizedVoices: this.virtualizedVoices,
      activeZombieVoices: this.activeZombieVoices,
      maxZombieVoices: MAX_ZOMBIE_VOICES,
      silenceDuck: Math.round(this.silenceDuck * 100) / 100,
      inActiveCombat: this.inActiveCombat,
      powerOn: this.powerOn,
      audioReducedIntensity: this.audioReducedIntensity,
      directionalCaptions: this.directionalCaptions,
      creatureVolume: Math.round(this.creatureVol * 100) / 100,
      ambienceGainValue: Math.round((this.ambienceGain?.gain.value ?? 0) * 1000) / 1000,
      resonanceGainValue: Math.round((this.resonanceGain?.gain.value ?? 0) * 1000) / 1000,
      recentLog: this.deadAirLog.slice(-20),
    };
  }

  /** Plays an identical spatial probe source (used for open/closed door occlusion & volume scaling checks). */
  public playSpatialProbe(pos: { x: number; y: number; z: number }, occluded: boolean, asZombie = true): boolean {
    if (!this.ctx || this.disposed) return false;
    const node = this.playBuffer('./audio/ambience/metal_creak.ogg', {
      gain: 0.42,
      rate: 1.0,
      pos,
      refDist: 3.0,
      maxDist: 28,
      occluded,
      isZombie: asZombie,
      bus: asZombie ? undefined : 'sfx',
      duration: 0.85,
    });
    return node !== null;
  }

  /** Triggers N overlapping spatial sounds (mix of distant & near) to verify 34-voice cap, virtualization & release. */
  public runVoiceStressBurst(count = 55): {
    attempted: number;
    started: number;
    virtualizedDelta: number;
    activeRightAfter: number;
    activeZombieRightAfter: number;
    peakVoices: number;
    maxVoices: number;
    maxZombieVoices: number;
  } {
    const virtBefore = this.virtualizedVoices;
    let started = 0;
    for (let i = 0; i < count; i++) {
      const distant = i < 15;
      const dist = distant ? 42 : 4.0;
      const ang = (i / count) * Math.PI * 2;
      const pos = {
        x: this.listenerPos.x + Math.cos(ang) * dist,
        y: 1.4,
        z: this.listenerPos.z + Math.sin(ang) * dist,
      };
      const isZ = i >= 15 && i < 28;
      const node = this.playBuffer('./audio/ambience/creepy_impact.ogg', {
        gain: 0.12,
        rate: 0.9 + (i % 5) * 0.05,
        pos,
        refDist: 3.0,
        maxDist: 24,
        isZombie: isZ,
        duration: 0.55,
      });
      if (node) started++;
    }
    return {
      attempted: count,
      started,
      virtualizedDelta: this.virtualizedVoices - virtBefore,
      activeRightAfter: this.activeVoices,
      activeZombieRightAfter: this.activeZombieVoices,
      peakVoices: this.peakActiveVoices,
      maxVoices: MAX_ACTIVE_VOICES,
      maxZombieVoices: MAX_ZOMBIE_VOICES,
    };
  }

  /** Staged 2.4s power restoration audio sequence (relay -> generator -> lights -> stabilize). */
  public playPowerSequenceStep(step: 'switch' | 'relay' | 'generator' | 'lights' | 'stabilize'): void {
    if (!this.ctx || !this.sfxGain || this.tabHidden || this.isPaused) return;
    const now = this.ctx.currentTime;
    if (step === 'switch') {
      this.playBuffer('./audio/foley/power_lever.ogg', { gain: 0.62, rate: 0.92 });
    } else if (step === 'relay') {
      this.playSubThump(120, 0.14, 0.18);
      this.playBuffer('./audio/ambience/metal_creak.ogg', { gain: 0.22, rate: 1.65, filterHz: 2600 });
    } else if (step === 'generator') {
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(28, now);
      osc.frequency.exponentialRampToValueAtTime(92, now + 0.9);
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 260;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.16, now + 0.18);
      g.gain.exponentialRampToValueAtTime(0.001, now + 1.05);
      osc.connect(lp).connect(g).connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 1.1);
    } else if (step === 'lights') {
      this.playBuffer('./audio/ambience/chains_creak.ogg', { gain: 0.14, rate: 1.8, filterHz: 3200 });
    } else if (step === 'stabilize') {
      this.playSubThump(58, 0.85, 0.16);
    }
  }

  public playThunder(distRatio = 0.5): void {
    if (!this.ctx || !this.ambienceGain || !this.noiseBuffer || this.tabHidden || this.isPaused) return;
    if (!this.canPlay('thunder', 2200)) return;
    const d = Math.max(0, Math.min(1, distRatio));
    const vol = (this.isIndoor ? 0.26 : 0.42) * (1 - d * 0.52);
    const dur = 2.0 + d * 1.9;
    const now = this.ctx.currentTime;

    // Rolling low-passed storm rumble
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(this.isIndoor ? 240 : 420, now);
    lp.frequency.exponentialRampToValueAtTime(58, now + dur);
    lp.Q.value = 1.2;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.06);
    g.gain.exponentialRampToValueAtTime(vol * 0.45, now + 0.55);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(lp).connect(g).connect(this.ambienceGain);
    src.start(now, Math.random() * 0.8, dur + 0.05);

    // Subtle sub-bass chest crack for close strikes
    if (d < 0.45) {
      this.playSubThump(42, 0.85, 0.34 * (1 - d));
    }
  }

  private startLoadedAmbienceLoops(): void {
    if (!this.ctx || !this.ambienceGain || this.disposed) return;
    const indoorBuf = this.buffers.get('./audio/ambience/bunker_hum.ogg');
    if (indoorBuf && !this.indoorAmbGain) {
      const src = this.ctx.createBufferSource();
      src.buffer = indoorBuf;
      src.loop = true;
      this.indoorAmbGain = this.ctx.createGain();
      this.indoorAmbGain.gain.value = this.isIndoor ? (this.powerOn ? 0.22 : 0.14) : 0.04;
      src.connect(this.indoorAmbGain).connect(this.ambienceGain);
      src.start();
      this.ambientNodes.push(src);
    }
    const outdoorBuf = this.buffers.get('./audio/ambience/night_exterior.ogg');
    if (outdoorBuf && !this.outdoorAmbGain) {
      const src = this.ctx.createBufferSource();
      src.buffer = outdoorBuf;
      src.loop = true;
      this.outdoorAmbGain = this.ctx.createGain();
      this.outdoorAmbGain.gain.value = this.isIndoor ? 0.05 : 0.22;
      src.connect(this.outdoorAmbGain).connect(this.ambienceGain);
      src.start();
      this.ambientNodes.push(src);
    }
    const droneBuf = this.buffers.get('./audio/ambience/round_drone.ogg');
    if (droneBuf && !this.darkFogDroneGain) {
      const src = this.ctx.createBufferSource();
      src.buffer = droneBuf;
      src.loop = true;
      this.darkFogDroneGain = this.ctx.createGain();
      this.darkFogDroneGain.gain.value = this.darkFogActive ? 0.12 : 0;
      src.connect(this.darkFogDroneGain).connect(this.ambienceGain);
      src.start();
      this.ambientNodes.push(src);
    }
    // 3D HRTF positional sewer water-drip ambience (reuses already-loaded water_drops.ogg — zero extra bytes!)
    const dripBuf = this.buffers.get('./audio/ambience/water_drops.ogg');
    if (dripBuf && !this.sewerDripGain) {
      const src = this.ctx.createBufferSource();
      src.buffer = dripBuf;
      src.loop = true;
      const panner = this.ctx.createPanner();
      panner.panningModel = 'HRTF';
      panner.distanceModel = 'inverse';
      panner.refDistance = 2.4;
      panner.maxDistance = 22;
      panner.rolloffFactor = 1.4;
      panner.positionX.value = -27.0;
      panner.positionY.value = 1.9;
      panner.positionZ.value = -15.0;
      const gain = this.ctx.createGain();
      gain.gain.value = 0;
      src.connect(gain).connect(panner).connect(this.ambienceGain);
      src.start();
      this.sewerDripGain = gain;
      this.sewerDripPanner = panner;
      this.ambientNodes.push(src);
    }
    // 3D HRTF positional sub-harmonic cryo-pod hum inside BIO-CONTAINMENT 04 (27, 1.8, -27)
    if (!this.cryoHumGain) {
      const oscA = this.ctx.createOscillator();
      oscA.type = 'sawtooth';
      oscA.frequency.value = 58.0;
      const oscB = this.ctx.createOscillator();
      oscB.type = 'triangle';
      oscB.frequency.value = 87.3;
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 210;
      lp.Q.value = 2.2;
      const panner = this.ctx.createPanner();
      panner.panningModel = 'HRTF';
      panner.distanceModel = 'inverse';
      panner.refDistance = 2.2;
      panner.maxDistance = 22;
      panner.rolloffFactor = 1.45;
      panner.positionX.value = 27.0;
      panner.positionY.value = 1.8;
      panner.positionZ.value = -27.0;
      const gain = this.ctx.createGain();
      gain.gain.value = 0;
      oscA.connect(lp);
      oscB.connect(lp);
      lp.connect(gain).connect(panner).connect(this.ambienceGain);
      oscA.start();
      oscB.start();
      this.cryoHumGain = gain;
      this.cryoHumPanner = panner;
      this.ambientNodes.push(oscA, oscB);
    }
  }

  /**
   * Updates proximity-driven 3D spatial ambience loops inside the Underground Sewers
   * and Bio-Containment 04 without allocating audio nodes or creating per-frame churn.
   */
  public updateExpansionAmbience(px: number, pz: number, powerOn: boolean, blackout: number): void {
    // Track nearest wet sewer drain node (Cistern, West T-Junction, North Sump)
    const anchors: [number, number][] = [
      [-27.0, -15.0],
      [-27.0, -19.0],
      [-11.0, -35.0],
      [-21.0, -31.0],
    ];
    let nearestX = -27.0;
    let nearestZ = -15.0;
    let minD2 = Infinity;
    for (const [ax, az] of anchors) {
      const dx = px - ax;
      const dz = pz - az;
      const d2 = dx * dx + dz * dz;
      if (d2 < minD2) {
        minD2 = d2;
        nearestX = ax;
        nearestZ = az;
      }
    }
    const dripDist = Math.sqrt(minD2);
    const dripTarget = dripDist < 16 ? Math.max(0, 1 - dripDist / 16) * 0.34 : 0;

    const cdx = px - 27.0;
    const cdz = pz - -27.0;
    const cryoDist = Math.hypot(cdx, cdz);
    const powerMult = blackout > 0.2 ? 0.22 : powerOn ? 1.0 : 0.42;
    const cryoTarget = cryoDist < 15 ? Math.max(0, 1 - cryoDist / 15) * 0.14 * powerMult : 0;

    this.lastSewerDripLevel = Math.round(dripTarget * 1000) / 1000;
    this.lastCryoHumLevel = Math.round(cryoTarget * 1000) / 1000;

    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (this.sewerDripPanner && this.sewerDripGain) {
      this.sewerDripPanner.positionX.setTargetAtTime(nearestX, now, 0.25);
      this.sewerDripPanner.positionZ.setTargetAtTime(nearestZ, now, 0.25);
      this.sewerDripGain.gain.setTargetAtTime(dripTarget, now, 0.35);
    }
    if (this.cryoHumPanner && this.cryoHumGain) {
      this.cryoHumGain.gain.setTargetAtTime(cryoTarget, now, 0.35);
    }
  }

  public getExpansionAmbienceState() {
    return {
      sewerDripLevel: this.lastSewerDripLevel,
      cryoHumLevel: this.lastCryoHumLevel,
      hasSewerNode: this.sewerDripGain !== null,
      hasCryoNode: this.cryoHumGain !== null,
    };
  }

  // ==================== PLAYER MOVEMENT & FOLEY ====================

  public playFootstep(surface: SurfaceType, mode: 'walk' | 'sprint' | 'crouch'): void {
    if (!this.ctx || !this.sfxGain) return;
    if (!this.canPlay('step', mode === 'sprint' ? 190 : 280)) return;
    const bank = SAMPLE_POOLS.footsteps[surface] ?? SAMPLE_POOLS.footsteps.concrete;
    const pool = mode === 'sprint' ? bank.run : bank.walk;
    const url = this.pickUrl(`step_${surface}_${mode}`, pool);
    const gain = mode === 'sprint' ? 0.36 : mode === 'crouch' ? 0.11 : 0.22;
    const rate = (mode === 'crouch' ? 0.88 : mode === 'sprint' ? 1.04 : 0.96) + (Math.random() - 0.5) * 0.1;

    if (!this.playBuffer(url, { gain, rate, filterHz: mode === 'crouch' ? 1800 : 8500 })) {
      this.playNoiseBurst(0.06, surface === 'dirt' ? 420 : 900, gain * 0.4);
    }
    // Subtle tactical gear / uniform rustle every sprint step or ~45% of walk steps
    if (mode === 'sprint' || Math.random() < 0.42) {
      const gearUrl = this.pickUrl('gear', SAMPLE_POOLS.gear);
      this.playBuffer(gearUrl, { gain: mode === 'sprint' ? 0.1 : 0.05, rate: 0.92 + Math.random() * 0.18 });
    }
  }

  public playJump(surface: SurfaceType): void {
    if (!this.canPlay('jump', 180)) return;
    this.playBuffer('./audio/foley/player_effort.ogg', { gain: 0.16, rate: 0.95 + Math.random() * 0.12 });
    this.playBuffer(this.pickUrl('gear', SAMPLE_POOLS.gear), { gain: 0.14, rate: 1.08 });
    this.playFootstep(surface, 'sprint');
  }

  public playLand(surface: SurfaceType, impactSpeed: number): void {
    if (!this.canPlay('land', 150)) return;
    const intensity = Math.max(0.25, Math.min(1, impactSpeed / 12));
    const bank = SAMPLE_POOLS.footsteps[surface] ?? SAMPLE_POOLS.footsteps.concrete;
    this.playBuffer(bank.land[0], { gain: 0.38 * intensity, rate: 0.92 + Math.random() * 0.14 });
    this.playBuffer(this.pickUrl('gear', SAMPLE_POOLS.gear), { gain: 0.16 * intensity, rate: 0.88 });
  }

  public playSlideWhoosh(): void {
    if (!this.canPlay('slide', 260)) return;
    if (!this.playBuffer('./audio/foley/slide_whoosh.ogg', { gain: 0.3, rate: 0.88 })) {
      this.playNoiseBurst(0.32, 480, 0.18);
    }
    this.playBuffer('./audio/foley/cloth_1.ogg', { gain: 0.24, rate: 0.8 });
  }

  public playBreathing(exhausted: boolean): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const now = performance.now();
    const interval = exhausted ? 980 : 2100;
    if (now - this.lastBreathAt < interval) return;
    this.lastBreathAt = now;

    // Organic filtered inhale + exhale airflow (never cheesy synth beeps)
    const ac = this.ctx;
    const t = ac.currentTime;
    const makeBreath = (start: number, dur: number, freq: number, peak: number): void => {
      const src = ac.createBufferSource();
      src.buffer = this.noiseBuffer!;
      const bp = ac.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(freq, start);
      bp.frequency.linearRampToValueAtTime(freq * 0.65, start + dur);
      bp.Q.value = 2.4;
      const g = ac.createGain();
      g.gain.setValueAtTime(0.001, start);
      g.gain.linearRampToValueAtTime(peak, start + dur * 0.35);
      g.gain.exponentialRampToValueAtTime(0.001, start + dur);
      src.connect(bp).connect(g).connect(this.sfxGain!);
      src.start(start, Math.random() * 0.8, dur + 0.05);
    };
    const vol = exhausted ? 0.12 : 0.04;
    makeBreath(t, exhausted ? 0.32 : 0.55, exhausted ? 540 : 410, vol);
    makeBreath(t + (exhausted ? 0.38 : 0.7), exhausted ? 0.42 : 0.68, exhausted ? 400 : 320, vol * 0.85);
  }

  public playHeartbeat(): void {
    if (!this.canPlay('heartbeat', 600)) return;
    this.playSubThump(52, 0.14, 0.22);
    window.setTimeout(() => this.playSubThump(46, 0.18, 0.18), 185);
  }

  public playPlayerDamage(): void {
    if (!this.canPlay('pDmg', 160)) return;
    this.playSubThump(68, 0.18, 0.34);
    this.playBuffer(this.pickUrl('flesh', SAMPLE_POOLS.flesh), { gain: 0.34, rate: 0.9 + Math.random() * 0.15 });
    this.playBuffer(this.pickUrl('pHurt', SAMPLE_POOLS.playerHurt), { gain: 0.36, rate: 0.94 + Math.random() * 0.1 });
  }

  // ==================== WEAPONS & COMBAT ====================

  public getWeaponProfile(weaponId: WeaponId): WeaponAudioProfile {
    return WEAPON_AUDIO_PROFILES[weaponId] ?? WEAPON_AUDIO_PROFILES.ironhand;
  }

  public playGunshot(weaponId: WeaponId, upgraded: boolean, surface: SurfaceType = 'concrete'): void {
    if (!this.ctx || !this.sfxGain) return;
    const p = this.getWeaponProfile(weaponId);
    const rateJitter = 1 + (Math.random() * 2 - 1) * p.pitchJitter;
    const primaryUrl = this.pickUrl(`fire_${weaponId}`, p.fireSamples);

    // Distance/environment brightness & dynamic range ceiling (indoor bunker tighter + concrete slapback, outdoor open air!)
    const indoor = this.isIndoor;
    const filterHz = indoor ? Math.min(9200, p.nearFilterHz * 0.92) : Math.min(16500, p.nearFilterHz * 1.18);
    const safeGain = Math.min(0.76, p.fireGain * (upgraded ? 1.05 : 1.0));

    const played = this.playBuffer(primaryUrl, {
      gain: safeGain,
      rate: rateJitter * (upgraded ? 1.04 : 1.0),
      filterHz,
    });

    // Subtle acoustic slapback reflection indoors vs distant open-air boom outdoors
    window.setTimeout(() => {
      if (this.disposed || this.isPaused || !this.ctx || !this.sfxGain) return;
      if (indoor) {
        this.playBuffer(primaryUrl, {
          gain: safeGain * 0.11,
          rate: rateJitter * 0.94,
          filterHz: 2500,
        });
      } else {
        this.playNoiseBurst(0.22, 680, safeGain * 0.07);
      }
    }, indoor ? 58 : 115);

    if (p.layerSample) {
      this.playBuffer(p.layerSample, {
        gain: (p.layerGain ?? 0.35) * (upgraded ? 1.06 : 1.0),
        rate: rateJitter * (upgraded ? 1.08 : 1.0),
        offset: p.layerOffset,
        duration: p.layerDuration,
        filterHz: filterHz * 0.92,
      });
    }

    // Punchy low-end chest thump underneath the real recording
    this.playSubThump(p.subFreq * rateJitter, p.subDecay, p.subGain * (upgraded ? 1.1 : 1.0));

    // Subtle Pack-a-Punch harmonic resonance (grounded, NOT obnoxious arcade pew!)
    if (upgraded) {
      this.playPapShimmer(weaponId === 'solaris' ? 680 : 520, 0.14);
    }

    // Fallback synth if sample still loading
    if (!played) {
      this.playNoiseBurst(p.fallbackDur, filterHz * 0.3, p.fireGain * 0.65);
      this.playSubThump(p.fallbackPitch * rateJitter, p.fallbackDur * 0.7, p.subGain);
    }

    // Delayed surface-matched spent shell casing bounce!
    if (p.ejectsCasing && p.casingDelayMs > 0) {
      window.setTimeout(() => {
        if (this.disposed || this.isPaused) return;
        const shellPool = SAMPLE_POOLS.shells[surface] ?? SAMPLE_POOLS.shells.concrete;
        this.playBuffer(this.pickUrl(`shell_${surface}`, shellPool), {
          gain: 0.13,
          rate: 0.92 + Math.random() * 0.18,
          filterHz: 7500,
        });
      }, p.casingDelayMs + Math.random() * 90);
    }
  }

  public playDryFire(weaponId: WeaponId = 'ironhand'): void {
    if (!this.canPlay('dryFire', 120)) return;
    const p = this.getWeaponProfile(weaponId);
    if (!this.playBuffer(p.dryClickSample, { gain: 0.42, rate: 1.0 + (Math.random() - 0.5) * 0.08 })) {
      this.playNoiseBurst(0.03, 1800, 0.12);
    }
  }

  public playReload(stage: 'out' | 'in' | 'rack', weaponId: WeaponId = 'ironhand'): void {
    if (!this.ctx || !this.sfxGain) return;
    const p = this.getWeaponProfile(weaponId);
    if (stage === 'out') {
      if (p.reloadSample) {
        this.playBuffer(p.reloadSample, { gain: (p.reloadGain ?? 0.65) * 0.7, rate: 0.96 });
      } else {
        this.playBuffer(p.mechSample, { gain: p.mechGain * 0.8, rate: 0.9 });
      }
      this.playBuffer(this.pickUrl('gear', SAMPLE_POOLS.gear), { gain: 0.14, rate: 0.95 });
    } else if (stage === 'in') {
      this.playBuffer(p.mechSample, { gain: p.mechGain, rate: 1.04 });
      window.setTimeout(() => {
        if (!this.disposed) this.playBuffer('./audio/weapons/mech_lock_2.ogg', { gain: 0.28, rate: 1.1 });
      }, 75);
    } else {
      this.playBuffer(p.mechSample, { gain: p.mechGain * 1.12, rate: 0.98 });
    }
  }

  public playWeaponSwitch(weaponId: WeaponId): void {
    if (!this.canPlay('switch', 120)) return;
    const p = this.getWeaponProfile(weaponId);
    this.playBuffer(this.pickUrl('gear', SAMPLE_POOLS.gear), { gain: 0.22, rate: 1.05 });
    window.setTimeout(() => {
      if (!this.disposed) this.playBuffer(p.mechSample, { gain: p.mechGain * 0.65, rate: 1.08 });
    }, 60);
  }

  public playHitmarker(headshot: boolean, kill: boolean): void {
    if (headshot) {
      this.playBuffer(this.pickUrl('headshot', SAMPLE_POOLS.headshot), { gain: kill ? 0.56 : 0.44, rate: 0.96 + Math.random() * 0.1 });
      this.playSubThump(165, 0.055, 0.18);
    } else {
      this.playBuffer(this.pickUrl('flesh', SAMPLE_POOLS.flesh), { gain: kill ? 0.36 : 0.24, rate: 0.9 + Math.random() * 0.2 });
      if (kill) this.playBuffer('./audio/impacts/bone_break_1.ogg', { gain: 0.32, rate: 0.95 + Math.random() * 0.14 });
    }
  }

  public playBulletImpact(surface: SurfaceType, pos: { x: number; y: number; z: number }): void {
    if (!this.canPlay(`bImp_${surface}`, 45)) return;
    if (surface === 'metal') {
      this.playBuffer(this.pickUrl('bMetal', SAMPLE_POOLS.bulletMetal), {
        gain: 0.24,
        rate: 0.9 + Math.random() * 0.25,
        pos,
        refDist: 5,
        maxDist: 36,
      });
    } else if (surface === 'wood') {
      this.playBuffer('./audio/impacts/wood_break.ogg', { gain: 0.18, rate: 1.25 + Math.random() * 0.25, pos, refDist: 4, maxDist: 28 });
    } else if (surface === 'dirt') {
      this.playBuffer('./audio/foley/land_dirt.ogg', { gain: 0.16, rate: 1.18 + Math.random() * 0.2, filterHz: 2200, pos, refDist: 4, maxDist: 24 });
    } else {
      this.playBuffer('./audio/impacts/shell_concrete_1.ogg', { gain: 0.17, rate: 0.72 + Math.random() * 0.2, filterHz: 4200, pos, refDist: 4, maxDist: 26 });
    }
  }

  public playKnifeSwing(hit: boolean): void {
    if (!this.canPlay('knife', 160)) return;
    this.playBuffer('./audio/weapons/knife_swing_1.ogg', { gain: hit ? 0.38 : 0.28, rate: 0.92 + Math.random() * 0.16 });
    if (hit) {
      this.playBuffer(this.pickUrl('flesh', SAMPLE_POOLS.flesh), { gain: 0.48, rate: 0.88 + Math.random() * 0.18 });
      this.playBuffer('./audio/impacts/bone_break_1.ogg', { gain: 0.34, rate: 1.0 });
    } else if (Math.random() < 0.3) {
      this.playBuffer('./audio/weapons/knife_draw.ogg', { gain: 0.14, rate: 1.05 });
    }
  }

  public playGrenadeThrow(): void {
    this.playBuffer('./audio/weapons/grenade_throw.ogg', { gain: 0.48, rate: 0.96 + Math.random() * 0.08 });
    this.playBuffer(this.pickUrl('gear', SAMPLE_POOLS.gear), { gain: 0.18, rate: 1.1 });
  }

  public playGrenadeBounce(pos: { x: number; y: number; z: number }, speedRatio = 0.7): void {
    if (!this.canPlay('gBounce', 110)) return;
    this.playBuffer('./audio/impacts/grenade_bounce.ogg', {
      gain: Math.max(0.08, Math.min(0.42, 0.38 * speedRatio)),
      rate: 0.95 + Math.random() * 0.18,
      pos,
      refDist: 5,
      maxDist: 32,
    });
  }

  public playExplosion(distance = 0, pos?: { x: number; y: number; z: number }): void {
    if (!this.ctx || !this.sfxGain) return;
    const atten = Math.max(0.22, 1 - distance / 52);
    const farHz = Math.max(650, 14000 - distance * 280);
    if (
      !this.playBuffer('./audio/impacts/explosion.ogg', {
        gain: 0.78 * atten,
        rate: 0.88 + Math.random() * 0.16,
        filterHz: farHz,
        pos,
        refDist: 10,
        maxDist: 75,
      })
    ) {
      this.playNoiseBurst(0.85, 620, 0.48 * atten);
    }
    this.playBuffer('./audio/impacts/flashbang_boom.ogg', { gain: 0.28 * atten, rate: 0.72, filterHz: farHz * 0.7 });
    this.playSubThump(48, 0.52, 0.42 * atten);
  }

  // ==================== ZOMBIE ARCHETYPE 3D AUDIO ====================

  private logCreatureAudio(kind: string, archetype: ZombieArchetype, pos: { x: number; y: number; z: number } | undefined, rate: number, gain: number): void {
    if (typeof window === 'undefined' || !/^(localhost|127\.0\.0\.1)$/.test(window.location.hostname)) return;
    const w = window as unknown as { __NZ_AUDIO_LOG__?: { t: number; kind: string; archetype: string; rate: number; gain: number; pos?: { x: number; y: number; z: number } }[] };
    if (!w.__NZ_AUDIO_LOG__) w.__NZ_AUDIO_LOG__ = [];
    if (w.__NZ_AUDIO_LOG__.length > 120) w.__NZ_AUDIO_LOG__.shift();
    w.__NZ_AUDIO_LOG__.push({ t: Math.round(performance.now()), kind, archetype, rate: Math.round(rate * 100) / 100, gain: Math.round(gain * 100) / 100, pos });
  }

  public playZombieGroan(
    distance: number,
    _pan: number,
    isHound = false,
    archetype: ZombieArchetype = isHound ? 'hound' : 'walker',
    pos?: { x: number; y: number; z: number },
    occluded = false
  ): void {
    if (!this.ctx || !this.sfxGain) return;
    const vp = CREATURE_VOCAL_PROFILES[archetype] ?? CREATURE_VOCAL_PROFILES.walker;
    if (!this.canPlay(`zGroan_${archetype}`, vp.groanCooldownMs)) return;
    if (distance > 30) return;

    const bank = SAMPLE_POOLS.zombie[archetype] ?? SAMPLE_POOLS.zombie.walker;
    const url = distance > 14 && archetype === 'walker' ? './audio/zombies/distant_groan.ogg' : this.pickUrl(`z_${archetype}_g`, bank.groan);
    const rateBase = vp.pitchBase;
    // Close-range vocal detail boost & organic pitch variation
    const closeBoost = distance < vp.closePresenceDist ? 1.24 : distance > 18 ? 0.78 : 1.0;
    const g = (archetype === 'brute' ? 0.42 : archetype === 'hound' ? 0.36 : 0.28) * closeBoost;
    const r = rateBase + (Math.random() - 0.5) * vp.pitchSpread;
    this.logCreatureAudio('groan', archetype, pos, r, g);
    this.playBuffer(url, {
      gain: g,
      rate: r,
      pos,
      refDist: isHound ? 5.5 : 5,
      maxDist: 32,
      occluded,
      isZombie: true,
    });
  }

  public playZombieHurt(archetype: ZombieArchetype, pos: { x: number; y: number; z: number }, occluded = false): void {
    if (!this.canPlay(`zHurt_${archetype}`, 220)) return;
    const bank = SAMPLE_POOLS.zombie[archetype] ?? SAMPLE_POOLS.zombie.walker;
    const r = (archetype === 'brute' ? 0.78 : 1.0) + (Math.random() - 0.5) * 0.14;
    const g = archetype === 'brute' ? 0.38 : 0.26;
    this.logCreatureAudio('hurt', archetype, pos, r, g);
    this.playBuffer(this.pickUrl(`z_${archetype}_h`, bank.hurt), {
      gain: g,
      rate: r,
      pos,
      refDist: 4.5,
      maxDist: 26,
      occluded,
      isZombie: true,
    });
  }

  public playZombieDeath(archetype: ZombieArchetype, pos: { x: number; y: number; z: number }): void {
    const isHound = archetype === 'hound';
    if (!this.canPlay(`zDeath_${archetype}`, isHound ? 220 : 140)) return;
    const bank = SAMPLE_POOLS.zombie[archetype] ?? SAMPLE_POOLS.zombie.walker;
    const r = (archetype === 'brute' ? 0.78 : isHound ? 0.98 : 1.0) + (Math.random() - 0.5) * 0.12;
    const g = archetype === 'brute' ? 0.48 : isHound ? 0.44 : 0.34;
    this.logCreatureAudio('death', archetype, pos, r, g);
    this.playBuffer(this.pickUrl(`z_${archetype}_d`, bank.death), {
      gain: g,
      rate: r,
      pos,
      refDist: isHound ? 5.5 : 5,
      maxDist: isHound ? 32 : 28,
      isZombie: true,
    });
    // Heavy body thud delayed slightly to match collapse!
    window.setTimeout(() => {
      if (this.disposed) return;
      this.playBuffer('./audio/foley/land_dirt.ogg', {
        gain: archetype === 'brute' ? 0.36 : isHound ? 0.16 : 0.18,
        rate: isHound ? 0.92 : 0.78,
        pos,
        refDist: 4,
        maxDist: 20,
      });
    }, archetype === 'brute' ? 520 : isHound ? 260 : 380);
  }

  public playZombieAttack(archetype: ZombieArchetype, pos: { x: number; y: number; z: number }): void {
    if (!this.canPlay(`zAtk_${archetype}`, archetype === 'hound' ? 210 : 260)) return;
    const bank = SAMPLE_POOLS.zombie[archetype] ?? SAMPLE_POOLS.zombie.walker;
    const rate = archetype === 'brute' ? 0.72 : archetype === 'hound' ? 0.86 : archetype === 'crawler' ? 0.94 : 1.12;
    const r = rate + (Math.random() - 0.5) * 0.14;
    const g = archetype === 'hound' ? 0.45 : archetype === 'brute' ? 0.44 : 0.39;
    this.logCreatureAudio('attack', archetype, pos, r, g);
    this.playBuffer(this.pickUrl(`z_${archetype}_a`, bank.hurt), {
      gain: g,
      rate: r,
      pos,
      refDist: 3.8,
      maxDist: 20,
      isZombie: true,
    });
  }

  public playZombieVaultLand(pos: { x: number; y: number; z: number }, isBrute = false): void {
    if (!this.canPlay('zVault', 180)) return;
    this.playBuffer('./audio/foley/land_concrete.ogg', {
      gain: isBrute ? 0.46 : 0.28,
      rate: isBrute ? 0.76 : 0.96 + Math.random() * 0.12,
      pos,
      refDist: 5,
      maxDist: 24,
    });
  }

  // ==================== WORLD INTERACTIONS & EVENTS ====================

  public playBoardEvent(repair: boolean, pos?: { x: number; y: number; z: number }): void {
    if (repair) {
      this.playBuffer('./audio/impacts/wood_break.ogg', { gain: 0.32, rate: 1.15, pos, refDist: 4, maxDist: 20 });
      window.setTimeout(() => {
        if (!this.disposed) this.playBuffer('./audio/weapons/mech_lock_2.ogg', { gain: 0.28, rate: 1.25 });
      }, 90);
    } else {
      this.playBuffer('./audio/impacts/wood_break.ogg', { gain: 0.44, rate: 0.88 + Math.random() * 0.14, pos, refDist: 5, maxDist: 28 });
    }
  }

  public playDoorOpen(kind: 'blast' | 'debris' = 'blast', pos?: { x: number; y: number; z: number }): void {
    if (kind === 'blast') {
      this.playBuffer('./audio/foley/blast_door_open.ogg', { gain: 0.62, rate: 0.92, pos, refDist: 7, maxDist: 38 });
    } else {
      this.playBuffer('./audio/impacts/wood_break.ogg', { gain: 0.56, rate: 0.76, pos, refDist: 7, maxDist: 36 });
      window.setTimeout(() => {
        if (!this.disposed) this.playBuffer('./audio/ambience/wood_creak.ogg', { gain: 0.34, rate: 0.9 });
      }, 140);
    }
  }

  public playMysteryBoxOpen(pos?: { x: number; y: number; z: number }): void {
    this.playBuffer('./audio/foley/box_open.ogg', { gain: 0.48, pos, refDist: 5, maxDist: 24 });
    this.playBuffer('./audio/weapons/mech_lock_1.ogg', { gain: 0.3, rate: 1.05 });
  }

  public playPackAPunch(pos?: { x: number; y: number; z: number }): void {
    this.playBuffer('./audio/impacts/pap_forge.ogg', { gain: 0.62, rate: 0.95, pos, refDist: 6, maxDist: 30 });
    window.setTimeout(() => {
      if (!this.disposed) this.playBuffer('./audio/impacts/pap_forge.ogg', { gain: 0.48, rate: 1.12 });
    }, 180);
  }

  public playPurchase(): void {
    this.playBuffer('./audio/weapons/mech_lock_1.ogg', { gain: 0.36, rate: 1.06, bus: 'sfx' });
    this.playBuffer('./audio/ui/ui_confirm.ogg', { gain: 0.24, bus: 'ui' });
  }

  public playErrorBuzz(): void {
    if (!this.canPlay('err', 180)) return;
    this.playBuffer('./audio/ui/ui_error.ogg', { gain: 0.36, bus: 'ui' });
  }

  public playPowerOn(): void {
    this.playBuffer('./audio/foley/power_lever.ogg', { gain: 0.65, rate: 0.88 });
    this.playBuffer('./audio/foley/elec_box.ogg', { gain: 0.42, rate: 0.94 });
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(48, now);
    osc.frequency.exponentialRampToValueAtTime(220, now + 1.3);
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 540;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.18, now + 0.45);
    g.gain.exponentialRampToValueAtTime(0.001, now + 1.7);
    osc.connect(lp).connect(g).connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 1.75);
    this.setEnvironment(this.isIndoor, true);
  }

  public playPowerUp(): void {
    this.playBuffer('./audio/ambience/creepy_impact.ogg', { gain: 0.38, rate: 1.25 });
    this.playBuffer('./audio/ui/ui_confirm.ogg', { gain: 0.32, rate: 0.92, bus: 'ui' });
  }

  public playRoundChange(isHoundRound: boolean): void {
    if (!this.playBuffer('./audio/ambience/round_drone.ogg', { gain: isHoundRound ? 0.42 : 0.32, rate: isHoundRound ? 0.82 : 1.0, bus: 'music' })) {
      this.playSubThump(isHoundRound ? 65 : 73, 1.4, 0.28);
    }
    if (isHoundRound) {
      window.setTimeout(() => this.playBuffer('./audio/zombies/hound_bark_1.ogg', { gain: 0.34, rate: 0.82 }), 650);
    }
  }

  public playGameOver(): void {
    this.playBuffer('./audio/foley/player_death.ogg', { gain: 0.5 });
    this.playBuffer('./audio/ambience/gameover_sting.ogg', { gain: 0.48, bus: 'music' });
    window.setTimeout(() => {
      if (!this.disposed) this.playBuffer('./audio/ambience/gameover_chord.ogg', { gain: 0.36, bus: 'music' });
    }, 320);
  }

  public playMenuClick(kind: 'confirm' | 'back' = 'confirm'): void {
    const url = kind === 'back' ? './audio/ui/ui_back.ogg' : './audio/ui/ui_confirm.ogg';
    this.playBuffer(url, { gain: 0.28, bus: 'ui' });
  }

  // ==================== LOW-LEVEL SYNTHESIS LAYERS ====================

  private playSubThump(freq: number, dur: number, vol: number): void {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(24, freq * 0.42), now + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(g).connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  private playPapShimmer(freq: number, dur: number): void {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.65, now + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.065, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(g).connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  private playNoiseBurst(dur: number, filterHz: number, vol: number): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(filterHz, now);
    lp.frequency.exponentialRampToValueAtTime(180, now + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(lp).connect(g).connect(this.sfxGain);
    src.start(now, Math.random() * 0.6, dur + 0.03);
  }

  public dispose(): void {
    this.disposed = true;
    if (this.envEventTimer !== null) {
      window.clearTimeout(this.envEventTimer);
      this.envEventTimer = null;
    }
    for (const n of this.ambientNodes) {
      try {
        (n as AudioScheduledSourceNode).stop();
      } catch {
        // ignore already-stopped nodes
      }
    }
    this.ambientNodes = [];
    this.sewerDripGain = null;
    this.sewerDripPanner = null;
    this.cryoHumGain = null;
    this.cryoHumPanner = null;
    this.proceduralDrone?.dispose();
    this.proceduralDrone = null;
    this.resonancePool = [];
    this.resonanceScene = null;
    this.buffers.clear();
    this.ctx?.close().catch(() => {});
    this.ctx = null;
  }
}
