import type ResonanceAudio from 'resonance-audio';
import type { ResonanceSource } from 'resonance-audio';
import type { WeaponId, ZombieArchetype } from '../game/types';
import { ProceduralDrone } from './ProceduralDrone';
import { WEAPON_AUDIO_PROFILES, type WeaponAudioProfile } from './WeaponAudioProfiles';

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
  private darkFogDroneGain: GainNode | null = null;
  private darkFogWindGain: GainNode | null = null;
  private darkFogActive = false;
  private proceduralDrone: ProceduralDrone | null = null;
  private droneDreadLevel = 0;
  // Lazy-loaded Google Resonance Audio (Apache-2.0) binaural room + pooled sources
  private resonanceScene: ResonanceAudio | null = null;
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
  private ambienceVol = 0.52;
  private uiVol = 0.65;
  private musicVol = 0.45;
  private muted = false;
  private isPaused = false;
  private tabHidden = false;
  private silenceDuck = 0;
  private powerOn = false;
  private isIndoor = true;
  private envInitialized = false;
  private lastListenerX = Number.NaN;
  private lastListenerY = Number.NaN;
  private lastListenerZ = Number.NaN;
  private lastListenerYaw = Number.NaN;
  private lastListenerPitch = Number.NaN;
  private lastListenerAt = 0;

  // Concurrency, cooldowns & non-repeating take tracking
  private activeVoices = 0;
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

      // Master limiter/compressor prevents clipping even during intense hordes + explosions
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -8;
      comp.knee.value = 14;
      comp.ratio.value = 8;
      comp.attack.value = 0.002;
      comp.release.value = 0.12;

      this.pauseFilter = this.ctx.createBiquadFilter();
      this.pauseFilter.type = 'lowpass';
      this.pauseFilter.frequency.value = 20000;
      this.pauseFilter.Q.value = 0.5;

      this.masterGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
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
      this.ambienceGain.connect(this.pauseFilter);
      this.musicGain.connect(this.pauseFilter);
      this.pauseFilter.connect(this.masterGain);
      // UI stays crisp even when game is paused!
      this.uiGain.connect(this.masterGain);
      this.masterGain.connect(comp).connect(this.ctx.destination);

      this.noiseBuffer = this.createNoiseBuffer(2.0);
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
    const silMult = Math.max(0.18, 1.0 - this.silenceDuck * 0.82);
    this.ambienceGain.gain.setTargetAtTime(this.ambienceVol * (this.isPaused ? 0.45 : silMult), now, 0.14);
    this.musicGain.gain.setTargetAtTime(this.musicVol * (this.isPaused ? 0.45 : silMult), now, 0.14);
    this.uiGain.gain.setTargetAtTime(this.uiVol, now, 0.02);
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
      resGain.gain.value = 1.0;
      scene.output.connect(resGain).connect(this.pauseFilter);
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
    // Load weapon & footstep banks first so core combat feels real within milliseconds!
    const priority = ALL_PRELOAD_URLS.filter((u) => u.includes('/weapons/') || u.includes('/foley/step_'));
    const rest = ALL_PRELOAD_URLS.filter((u) => !priority.includes(u));
    await Promise.allSettled(priority.map((u) => this.loadSample(u)));
    if (this.disposed) return;
    await Promise.allSettled(rest.map((u) => this.loadSample(u)));
    // Start looping real studio ambience beds once decoded!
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
      // Stronger frequency-dependent door/wall occlusion so locked-room zombies sound truly muffled!
      if (opts.occluded) hz = Math.min(hz, 620);
      filt.frequency.value = hz;
      filt.Q.value = opts.occluded ? 0.9 : 0.7;
      head.connect(filt);
      head = filt;
    }

    head.connect(gainNode);
    head = gainNode;

    // Route spatialized zombie/environmental dread voices through Resonance Audio FOA room engine
    if (opts.pos && (opts.isZombie || opts.bus === 'ambience') && this.resonancePool.length > 0 && !opts.loop) {
      const rSrc = this.resonancePool[this.resonanceCursor % this.resonancePool.length];
      this.resonanceCursor++;
      rSrc.setMinDistance(Math.max(1, (opts.refDist ?? 4.5) * 0.7));
      rSrc.setMaxDistance(opts.maxDist ?? 36);
      rSrc.setPosition(opts.pos.x, opts.pos.y, opts.pos.z);
      gainNode.gain.value = Math.max(0, Math.min(1.8, (opts.gain ?? 0.6) * (opts.occluded ? 0.72 : 1.05)));
      head.connect(rSrc.input);
    } else {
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
              : this.sfxGain;
      if (!dest) return null;
      head.connect(dest);
    }

    if (!opts.loop) {
      this.activeVoices++;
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
    if (!this.ctx || zoneId === this.lastZoneAcousticId) return;
    this.lastZoneAcousticId = zoneId;
    const isOutdoor = zoneId === 'yard' || zoneId === 'switchyard';
    if (this.resonanceScene) {
      const dims =
        zoneId === 'boxcar'
          ? { width: 7.8, height: 2.8, depth: 2.8 }
          : zoneId === 'ward'
            ? { width: 7.3, height: 4.8, depth: 6.1 }
            : zoneId === 'admin'
              ? { width: 7.3, height: 4.8, depth: 6.1 }
              : zoneId === 'tunnel'
                ? { width: 4.9, height: 3.4, depth: 11.5 }
                : zoneId === 'chamber'
                  ? { width: 6.5, height: 4.6, depth: 5.5 }
                  : zoneId === 'power'
                    ? { width: 8.4, height: 5.2, depth: 5.4 }
                    : isOutdoor
                      ? { width: 42, height: 18, depth: 26 }
                      : { width: 23, height: 5.4, depth: 13.3 };
      const mat =
        zoneId === 'boxcar' || zoneId === 'tunnel'
          ? { left: 'metal', right: 'metal', front: 'metal', back: 'metal', down: 'wood-panel', up: 'metal' }
          : zoneId === 'ward'
            ? { left: 'ceramic-tile', right: 'ceramic-tile', front: 'glass-thin', back: 'brick-bare', down: 'linoleum-on-concrete', up: 'concrete-block-coarse' }
            : zoneId === 'admin'
              ? { left: 'plaster-smooth', right: 'plaster-smooth', front: 'glass-thin', back: 'brick-bare', down: 'linoleum-on-concrete', up: 'acoustic-ceiling-tiles' }
              : isOutdoor
                ? { left: 'transparent', right: 'transparent', front: 'brick-bare', back: 'transparent', down: 'gravel', up: 'transparent' }
                : { left: 'concrete-block-coarse', right: 'concrete-block-coarse', front: 'brick-bare', back: 'brick-bare', down: 'concrete-block-coarse', up: 'metal' };
      try {
        this.resonanceScene.setRoomProperties(dims, mat as unknown as Parameters<ResonanceAudio['setRoomProperties']>[1]);
      } catch {
        // Ignore if Resonance room props unavailable
      }
    }
    const now = this.ctx.currentTime;
    if (this.bunkerWetGain && this.outdoorWetGain) {
      const bw =
        zoneId === 'boxcar' ? 0.36 : zoneId === 'tunnel' ? 0.34 : zoneId === 'chamber' ? 0.32 : isOutdoor ? 0.06 : 0.26;
      const ow = isOutdoor ? 0.28 : 0.04;
      this.bunkerWetGain.gain.setTargetAtTime(bw, now, 0.35);
      this.outdoorWetGain.gain.setTargetAtTime(ow, now, 0.35);
    }
  }

  /** Heavy metallic thud and hydraulic rattle against a sealed blast door. */
  public playDoorPressure(pos: { x: number; y: number; z: number }): void {
    if (!this.ctx || !this.sfxGain || this.tabHidden || this.isPaused) return;
    if (!this.canPlay('doorPress', 1800)) return;
    this.playBuffer('./audio/ambience/creepy_impact.ogg', { gain: 0.42, rate: 0.72 + Math.random() * 0.14, pos, refDist: 3.5, maxDist: 28, filterHz: 950 });
    this.playBuffer('./audio/ambience/metal_creak.ogg', { gain: 0.28, rate: 0.85, pos, refDist: 3.0, maxDist: 24, filterHz: 1800 });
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

    // Distance/environment brightness (indoor bunker slightly tighter, outdoor courtyard wider air!)
    const filterHz = this.isIndoor ? p.nearFilterHz : Math.min(16000, p.nearFilterHz * 1.15);

    const played = this.playBuffer(primaryUrl, {
      gain: p.fireGain * (upgraded ? 1.08 : 1.0),
      rate: rateJitter * (upgraded ? 1.04 : 1.0),
      filterHz,
    });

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
    } else {
      this.playBuffer('./audio/impacts/shell_concrete_1.ogg', { gain: 0.16, rate: 0.72 + Math.random() * 0.2, pos, refDist: 4, maxDist: 26 });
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
        gain: 0.92 * atten,
        rate: 0.88 + Math.random() * 0.16,
        filterHz: farHz,
        pos,
        refDist: 10,
        maxDist: 75,
      })
    ) {
      this.playNoiseBurst(0.85, 620, 0.55 * atten);
    }
    this.playBuffer('./audio/impacts/flashbang_boom.ogg', { gain: 0.34 * atten, rate: 0.72, filterHz: farHz * 0.7 });
    this.playSubThump(48, 0.52, 0.56 * atten);
  }

  // ==================== ZOMBIE ARCHETYPE 3D AUDIO ====================

  public playZombieGroan(
    distance: number,
    _pan: number,
    isHound = false,
    archetype: ZombieArchetype = isHound ? 'hound' : 'walker',
    pos?: { x: number; y: number; z: number },
    occluded = false
  ): void {
    if (!this.ctx || !this.sfxGain) return;
    if (!this.canPlay(`zGroan_${archetype}`, isHound ? 450 : 650)) return;
    if (distance > 30) return;

    const bank = SAMPLE_POOLS.zombie[archetype] ?? SAMPLE_POOLS.zombie.walker;
    const url = distance > 14 && archetype === 'walker' ? './audio/zombies/distant_groan.ogg' : this.pickUrl(`z_${archetype}_g`, bank.groan);
    const rateBase = archetype === 'brute' ? 0.76 : archetype === 'bloated' ? 0.86 : archetype === 'runner' ? 1.12 : 1.0;
    this.playBuffer(url, {
      gain: archetype === 'brute' ? 0.42 : archetype === 'hound' ? 0.36 : 0.28,
      rate: rateBase + (Math.random() - 0.5) * 0.12,
      pos,
      refDist: 5,
      maxDist: 30,
      occluded,
      isZombie: true,
    });
  }

  public playZombieHurt(archetype: ZombieArchetype, pos: { x: number; y: number; z: number }, occluded = false): void {
    if (!this.canPlay(`zHurt_${archetype}`, 220)) return;
    const bank = SAMPLE_POOLS.zombie[archetype] ?? SAMPLE_POOLS.zombie.walker;
    this.playBuffer(this.pickUrl(`z_${archetype}_h`, bank.hurt), {
      gain: archetype === 'brute' ? 0.38 : 0.26,
      rate: (archetype === 'brute' ? 0.78 : 1.0) + (Math.random() - 0.5) * 0.14,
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
    this.playBuffer(this.pickUrl(`z_${archetype}_d`, bank.death), {
      gain: archetype === 'brute' ? 0.48 : isHound ? 0.44 : 0.34,
      rate: (archetype === 'brute' ? 0.78 : isHound ? 0.98 : 1.0) + (Math.random() - 0.5) * 0.12,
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
    if (!this.canPlay('zAtk', 260)) return;
    const bank = SAMPLE_POOLS.zombie[archetype] ?? SAMPLE_POOLS.zombie.walker;
    this.playBuffer(this.pickUrl(`z_${archetype}_a`, bank.hurt), {
      gain: 0.4,
      rate: (archetype === 'brute' ? 0.76 : 1.08) + (Math.random() - 0.5) * 0.1,
      pos,
      refDist: 3.5,
      maxDist: 18,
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
    this.proceduralDrone?.dispose();
    this.proceduralDrone = null;
    this.resonancePool = [];
    this.resonanceScene = null;
    this.buffers.clear();
    this.ctx?.close().catch(() => {});
    this.ctx = null;
  }
}
