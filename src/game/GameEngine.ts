import * as THREE from 'three';
import { SeparationBehavior, Vehicle, Vector3 as YukaVector3 } from 'yuka';
import { AudioEngine, type SurfaceType } from '../audio/AudioEngine';
import { RenderPipeline } from '../render/RenderPipeline';
import { bindHeightFogToObject, installHeightFogShaderPatch, updateHeightFogUniforms } from '../render/HeightFogShader';
import { updateOrganicUniforms } from '../render/OrganicShader';
import { computeCrawlerClingOffset, isEntityInPlayerGaze } from '../horror/NightmareEntities';
import { WatchingFacility } from '../horror/WatchingFacility';
import { batchStaticWorldMeshes, setSubtreeMatrixAutoSkip, type StaticBatchResult } from '../world/StaticBatcher';
import { LightningSystem } from '../render/LightningSystem';
import { TouchControls } from '../ui/TouchControls';
import {
  BASE_PLAYER_HEALTH,
  computeHoundStats,
  computeMaxActiveZombies,
  computeZombieHealth,
  computeZombiesInRound,
  computeZombieSpeed,
  DEFAULT_LEVEL_FOG_COLOR,
  DEFAULT_MEDKITS,
  DIFFICULTIES,
  getLevelFogDensity,
  GRENADE_COST,
  isFifthRoundFog,
  isZombieImmuneToTrap,
  JUG_PLAYER_HEALTH,
  MAX_GRENADES,
  MAX_MEDKITS,
  MEDKIT_COST,
  MYSTERY_BOX_COST,
  PACK_A_PUNCH_COST,
  PERKS,
  pickRandomBoxWeapon,
  PLAYER_CROUCH_HEIGHT,
  PLAYER_EYE_HEIGHT,
  PLAYER_RADIUS,
  WEAPONS,
} from './constants';
import { CoopManager, type CoopMessage } from '../net/CoopManager';
import {
  decodeArchetype,
  decodeZombieState,
  encodeArchetype,
  encodeZombieState,
  getSquadSpawnOffset,
  isSquadWiped,
  pickNearestAliveTarget,
  round2,
  shouldShowRemoteAvatar,
  type PlayerLifeState,
  type ZombieNetState,
} from '../net/CoopProtocol';
import type RAPIER_TYPES from '@dimforge/rapier3d-compat';
import { createRealisticGrenadeGroup, disposeGrenadeAssets } from './GrenadeModel';
import { HorrorDirector, type HorrorEventKind } from './HorrorDirector';
import { AutoQualityGovernor, computeBudgetPixelRatio, resolveEffectiveTier, type ResolvedTier } from './AutoQuality';
import { FramePacer } from './FramePacer';
import { shouldTickZombieMixer, updateZombieAnimController } from './ZombieAnimController';
import {
  classifyHitZone,
  computeDirectionalHitAngle,
  computeImpactReaction,
  computePlayerTraumaState,
  WEAPON_HANDLING,
  type HitZone,
} from './CombatFeel';
import { ParticleSystem } from './ParticleSystem';
import { PhysicsWorld } from './PhysicsWorld';
import { recordLeaderboardEntry } from './storage';
import type {
  AABB,
  GameHudState,
  GamePhase,
  GameSettings,
  HudPopup,
  InteractPrompt,
  MapId,
  PerkId,
  PowerUpType,
  WeaponId,
  WeaponInstance,
  ZombieArchetype,
} from './types';
import { buildWeaponModel, type BuiltWeaponModel } from './WeaponModels';
import { assetLibrary } from './AssetLibrary';
import { createZombieRig, markRigSkeletonsDirty, playZombieAnim, sampleVaultPose, setRigHitFlash, type ZombieRig } from './ZombieModels';
import { buildMap, type BuiltMap, type BuiltWindow } from '../world/MapBuilder';
import { MAPS, resolveSurfaceAt, type MapBlueprint } from '../world/MapData';
import { resolveZoneLighting } from '../world/ZoneLighting';
import { FlowFieldPathfinder, type FlowDirection } from '../world/Pathfinder';
import { TextureFactory } from '../world/TextureFactory';

interface ZombieEntity {
  id: number;
  archetype: ZombieArchetype;
  rig: ZombieRig;
  x: number;
  y: number;
  z: number;
  yaw: number;
  hp: number;
  maxHp: number;
  speed: number;
  curSpeed?: number;
  damage: number;
  state: 'approaching_window' | 'breaking_window' | 'vaulting' | 'chasing' | 'dying';
  windowRef: BuiltWindow | null;
  attackTimer: number;
  boardTimer: number;
  animPhase: number;
  hitFlash: number;
  deathTimer: number;
  deathSoundPlayed?: boolean;
  groanTimer: number;
  vaultProgress: number;
  vaultDuration: number;
  vaultStartX: number;
  vaultStartZ: number;
  vaultDustDone: boolean;
  vaultPitch: number;
  vaultRoll: number;
  vaultScaleY: number;
  vaultUndo: { bone: THREE.Object3D; dx: number; dy?: number; dz?: number }[];
  flankBias: number;
  knockVX: number;
  knockVZ: number;
  impactTimer?: number;
  impactDuration?: number;
  impactSpineX?: number;
  impactSpineZ?: number;
  impactHeadX?: number;
  impactHeadY?: number;
  staggerTimer?: number;
  collapsePitch?: number;
  collapseRoll?: number;
  collapseYawDelta?: number;
  lastHitZone?: HitZone;
  netTargetX?: number;
  netTargetY?: number;
  netTargetZ?: number;
  netTargetYaw?: number;
}

interface PowerUpEntity {
  id: number;
  type: PowerUpType;
  mesh: THREE.Group;
  x: number;
  y: number;
  z: number;
  life: number;
  phase: number;
}

const _opA = new THREE.Vector3();
const _opB = new THREE.Vector3();
const _opDir = new THREE.Vector3();
const _opTgt = new THREE.Vector3();
const _opQuatW = new THREE.Quaternion();
const _opQuatP = new THREE.Quaternion();
const _opDelta = new THREE.Quaternion();
const _opHandPos = new THREE.Vector3();

function aimOperatorBone(
  group: THREE.Object3D,
  bone: THREE.Object3D | null,
  child: THREE.Object3D | null,
  tx: number,
  ty: number,
  tz: number,
  blend = 1
): void {
  if (!bone || !child || !bone.parent) return;
  bone.getWorldPosition(_opA);
  child.getWorldPosition(_opB);
  _opDir.subVectors(_opB, _opA);
  if (_opDir.lengthSq() < 1e-6) return;
  _opDir.normalize();

  group.getWorldQuaternion(_opQuatW);
  _opTgt.set(tx, ty, tz).normalize().applyQuaternion(_opQuatW);

  _opDelta.setFromUnitVectors(_opDir, _opTgt);
  bone.getWorldQuaternion(_opQuatW);
  _opQuatW.premultiply(_opDelta);
  bone.parent.getWorldQuaternion(_opQuatP);
  _opQuatP.invert().multiply(_opQuatW);
  if (blend >= 0.999) bone.quaternion.copy(_opQuatP);
  else bone.quaternion.slerp(_opQuatP, blend);
  bone.updateMatrixWorld(true);
}

interface RemoteAvatarEntry {
  group: THREE.Group;
  tagMat: THREE.MeshBasicMaterial;
  targetX: number;
  targetY: number;
  targetZ: number;
  targetYaw: number;
  hp: number;
  weaponId: WeaponId;
  state: PlayerLifeState;
  lastSeen: number;
  isOperatorGlb: boolean;
  bodyRoot?: THREE.Object3D;
  bones?: import('./AssetLibrary').OperatorBones;
  mixer?: THREE.AnimationMixer;
  walkAction?: THREE.AnimationAction;
  runAction?: THREE.AnimationAction;
  activeLocomotion?: 'idle' | 'walk' | 'run';
  weaponMount?: THREE.Group;
  currentWeaponId?: WeaponId;
}

interface GrenadeEntity {
  mesh: THREE.Group;
  fuseSpark: THREE.Mesh;
  body: RAPIER_TYPES.RigidBody | null;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  fuse: number;
  lastBounceSound: number;
}

const POWERUP_COLORS: Record<PowerUpType, number> = {
  max_ammo: 0x22c55e,
  insta_kill: 0xef4444,
  double_points: 0xfbbf24,
  nuke: 0xfef08a,
  carpenter: 0x38bdf8,
};

const POWERUP_LABELS: Record<PowerUpType, string> = {
  max_ammo: 'MAX AMMO',
  insta_kill: 'INSTA-KILL',
  double_points: 'DOUBLE POINTS',
  nuke: 'TACTICAL NUKE',
  carpenter: 'CARPENTER',
};

export class GameEngine {
  private readonly container: HTMLElement;
  private readonly onHudUpdate: (state: GameHudState) => void;
  private readonly audio = new AudioEngine();
  private readonly texFactory = new TextureFactory();

  private renderer: THREE.WebGLRenderer;
  private pipeline!: RenderPipeline;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private weaponMount = new THREE.Group();
  private muzzleLight = new THREE.PointLight(0xffb347, 0, 9);
  private headlamp!: THREE.SpotLight;
  private extinctionActive = false;
  private extinctionStage: 'find_power' | 'survive' | 'escape' | 'won' = 'find_power';
  private extinctionHoldTimer = 90;
  private extinctionNextCue = 14;
  private mimicCueCooldown = 14;
  private ambientLight: THREE.AmbientLight | null = null;
  private hemiLight: THREE.HemisphereLight | null = null;
  private fogBlend = 0;
  private lightning!: LightningSystem;
  private lightningFlash = 0;
  private readonly horrorDirector = new HorrorDirector();
  private watchingFacility: WatchingFacility | null = null;
  private staticBatch: StaticBatchResult | null = null;
  private pooledMapLights: THREE.PointLight[] = [];
  private virtualMapLights: { light: THREE.PointLight; wx: number; wy: number; wz: number; score: number }[] = [];
  private readonly tmpLightPos = new THREE.Vector3();
  private dormantRig: ZombieRig | null = null;
  private dormantHeadBone: THREE.Object3D | null = null;
  private readonly dormantPos = { x: -3.2, z: -4.2, yaw: 0.48 };
  private roomVisits = new Map<string, number>();
  private visitedZones = new Set<string>(['bay']);
  private readonly tmpFrustum = new THREE.Frustum();
  private readonly tmpProjMat = new THREE.Matrix4();
  private readonly tmpVisVec = new THREE.Vector3();
  private readonly tmpSphere = new THREE.Sphere(new THREE.Vector3(), 1.65);
  private lastZoneId = 'bay';
  private lastYaw = 0;
  private lookStillSec = 0;
  private peripheralAnchor = { x: 0, z: 0, ry: 0, backX: 0, backZ: 0, active: false };
  private apparitionRig: ZombieRig | null = null;
  private apparitionSlots = [
    { x: 0, z: 13.6, ry: Math.PI },         // Outside South breach window
    { x: -13.6, z: 2.0, ry: Math.PI / 2 },  // Outside West breach window
    { x: 13.6, z: 2.0, ry: -Math.PI / 2 },  // Outside East breach window
    { x: 0.1, z: -15.35, ry: 0 },           // Standing eerily inside open Containment Boxcar doorway!
    { x: -27.0, z: -14.2, ry: Math.PI },    // Lurking inside crimson-lit Cistern Basin dead-end
    { x: 27.0, z: -30.5, ry: 0 },           // Looming behind Bio-Containment 04 cryo pod
  ];
  private devFlashlightEnabled = true;
  private devEnemyFree = false;
  private lastZoneLightId = '';
  private readonly tmpZoneCol = new THREE.Color();
  private readonly tmpZoneSky = new THREE.Color();
  private readonly tmpZoneGnd = new THREE.Color();
  private readonly tmpZoneFlash = new THREE.Color();
  private devGodMode = false;
  private devSilenceOverride: number | null = null;
  private devFreezeEnemies = false;
  private devFogEnabled = true;
  private devNeutralLight = false;
  private devFrameCount = 0;
  private readonly autoQuality = new AutoQualityGovernor();
  private effectiveTier: ResolvedTier = 'medium';
  private readonly framePacer = new FramePacer();
  private touchInteractHeld = false;
  private shadowUpdateAccum = 0;
  private webglLost = false;
  private contextLostEl: HTMLDivElement | null = null;
  private powerSeqActive = false;
  private powerSeqTimer = 0;
  private powerSeqStage = 0;
  private timeSinceCombatSec = 6;
  private glitchPulse = 0;
  private groundFogGroup = new THREE.Group();
  private groundFogSheets: { mesh: THREE.Mesh; baseX: number; baseZ: number; phase: number; speed: number; rotSpeed: number }[] = [];
  private groundFogMat: THREE.MeshBasicMaterial | null = null;
  private groundFogTex: THREE.CanvasTexture | null = null;
  private particles!: ParticleSystem;
  private physics!: PhysicsWorld;
  private coop!: CoopManager;
  private remoteAvatars = new Map<string, RemoteAvatarEntry>();
  private coopPoseAccum = 0;
  private zsnapAccum = 0;
  private zsnapSeq = 0;
  private lastZSnapSeq = 0;
  private nextPowerUpId = 1;
  private downed = false;
  private bleedoutTimer = 0;
  private reviveHoldTargetId: string | null = null;
  private reviveHoldProgress = 0;
  private onCoopStatus?: (status: string, code: string | null, isActive: boolean) => void;
  private yukaSepBehavior = new SeparationBehavior();
  private readonly yukaForce = new YukaVector3();
  private readonly yukaVehicles: Vehicle[] = [];
  private touchControls: TouchControls;
  private touchMoveX = 0;
  private touchMoveY = 0;

  private blueprint!: MapBlueprint;
  private builtMap!: BuiltMap;
  private pathfinder!: FlowFieldPathfinder;
  private currentMapId: MapId = 'depot';

  private settings: GameSettings;
  private phase: GamePhase = 'menu';

  // Player state
  private px = 0;
  private py = 0;
  private pz = 4;
  private pvy = 0;
  private yaw = Math.PI;
  private pitch = 0;
  private grounded = true;
  private eyeHeight = PLAYER_EYE_HEIGHT;
  private health = BASE_PLAYER_HEALTH;
  private maxHealth = BASE_PLAYER_HEALTH;
  private timeSinceHit = 10;
  private stamina = 1.0;
  private grenades = 2;
  private medkits = DEFAULT_MEDKITS;
  private revivesLeft = 3;
  private perks = new Set<PerkId>();
  private points = 500;
  private totalScore = 500;
  private kills = 0;
  private headshots = 0;
  private shotsFired = 0;
  private shotsHit = 0;
  private isNewHighScore = false;
  private screenShake = 0;
  private explodeRoll = 0;
  private powerDip = 0;
  private nextBrownoutAt = 28;
  private damageAlpha = 0;
  private damageHitAngle = 0;
  private lowHpVignette = 0;
  private readonly traumaState = { lowHpPressure: 0, breathFreq: 1.65, swayAmp: 1.0, vignetteOpacity: 0 };
  private healPulse = 0;
  private nukeFlash = 0;
  private reviveTimer = 0;
  private bobTime = 0;
  private knifeCooldown = 0;
  private knifeSwingTimer = 0;
  private grenadeCooldown = 0;
  private medkitCooldown = 0;
  private slideTimer = 0;
  private slideCooldown = 0;
  private slideDirX = 0;
  private slideDirZ = 0;
  private swayX = 0;
  private swayY = 0;
  private heartbeatTimer = 0;

  // Weapons
  private inventory: WeaponInstance[] = [];
  private activeSlot = 0;
  private viewModel: BuiltWeaponModel | null = null;
  private fireCooldown = 0;
  private muzzleTimer = 0;
  private recoilPitch = 0;
  private recoilYaw = 0;
  private recoilRoll = 0;
  private recoilKickZ = 0;
  private burstShotCount = 0;
  private lastImpactSummary: {
    weapon: WeaponId;
    zone: HitZone | 'env' | 'none';
    surface?: SurfaceType;
    attackInterrupted?: boolean;
    staggerSec?: number;
    indoors: boolean;
    flashIntensity: number;
    reducedFx: boolean;
  } | null = null;
  private reloadTimer = 0;
  private reloadDuration = 1;
  private reloadStage = 0;
  private triggerReleased = true;
  private cheatBuffer = '';
  private godMode = false;
  private lastStepCycle = 0;
  private wasExhausted = false;
  private wasGrounded = true;

  // Round & Zombies
  private round = 1;
  private isHoundRound = false;
  private zombiesToSpawn = 0;
  private spawnTimer = 0;
  private betweenRoundTimer = 0;
  private roundFlash = false;
  private nextZombieId = 1;
  private zombies: ZombieEntity[] = [];
  private powerUps: PowerUpEntity[] = [];
  private activePowerUps: Record<PowerUpType, number> = {
    max_ammo: 0,
    insta_kill: 0,
    double_points: 0,
    nuke: 0,
    carpenter: 0,
  };
  private thrownGrenades: GrenadeEntity[] = [];

  // Interactive world state
  private powerOn = false;
  private boxState: 'idle' | 'spinning' | 'ready' | 'closing' = 'idle';
  private boxTimer = 0;
  private boxCycleTimer = 0;
  private boxResultWeapon: WeaponId = 'viper';
  private boxDisplayMesh: THREE.Group | null = null;
  private interactPrompt: InteractPrompt | null = null;

  // HUD feedback
  private popups: HudPopup[] = [];
  private nextPopupId = 1;
  private hitmarkerKind: 'none' | 'normal' | 'headshot' | 'kill' = 'none';
  private hitmarkerAlpha = 0;
  private bannerText: string | null = null;
  private bannerSubtext: string | null = null;
  private bannerAlpha = 0;
  private bannerTimer = 0;

  // Input state
  private keys = new Set<string>();
  private mouseDownLeft = false;
  private mouseDownRight = false;
  private pointerLocked = false;
  private ignoreMouseEvents = 0;
  private lockWarmupUntil = 0;

  // Timing & Loop
  private rafId = 0;
  private lastTime = 0;
  private menuTime = 0;
  private worldTime = 0;
  private hudEmitAccum = 0;
  private menuRenderAccum = 1;
  private dustAccum = 0;
  private interactAccum = 0;
  private needsStaticRender = true;
  private tabHidden = false;
  private roundFlashTimer: number | null = null;
  private fpsAccum = 0;
  private fpsFrames = 0;
  private currentFps = 60;
  private disposed = false;

  // Shared geometries & materials for dynamic drops (zero leak!)
  private readonly powerUpCoreGeo = new THREE.OctahedronGeometry(0.32, 0);
  private readonly powerUpRingGeo = new THREE.TorusGeometry(0.45, 0.04, 8, 20);
  private readonly powerUpMats = new Map<PowerUpType, { core: THREE.MeshStandardMaterial; ring: THREE.MeshBasicMaterial }>();

  // Reusable math vectors & structs (zero per-frame/per-shot GC churn!)
  private readonly coolTint = new THREE.Color(0x5b768f);
  private readonly tmpVec = new THREE.Vector3();
  private readonly tmpVec2 = new THREE.Vector3();
  private readonly tmpRight = new THREE.Vector3();
  private readonly tmpUp = new THREE.Vector3();
  private readonly tmpDir = new THREE.Vector3();
  private readonly tmpMuzzle = new THREE.Vector3();
  private readonly tmpBestHit = new THREE.Vector3();
  private readonly tmpHeadCenter = new THREE.Vector3();
  private readonly tmpBodyCenter = new THREE.Vector3();
  private readonly tmpNormal = new THREE.Vector3();
  private readonly tmpFlow: FlowDirection = { dx: 0, dz: 0, reachable: false };
  private readonly raycaster = new THREE.Raycaster();
  private readonly auxRaycaster = new THREE.Raycaster();

  constructor(container: HTMLElement, settings: GameSettings, onHudUpdate: (state: GameHudState) => void) {
    this.container = container;
    this.settings = { ...settings };
    this.onHudUpdate = onHudUpdate;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(
      settings.fov,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.08,
      140
    );
    this.camera.rotation.order = 'YXZ';
    this.camera.add(this.weaponMount);
    this.muzzleLight.position.set(0.2, -0.1, -0.9);
    this.camera.add(this.muzzleLight);
    // Cinematic warm-dirty halogen tactical flashlight (soft wide falloff, shoulder-mounted to avoid chest blowout!)
    const headlamp = new THREE.SpotLight(0xe6d2b2, 6.8, 25, 0.62, 0.98, 1.45);
    headlamp.shadow.mapSize.set(512, 512);
    headlamp.shadow.camera.near = 0.4;
    headlamp.shadow.camera.far = 25;
    headlamp.shadow.bias = -0.0005;
    headlamp.shadow.normalBias = 0.03;
    // Shoulder/weapon-offset so close-up enemies never get a point-blank white hotspot
    headlamp.position.set(0.14, -0.04, -0.18);
    headlamp.target.position.set(0, -0.14, -11);
    this.headlamp = headlamp;
    this.camera.add(headlamp);
    this.camera.add(headlamp.target);
    this.scene.add(this.camera);
    this.scene.add(this.groundFogGroup);
    this.initGroundFogTexture();
    installHeightFogShaderPatch();
    this.lightning = new LightningSystem(this.scene);
    this.lightning.setThunderCallback((distRatio) => this.audio.playThunder(distRatio));

    this.effectiveTier = resolveEffectiveTier(settings.graphics, this.autoQuality.tier);
    this.renderer = new THREE.WebGLRenderer({
      antialias: this.effectiveTier === 'low',
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.18;
    this.renderer.shadowMap.enabled = this.effectiveTier === 'high';
    // Cache static moon shadows — re-render only on door/map changes or periodic ~1.2s refresh!
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.setAttribute('aria-label', 'NACHT ZERO 3D Game Viewport');
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.addEventListener('webglcontextlost', this.onWebGLContextLost, false);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.onWebGLContextRestored, false);
    container.appendChild(this.renderer.domElement);

    this.pipeline = new RenderPipeline(this.renderer, this.scene, this.camera, this.effectiveTier, settings.visualStyle);
    this.physics = new PhysicsWorld(this.scene);
    void this.physics.init();
    this.coop = new CoopManager({
      onStatus: (status, code, _count, role) => {
        this.onCoopStatus?.(status, code, role !== 'solo');
      },
      onMessage: (msg, fromId) => this.handleCoopMessage(msg, fromId),
      onPeerJoin: (peerId) => {
        if (this.coop.role === 'host') {
          this.coop.sendTo(peerId, this.buildWelcomeMessage(peerId));
        }
      },
      onPeerLeave: (id) => {
        const av = this.remoteAvatars.get(id);
        if (av) {
          this.disposeRemoteAvatar(av);
          this.remoteAvatars.delete(id);
        }
        if (this.coop.role === 'host' && (this.phase === 'playing' || this.phase === 'reviving')) {
          this.checkSquadWipe();
        }
      },
      onHostDisconnect: () => {
        this.handleHostDisconnect();
      },
    });
    this.touchControls = new TouchControls(container, {
      onMove: (x, y) => {
        this.touchMoveX = x;
        this.touchMoveY = y;
      },
      onLookDelta: (dx, dy) => {
        if (this.phase !== 'playing') return;
        const sens = 0.004 * this.settings.sensitivity;
        this.yaw -= dx * sens;
        const inv = this.settings.invertY ? -1 : 1;
        this.pitch = THREE.MathUtils.clamp(this.pitch - dy * sens * inv, -1.45, 1.45);
      },
      onFire: (active) => {
        this.mouseDownLeft = active;
      },
      onReload: () => this.triggerReload(),
      onInteract: () => this.pendingInteractAction?.(),
      onGrenade: () => this.throwGrenade(),
      onHeal: () => this.useMedkit(),
      onKnife: () => this.performKnife(),
      onSwap: () => {
        if (this.inventory.length > 1) {
          this.activeSlot = this.activeSlot === 0 ? 1 : 0;
          this.reloadTimer = 0;
          this.equipViewModel();
          this.audio.playWeaponSwitch(this.activeWeapon!.defId);
        }
      },
      onCrouch: (active) => {
        if (active) this.keys.add('KeyC');
        else this.keys.delete('KeyC');
      },
      onSprint: (active) => {
        if (active) this.keys.add('ShiftLeft');
        else this.keys.delete('ShiftLeft');
      },
      onInteractHold: (active) => {
        this.touchInteractHeld = active;
      },
      onJump: () => {
        if (this.grounded && this.phase === 'playing') {
          this.pvy = 6.2;
          this.grounded = false;
        }
      },
    });
    this.applyGraphicsSettings();
    this.touchControls.setSensitivity(settings.touchSensitivity ?? 1.0);
    this.container.style.filter = `brightness(${settings.brightness ?? 1.0})`;
    this.audio.setVolumes(
      settings.masterVolume,
      settings.sfxVolume,
      settings.musicVolume,
      settings.ambienceVolume,
      settings.uiVolume,
      settings.muted
    );
    this.audio.setAudioPreferences({
      creatureVolume: settings.creatureVolume ?? 0.85,
      reducedIntensity: Boolean(settings.audioReducedIntensity),
      directionalCaptions: Boolean(settings.directionalCaptions),
    });
    this.loadMap(settings.mapId);
    // Preload real CC0 Quaternius rigged zombies & sculpted GLB weapon models in background
    assetLibrary.preload().then(() => {
      if (!this.disposed && (this.phase === 'playing' || this.phase === 'reviving') && this.activeWeapon) {
        this.equipViewModel();
      }
    });
    this.bindEvents();
    this.resize();
    this.exposeTelemetry();

    this.lastTime = performance.now();
    this.loop(this.lastTime);
  }

  public setCoopStatusListener(fn: (status: string, code: string | null, isActive: boolean) => void): void {
    this.onCoopStatus = fn;
  }

  public setSoundCaptionListener(fn: (text: string) => void): void {
    this.audio.setCaptionHandler((text) => fn(text));
  }

  public hostCoop(): void {
    this.coop.host();
  }

  public joinCoop(code: string): void {
    this.coop.join(code);
  }

  public leaveCoop(): void {
    this.coop.disconnect();
  }

  private disposeRemoteAvatar(av: RemoteAvatarEntry): void {
    if (av.mixer) {
      av.mixer.stopAllAction();
      if (av.bodyRoot) av.mixer.uncacheRoot(av.bodyRoot);
    }
    this.scene.remove(av.group);
    av.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        if (!av.isOperatorGlb || obj.parent === av.group) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material.dispose();
        }
      }
    });
  }

  private getOrCreateRemoteAvatar(id: string): RemoteAvatarEntry {
    let entry = this.remoteAvatars.get(id);
    if (entry) {
      // Upgrade fallback placeholder to full CC0 rigged military operator once AssetLibrary finishes loading
      if (!entry.isOperatorGlb && assetLibrary.ready) {
        const prev = {
          targetX: entry.targetX,
          targetY: entry.targetY,
          targetZ: entry.targetZ,
          targetYaw: entry.targetYaw,
          hp: entry.hp,
          weaponId: entry.weaponId,
          state: entry.state,
          lastSeen: entry.lastSeen,
        };
        this.disposeRemoteAvatar(entry);
        this.remoteAvatars.delete(id);
        entry = this.getOrCreateRemoteAvatar(id);
        Object.assign(entry, prev);
      }
      return entry;
    }

    const g = new THREE.Group();
    const op = assetLibrary.cloneOperator();
    let mixer: THREE.AnimationMixer | undefined;
    let walkAction: THREE.AnimationAction | undefined;
    let runAction: THREE.AnimationAction | undefined;
    let bodyRoot: THREE.Object3D | undefined;
    let bones: import('./AssetLibrary').OperatorBones | undefined;
    let weaponMount: THREE.Group | undefined;

    if (op) {
      bodyRoot = op.root;
      bones = op.bones;
      g.add(op.root);
      const inner = op.root.children[0] ?? op.root;
      mixer = new THREE.AnimationMixer(inner);
      const walkClip = op.clips.find((c) => c.name === 'walk');
      const runClip = op.clips.find((c) => c.name === 'run');
      if (walkClip) {
        walkAction = mixer.clipAction(walkClip);
        walkAction.play();
        walkAction.setEffectiveWeight(0);
      }
      if (runClip) {
        runAction = mixer.clipAction(runClip);
        runAction.play();
        runAction.setEffectiveWeight(0);
      }
      weaponMount = new THREE.Group();
      weaponMount.position.set(0.18, 1.24, -0.34);
      g.add(weaponMount);
    } else {
      // Compact tactical fallback used only during initial GLB download
      const torso = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.28, 0.72, 6, 10),
        new THREE.MeshStandardMaterial({ color: 0x3b4634, roughness: 0.85, metalness: 0.08 })
      );
      torso.position.y = 0.82;
      g.add(torso);
      const head = new THREE.Mesh(
        new THREE.SphereGeometry(0.2, 10, 10),
        new THREE.MeshStandardMaterial({ color: 0xc29376, roughness: 0.8 })
      );
      head.position.y = 1.54;
      g.add(head);
      const helm = new THREE.Mesh(
        new THREE.SphereGeometry(0.23, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.56),
        new THREE.MeshStandardMaterial({ color: 0x262d22, roughness: 0.65, metalness: 0.35 })
      );
      helm.position.y = 1.56;
      g.add(helm);
      weaponMount = new THREE.Group();
      weaponMount.position.set(0.24, 1.15, -0.34);
      g.add(weaponMount);
    }

    // Friendly emerald diamond marker above helmet (pulses amber/red when downed!)
    const tagMat = new THREE.MeshBasicMaterial({ color: 0x4ade80 });
    const tag = new THREE.Mesh(new THREE.OctahedronGeometry(0.095, 0), tagMat);
    tag.position.y = 2.12;
    g.add(tag);
    this.scene.add(g);

    entry = {
      group: g,
      tagMat,
      targetX: 0,
      targetY: 0,
      targetZ: 0,
      targetYaw: 0,
      hp: BASE_PLAYER_HEALTH,
      weaponId: 'ironhand',
      state: 'alive',
      lastSeen: performance.now(),
      isOperatorGlb: Boolean(op),
      bodyRoot,
      bones,
      mixer,
      walkAction,
      runAction,
      activeLocomotion: 'idle',
      weaponMount,
    };
    this.remoteAvatars.set(id, entry);
    return entry;
  }

  private getLocalLifeState(): PlayerLifeState {
    if (this.phase === 'gameover') return 'dead';
    if (this.downed) return 'downed';
    return 'alive';
  }

  private getAllSquadPlayers(): { id: string; x: number; z: number; alive: boolean; state: PlayerLifeState }[] {
    const localState = this.getLocalLifeState();
    const list: { id: string; x: number; z: number; alive: boolean; state: PlayerLifeState }[] = [
      { id: this.coop.localId, x: this.px, z: this.pz, alive: localState === 'alive', state: localState },
    ];
    for (const [id, av] of this.remoteAvatars) {
      list.push({ id, x: av.targetX, z: av.targetZ, alive: av.state === 'alive', state: av.state });
    }
    return list;
  }

  private checkSquadWipe(): void {
    if (this.coop.role !== 'host') return;
    if (isSquadWiped(this.getAllSquadPlayers())) {
      this.coop.broadcast({ type: 'gameover' });
      this.triggerGameOver();
    }
  }

  private handleHostDisconnect(): void {
    for (const av of this.remoteAvatars.values()) this.disposeRemoteAvatar(av);
    this.remoteAvatars.clear();
    this.downed = false;
    this.bleedoutTimer = 0;
    this.returnToMenu();
    this.onCoopStatus?.('Host disconnected — returned to menu.', null, false);
    this.showBanner('HOST DISCONNECTED', 'RETURNED TO MENU', 3.2);
    this.pushPopup('HOST LEFT THE SQUAD', 'warning', '#ef4444');
    this.emitHud(true);
  }

  private serializeZombies(): ZombieNetState[] {
    const out: ZombieNetState[] = [];
    for (const z of this.zombies) {
      out.push([
        z.id,
        encodeArchetype(z.archetype),
        round2(z.x),
        round2(z.y),
        round2(z.z),
        round2(z.yaw),
        encodeZombieState(z.state),
        Math.round(Math.max(0, z.hp)),
        Math.round(Math.max(1, z.maxHp)),
      ]);
    }
    return out;
  }

  private buildWelcomeMessage(forPeerId?: string): CoopMessage {
    const openDoors = this.builtMap ? this.builtMap.doors.filter((d) => d.opened).map((d) => d.spec.id) : [];
    const windowBoards: Record<string, number> = {};
    if (this.builtMap) {
      for (const w of this.builtMap.windows) windowBoards[w.spec.id] = w.boardCount;
    }
    const msg: Extract<CoopMessage, { type: 'welcome' }> = {
      type: 'welcome',
      mapId: this.currentMapId,
      difficulty: this.settings.difficulty,
      round: this.round,
      zombiesToSpawn: this.zombiesToSpawn,
      powerOn: this.powerOn,
      openDoors,
      windowBoards,
      activeZombies: this.serializeZombies(),
      started: this.phase === 'playing' || this.phase === 'reviving' || this.phase === 'paused',
    };
    if (forPeerId) msg.slot = this.coop.getSlotForPeer(forPeerId);
    return msg;
  }

  private applyZombieSnapshot(list: ZombieNetState[]): void {
    const seen = new Set<number>();
    for (const [id, archIdx, x, y, z, yaw, stateIdx, hp, maxHp] of list) {
      seen.add(id);
      let ent = this.zombies.find((e) => e.id === id);
      const state = decodeZombieState(stateIdx);
      if (!ent) {
        const archetype = decodeArchetype(archIdx);
        const rig = createZombieRig(archetype, this.currentMapId);
        // Zombie GLB materials already inherit pre-warmed height-fog hooks from AssetLibrary!
        rig.root.position.set(x, y, z);
        rig.root.rotation.set(0, yaw, 0);
        this.scene.add(rig.root);
        ent = {
          id,
          archetype,
          rig,
          x,
          y,
          z,
          yaw,
          hp,
          maxHp,
          speed: 2.0,
          damage: 0,
          state,
          windowRef: null,
          attackTimer: 0,
          boardTimer: 0,
          animPhase: 0,
          hitFlash: 0,
          deathTimer: state === 'dying' ? 1.2 : 0,
          groanTimer: 4,
          vaultProgress: 0,
          vaultDuration: 1.2,
          vaultStartX: x,
          vaultStartZ: z,
          vaultDustDone: false,
          vaultPitch: 0,
          vaultRoll: 0,
          vaultScaleY: 1,
          vaultUndo: [],
          flankBias: 0,
          knockVX: 0,
          knockVZ: 0,
          netTargetX: x,
          netTargetY: y,
          netTargetZ: z,
          netTargetYaw: yaw,
        };
        this.zombies.push(ent);
      } else {
        ent.netTargetX = x;
        ent.netTargetY = y;
        ent.netTargetZ = z;
        ent.netTargetYaw = yaw;
        ent.hp = hp;
        ent.maxHp = maxHp;
        if (state === 'dying' && ent.state !== 'dying') {
          ent.state = 'dying';
          ent.deathTimer = ent.rig.isGlb ? 1.4 : 0.8;
          if (ent.rig.isGlb) playZombieAnim(ent.rig, 'death');
        } else if (ent.state !== 'dying') {
          ent.state = state;
        }
      }
    }
    // Clean up any zombie no longer present on host (unless actively playing death anim)
    for (let i = this.zombies.length - 1; i >= 0; i--) {
      const ent = this.zombies[i];
      if (!seen.has(ent.id) && ent.state !== 'dying') {
        this.disposeZombieRig(ent);
        this.zombies.splice(i, 1);
      }
    }
  }

  private handleCoopMessage(msg: CoopMessage, fromId: string): void {
    switch (msg.type) {
      case 'welcome': {
        if (this.coop.role !== 'client') return;
        this.settings.mapId = msg.mapId;
        this.settings.difficulty = msg.difficulty;
        if (msg.started) {
          this.coop.applyAssignedSlots(undefined, msg.slot);
          // Keep extended 25s watchdog active until first valid gameplay snapshot/readiness arrives from host!
          this.coop.setHostLoading(true);
          this.startNewGame(msg.mapId, true);
          this.round = msg.round;
          this.isHoundRound = msg.round % 5 === 0;
          this.zombiesToSpawn = msg.zombiesToSpawn;
          if (msg.powerOn && !this.powerOn) {
            this.powerOn = true;
            this.builtMap.powerSwitch.statusMat.color.setHex(0x22c55e);
            this.builtMap.powerSwitch.light.color.setHex(0x22c55e);
          }
          for (const doorId of msg.openDoors) {
            const d = this.builtMap.doors.find((dd) => dd.spec.id === doorId);
            if (d) {
              d.opened = true;
              d.openProgress = 1;
              d.mesh.position.y = d.baseY + (d.spec.height + 0.8);
              if (d.spec.kind === 'debris') d.mesh.visible = false;
            }
          }
          for (const [winId, count] of Object.entries(msg.windowBoards)) {
            const w = this.builtMap.windows.find((ww) => ww.spec.id === winId);
            if (w) {
              w.boardCount = count;
              w.boards.forEach((b, idx) => { b.visible = idx < count; });
            }
          }
          this.refreshDoorPathfinding();
          this.lastZSnapSeq = 0;
          this.applyZombieSnapshot(msg.activeZombies);
          this.showBanner(`JOINED ROUND ${msg.round}`, this.blueprint.name, 2.4);
        } else {
          this.previewMap(msg.mapId);
          this.pushPopup('WAITING FOR HOST TO START', 'powerup', '#38bdf8');
        }
        return;
      }
      case 'start': {
        if (this.coop.role !== 'client') return;
        this.settings.mapId = msg.mapId;
        this.settings.difficulty = msg.difficulty;
        this.coop.applyAssignedSlots(msg.spawnSlots);
        // NZ-007D: Keep extended 25s watchdog active until confirmed host readiness (`round`, `pose`, or `zsnap`)!
        this.coop.setHostLoading(true);
        this.startNewGame(msg.mapId, true);
        return;
      }
      case 'pose': {
        if (this.coop.role === 'client' && fromId === this.coop.hostPeerId && this.phase === 'playing' && this.coop.isHostLoading()) {
          this.coop.setHostLoading(false);
        }
        const av = this.getOrCreateRemoteAvatar(msg.id || fromId);
        av.targetX = msg.x;
        av.targetY = msg.y;
        av.targetZ = msg.z;
        av.targetYaw = msg.yaw;
        av.hp = msg.hp;
        av.weaponId = msg.weaponId;
        av.state = msg.state;
        av.lastSeen = performance.now();
        av.group.visible = shouldShowRemoteAvatar(msg.state, Math.hypot(av.group.position.x - this.px, av.group.position.z - this.pz));
        return;
      }
      case 'shot': {
        this.particles?.addTracer(
          this.tmpVec.set(msg.fx, msg.fy, msg.fz),
          this.tmpVec2.set(msg.tx, msg.ty, msg.tz),
          msg.color,
          0.09
        );
        return;
      }
      case 'hit': {
        if (this.coop.role !== 'host') return;
        const z = this.zombies.find((e) => e.id === msg.zombieId);
        if (!z || z.state === 'dying') return;
        const killed = this.damageZombie(z, msg.damage, msg.headshot, msg.isKnife, msg.shooterId);
        if (killed) {
          this.coop.broadcast({
            type: 'zdie',
            zombieId: z.id,
            killerId: msg.shooterId,
            headshot: msg.headshot,
            isKnife: msg.isKnife,
            x: round2(z.x),
            y: round2(z.y),
            z: round2(z.z),
          });
        }
        return;
      }
      case 'zsnap': {
        if (this.coop.role !== 'client') return;
        if (this.coop.isHostLoading()) this.coop.setHostLoading(false);
        if (msg.seq <= this.lastZSnapSeq) return;
        this.lastZSnapSeq = msg.seq;
        this.round = msg.round;
        this.isHoundRound = msg.round % 5 === 0;
        this.zombiesToSpawn = Math.max(0, msg.remaining - msg.zombies.length);
        this.applyZombieSnapshot(msg.zombies);
        return;
      }
      case 'zdie': {
        if (this.coop.role !== 'client') return;
        const z = this.zombies.find((e) => e.id === msg.zombieId);
        if (z && z.state !== 'dying') {
          z.state = 'dying';
          z.deathTimer = z.rig.isGlb ? 1.5 : 0.85;
          if (z.rig.isGlb) playZombieAnim(z.rig, 'death');
          if (!z.deathSoundPlayed) {
            z.deathSoundPlayed = true;
            this.audio.playZombieDeath(z.archetype, { x: msg.x, y: msg.y + 1.2, z: msg.z });
          }
          this.particles.addBloodPool(msg.x, msg.z);
          this.tmpVec.set(msg.x, msg.y + (msg.headshot ? 1.5 : 1.0), msg.z);
          this.particles.burstGoreGibs(this.tmpVec, msg.headshot || msg.isKnife || z.archetype === 'brute');
        }
        if (msg.killerId === this.coop.localId) {
          this.kills++;
          if (msg.headshot) this.headshots++;
        }
        return;
      }
      case 'zhit': {
        if (msg.targetId === this.coop.localId) {
          this.applyDamageToPlayer(msg.damage);
        }
        return;
      }
      case 'pts': {
        if (msg.targetId === this.coop.localId) {
          this.points += msg.amount;
          this.totalScore += msg.amount;
          this.pushPopup(msg.label ?? `+${msg.amount}`, 'points', '#fbbf24');
        }
        return;
      }
      case 'door': {
        const d = this.builtMap?.doors.find((dd) => dd.spec.id === msg.doorId);
        if (d && !d.opened) {
          d.opened = true;
          this.audio.playDoorOpen(d.spec.kind, { x: d.spec.x, y: 1.5, z: d.spec.z });
          this.refreshDoorPathfinding();
          this.pushPopup(`${d.spec.label} UNLOCKED`, 'powerup', '#f59e0b');
        }
        return;
      }
      case 'power': {
        if (!this.powerOn && !this.powerSeqActive) {
          this.beginPowerSequence();
        }
        return;
      }
      case 'board': {
        const w = this.builtMap?.windows.find((ww) => ww.spec.id === msg.windowId);
        if (w) {
          w.boardCount = msg.boardCount;
          w.boards.forEach((b, idx) => { b.visible = idx < msg.boardCount; });
        }
        return;
      }
      case 'trap': {
        if (this.builtMap) {
          this.builtMap.trap.active = msg.active;
          this.builtMap.trap.timer = msg.timer;
          this.builtMap.trap.arcGroup.visible = msg.active;
          if (msg.active) this.audio.playPowerOn();
        }
        return;
      }
      case 'grenade': {
        const { group, fuseSpark } = createRealisticGrenadeGroup();
        this.tmpVec.set(msg.x, msg.y, msg.z);
        group.position.copy(this.tmpVec);
        this.scene.add(group);
        const body = this.physics.createGrenadeBody(this.tmpVec, msg.vx, msg.vy, msg.vz);
        this.thrownGrenades.push({
          mesh: group,
          fuseSpark,
          body,
          x: msg.x,
          y: msg.y,
          z: msg.z,
          vx: msg.vx,
          vy: msg.vy,
          vz: msg.vz,
          fuse: 2.1,
          lastBounceSound: 0,
        });
        this.audio.playGrenadeThrow();
        return;
      }
      case 'pu_spawn': {
        this.spawnPowerUpLocal(msg.puId, msg.puType, msg.x, msg.z);
        return;
      }
      case 'pu_take': {
        const idx = this.powerUps.findIndex((p) => p.id === msg.puId);
        if (idx >= 0) {
          this.scene.remove(this.powerUps[idx].mesh);
          this.powerUps.splice(idx, 1);
        }
        this.applyPowerUpEffect(msg.puType);
        return;
      }
      case 'box': {
        this.boxState = msg.state;
        if (msg.state === 'spinning') {
          this.boxTimer = 2.4;
          this.boxCycleTimer = 0.05;
        } else if (msg.state === 'ready' && msg.weaponId) {
          this.boxResultWeapon = msg.weaponId;
          this.boxTimer = 9.0;
          this.showBoxWeapon(msg.weaponId);
        } else if (msg.state === 'closing') {
          this.boxTimer = 0.4;
        } else if (msg.state === 'idle') {
          this.clearBoxDisplay();
        }
        return;
      }
      case 'revive': {
        if (msg.targetId === this.coop.localId && this.downed) {
          this.downed = false;
          this.bleedoutTimer = 0;
          this.health = this.maxHealth;
          this.damageAlpha = 0;
          this.healPulse = 1;
          this.audio.playPowerUp();
          this.pushPopup('REVIVED BY TEAMMATE!', 'powerup', '#34d399');
          this.emitHud(true);
        } else {
          const av = this.remoteAvatars.get(msg.targetId);
          if (av) av.state = 'alive';
        }
        return;
      }
      case 'round': {
        if (this.coop.role === 'client') {
          if (this.coop.isHostLoading()) this.coop.setHostLoading(false);
          this.zombiesToSpawn = msg.zombiesToSpawn;
          this.startRound(msg.round, true);
        }
        return;
      }
      case 'gameover': {
        if (this.coop.role === 'client' && this.phase !== 'gameover') {
          this.triggerGameOver();
        }
        return;
      }
    }
  }

  private updateCoop(dt: number): void {
    if (this.coop.role === 'solo') return;

    // Bleedout countdown while downed in co-op
    if (this.downed && this.phase === 'playing') {
      this.bleedoutTimer = Math.max(0, this.bleedoutTimer - dt);
      this.damageAlpha = Math.max(0.32, 0.55 + Math.sin(this.worldTime * 6) * 0.14);
      if (this.bleedoutTimer <= 0 && this.coop.role === 'host') {
        this.checkSquadWipe();
      }
    }

    // Hold E revive progress when standing near a downed teammate (keyboard or touch)
    if (this.reviveHoldTargetId && (this.keys.has('KeyE') || this.touchInteractHeld) && !this.downed) {
      const target = this.remoteAvatars.get(this.reviveHoldTargetId);
      if (target && target.state === 'downed' && Math.hypot(target.targetX - this.px, target.targetZ - this.pz) <= 2.6) {
        this.reviveHoldProgress += dt / 2.0;
        if (this.reviveHoldProgress >= 1) {
          this.coop.broadcast({ type: 'revive', targetId: this.reviveHoldTargetId, reviverId: this.coop.localId });
          target.state = 'alive';
          this.audio.playPowerUp();
          this.pushPopup('TEAMMATE REVIVED!', 'powerup', '#34d399');
          this.reviveHoldTargetId = null;
          this.reviveHoldProgress = 0;
        }
      } else {
        this.reviveHoldTargetId = null;
        this.reviveHoldProgress = 0;
      }
    } else if (this.reviveHoldProgress > 0) {
      this.reviveHoldProgress = 0;
    }

    this.coopPoseAccum += dt;
    if (this.coopPoseAccum >= 0.066) {
      this.coopPoseAccum = 0;
      this.coop.broadcast({
        type: 'pose',
        id: this.coop.localId,
        x: round2(this.px),
        y: round2(this.py),
        z: round2(this.pz),
        yaw: round2(this.yaw),
        hp: Math.round(this.health),
        weaponId: this.activeWeapon?.defId ?? 'ironhand',
        state: this.getLocalLifeState(),
      });
    }

    // Host broadcasts authoritative zombie snapshot at 12 Hz
    if (this.coop.role === 'host') {
      this.zsnapAccum += dt;
      if (this.zsnapAccum >= 1 / 12) {
        this.zsnapAccum = 0;
        this.zsnapSeq++;
        this.coop.broadcast({
          type: 'zsnap',
          seq: this.zsnapSeq,
          round: this.round,
          remaining: this.zombiesToSpawn + this.countAliveZombies(),
          zombies: this.serializeZombies(),
        });
      }
    }

  }

  private updateRemoteAvatars(dt: number): void {
    if (this.remoteAvatars.size === 0) return;

    const lerpK = Math.min(1, dt * 14);
    for (const av of this.remoteAvatars.values()) {
      const prevX = av.group.position.x;
      const prevZ = av.group.position.z;
      av.group.position.x = THREE.MathUtils.lerp(prevX, av.targetX, lerpK);
      const targetY = av.targetY - (av.state === 'downed' ? 0.58 : av.state === 'dead' ? 0.95 : 0);
      av.group.position.y = THREE.MathUtils.lerp(av.group.position.y, targetY, lerpK);
      av.group.position.z = THREE.MathUtils.lerp(prevZ, av.targetZ, lerpK);
      av.group.rotation.y = av.targetYaw;
      // Hide teammate ONLY inside local FPS near-camera bubble (< 0.85m) so distant teammates stay 100% visible!
      const distToCam = Math.hypot(av.group.position.x - this.px, av.group.position.z - this.pz);
      av.group.visible = shouldShowRemoteAvatar(av.state, distToCam);
      if (!av.group.visible) continue;
      av.group.updateMatrixWorld(true);

      // Sync teammate's visible held weapon model (skip duplicate FP floating arms!)
      if (av.weaponMount && av.currentWeaponId !== av.weaponId) {
        av.currentWeaponId = av.weaponId;
        while (av.weaponMount.children.length > 0) av.weaponMount.remove(av.weaponMount.children[0]);
        const built = buildWeaponModel(av.weaponId, false, this.texFactory.papCamoTex, true, this.texFactory.glowSpriteTex);
        built.root.scale.setScalar(0.86);
        av.weaponMount.add(built.root);
      }

      // Smooth velocity-driven locomotion animation + tactical weapon-ready upper-body pose
      if (av.mixer) {
        const horizSpeed = dt > 0.0001 ? Math.hypot(av.group.position.x - prevX, av.group.position.z - prevZ) / dt : 0;
        if (av.state === 'downed' || av.state === 'dead') {
          av.walkAction?.setEffectiveWeight(0);
          av.runAction?.setEffectiveWeight(0);
          if (av.bodyRoot) {
            av.bodyRoot.rotation.x = THREE.MathUtils.lerp(av.bodyRoot.rotation.x, -1.18, lerpK);
          }
          if (av.weaponMount) av.weaponMount.visible = false;
        } else {
          if (av.weaponMount) av.weaponMount.visible = true;
          if (av.bodyRoot) {
            av.bodyRoot.rotation.x = THREE.MathUtils.lerp(av.bodyRoot.rotation.x, 0, lerpK);
          }
          const mode: 'idle' | 'walk' | 'run' = horizSpeed > 4.2 ? 'run' : horizSpeed > 0.35 ? 'walk' : 'idle';
          av.activeLocomotion = mode;
          if (av.walkAction && av.runAction) {
            const wTarget = mode === 'walk' ? 1 : 0;
            const rTarget = mode === 'run' ? 1 : 0;
            av.walkAction.setEffectiveWeight(THREE.MathUtils.lerp(av.walkAction.getEffectiveWeight(), wTarget, Math.min(1, dt * 8)));
            av.runAction.setEffectiveWeight(THREE.MathUtils.lerp(av.runAction.getEffectiveWeight(), rTarget, Math.min(1, dt * 8)));
            av.walkAction.timeScale = Math.max(0.75, Math.min(1.35, horizSpeed / 2.9));
            av.runAction.timeScale = Math.max(0.85, Math.min(1.4, horizSpeed / 5.2));
          }
          av.mixer.update(dt);

          if (av.bones) {
            const b = av.bones;
            const breath = Math.sin(this.worldTime * 2.1) * 0.028;
            const isPistol = av.weaponId === 'ironhand';
            const walkBlend = av.walkAction?.getEffectiveWeight() ?? 0;
            const runBlend = av.runAction?.getEffectiveWeight() ?? 0;
            const idleBlend = Math.max(0, 1 - Math.min(1, walkBlend + runBlend));

            // Keep idle legs in a grounded combat stance (never frozen stiff!)
            if (idleBlend > 0.01) {
              aimOperatorBone(av.group, b.leftUpLeg, b.leftLeg, -0.10, -0.98, -0.14, idleBlend);
              aimOperatorBone(av.group, b.rightUpLeg, b.rightLeg, 0.11, -0.98, 0.12, idleBlend);
            }
            if (b.spine02) {
              b.spine02.rotation.x += breath * idleBlend * 0.7;
            }
            // Tactical two-handed ready stance overlaid smoothly on upper arms & forearms
            if (isPistol) {
              aimOperatorBone(av.group, b.rightArm, b.rightForeArm, 0.06, -0.42 + breath * 0.5, -0.90, 1);
              aimOperatorBone(av.group, b.rightForeArm, b.rightHand, -0.10, 0.22 + breath, -0.97, 1);
              aimOperatorBone(av.group, b.leftArm, b.leftForeArm, 0.20, -0.50 + breath * 0.4, -0.84, 1);
              aimOperatorBone(av.group, b.leftForeArm, b.leftHand, 0.56, 0.26 + breath, -0.78, 1);
            } else {
              aimOperatorBone(av.group, b.rightArm, b.rightForeArm, 0.16, -0.74 + breath * 0.4, -0.65, 1);
              aimOperatorBone(av.group, b.rightForeArm, b.rightHand, -0.22, 0.30 + breath, -0.93, 1);
              aimOperatorBone(av.group, b.leftArm, b.leftForeArm, 0.12, -0.68 + breath * 0.4, -0.72, 1);
              aimOperatorBone(av.group, b.leftForeArm, b.leftHand, 0.60, 0.26 + breath, -0.76, 1);
            }

            if (av.weaponMount && b.rightHand) {
              b.rightHand.getWorldPosition(_opHandPos);
              av.group.worldToLocal(_opHandPos);
              av.weaponMount.position.set(
                _opHandPos.x + (isPistol ? 0.0 : -0.015),
                _opHandPos.y + (isPistol ? 0.035 : 0.045),
                _opHandPos.z + (isPistol ? -0.10 : -0.16)
              );
              av.weaponMount.rotation.set(0, 0, 0);
            }
          }
        }
      }

      if (av.state === 'downed') {
        av.tagMat.color.setHex(Math.sin(this.worldTime * 8) > 0 ? 0xf59e0b : 0xef4444);
      } else {
        av.tagMat.color.setHex(0x4ade80);
      }
    }
  }

  private countAliveZombies(): number {
    let n = 0;
    for (let i = 0; i < this.zombies.length; i++) {
      if (this.zombies[i].state !== 'dying') n++;
    }
    return n;
  }

  private exposeTelemetry(): void {
    (window as unknown as Record<string, unknown>).__NACHT_ZERO__ = () => ({
      phase: this.phase,
      mapId: this.currentMapId,
      round: this.round,
      points: this.points,
      kills: this.kills,
      headshots: this.headshots,
      health: this.health,
      maxHealth: this.maxHealth,
      grenades: this.grenades,
      medkits: this.medkits,
      activeZombies: this.countAliveZombies(),
      zombiesToSpawn: this.zombiesToSpawn,
      pos: { x: Number(this.px.toFixed(2)), z: Number(this.pz.toFixed(2)) },
      yaw: Number(this.yaw.toFixed(2)),
      weapon: this.activeWeapon ? WEAPONS[this.activeWeapon.defId].name : null,
      ammo: this.activeWeapon ? `${this.activeWeapon.mag}/${this.activeWeapon.reserve}` : null,
      powerOn: this.powerOn,
      perks: Array.from(this.perks),
      fps: this.currentFps,
      drawCalls: this.pipeline.lastRenderCalls || this.renderer.info.render.calls,
      triangles: this.pipeline.lastTriangles || this.renderer.info.render.triangles,
      geometries: this.renderer.info.memory.geometries,
      textures: this.renderer.info.memory.textures,
      programs: this.renderer.info.programs?.length ?? 0,
      sliding: this.slideTimer > 0,
      pipeline: this.settings.graphics,
      effectiveTier: this.effectiveTier,
      internalRes: [this.renderer.domElement.width, this.renderer.domElement.height],
      frameCap: this.settings.frameCap ?? '60',
      powerMode: this.tabHidden ? 'hidden' : this.phase === 'menu' ? 'menu30' : this.phase === 'paused' || this.phase === 'gameover' ? 'idle' : 'active',
    });

    // Development / local inspection tools ONLY (never exposed on live production hostnames!)
    const isLocalHost =
      window.location.hostname === '127.0.0.1' ||
      window.location.hostname === 'localhost' ||
      Boolean((import.meta as unknown as { env?: { DEV?: boolean } }).env?.DEV);
    if (isLocalHost) {
      (window as unknown as Record<string, unknown>).__NZ_DEV__ = {
        teleport: (x: number, z: number, yaw?: number, pitch?: number) => {
          this.px = x;
          this.pz = z;
          this.py = 0;
          if (yaw !== undefined) this.yaw = yaw;
          if (pitch !== undefined) this.pitch = pitch;
          this.camera.position.set(this.px, this.eyeHeight, this.pz);
          this.camera.rotation.set(this.pitch, this.yaw, 0);
          if (this.builtMap) {
            const westOpen = this.builtMap.doors.some((d) => d.spec.id === 'depot_west_gate' && d.opened);
            const eastOpen = this.builtMap.doors.some((d) => d.spec.id === 'depot_east_gate' && d.opened);
            this.builtMap.updateDetail(
              0,
              this.worldTime,
              this.powerOn,
              this.fogBlend,
              this.powerDip,
              null,
              false,
              this.horrorDirector.state.blackout,
              this.horrorDirector.state.chainImpulse,
              this.horrorDirector.state.curtainGust,
              this.px,
              this.pz,
              westOpen || eastOpen,
              westOpen,
              eastOpen,
              this.getCurrentZoneId()
            );
          }
          this.needsStaticRender = true;
        },
        openAllDoors: () => {
          for (const d of this.builtMap.doors) {
            d.opened = true;
            d.openProgress = 1;
            d.mesh.position.y = d.baseY + d.spec.height + 0.8;
            if (d.spec.kind === 'debris') d.mesh.visible = false;
          }
          this.refreshDoorPathfinding();
        },
        closeAllDoors: () => {
          for (const d of this.builtMap.doors) {
            d.opened = false;
            d.openProgress = 0;
            d.mesh.position.y = d.baseY;
            d.mesh.visible = true;
          }
          this.refreshDoorPathfinding();
        },
        setCameraYawPitch: (yaw: number, pitch = -0.04) => {
          this.yaw = yaw;
          this.pitch = pitch;
          this.camera.rotation.set(this.pitch, this.yaw, 0);
          this.needsStaticRender = true;
        },
        getVisibilityState: () => {
          const vis: Record<string, boolean> = {};
          this.scene.traverse((o) => {
            if (o.name === 'nz_bay_props' || o.name === 'nz_yard_props' || o.name === 'nz_exp_sewers' || o.name === 'nz_exp_scifi') {
              vis[o.name] = o.visible;
            }
          });
          return vis;
        },
        profileScene: () => {
          this.camera.updateMatrixWorld(true);
          this.scene.updateMatrixWorld(true);
          const projScreen = new THREE.Matrix4().multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse);
          const frustum = new THREE.Frustum().setFromProjectionMatrix(projScreen);
          const box = new THREE.Box3();
          const sphere = new THREE.Sphere();
          const groups = new Map<string, { label: string; group: string; calls: number; tris: number; instances: number; castShadow: number; transparent: number }>();
          let totalVisibleCalls = 0;
          let totalVisibleTris = 0;
          let totalShadowTris = 0;
          let transparentCount = 0;
          const isEffVisible = (o: THREE.Object3D): boolean => {
            let cur: THREE.Object3D | null = o;
            while (cur) { if (!cur.visible) return false; cur = cur.parent; }
            return true;
          };
          const bucketOf = (o: THREE.Object3D): string => {
            let cur: THREE.Object3D | null = o;
            while (cur) {
              if (cur.name === 'nz_bay_props' || cur.name === 'nz_yard_props' || cur.name === 'nz_exp_sewers' || cur.name === 'nz_exp_scifi' || cur.name === 'nz_map_expansion') return cur.name;
              cur = cur.parent;
            }
            return 'root_or_entity';
          };
          const nameOf = (o: THREE.Object3D): string => {
            let cur: THREE.Object3D | null = o;
            while (cur) {
              if (cur.name && (cur.name.startsWith('prop:') || cur.name.startsWith('inst:') || cur.name.startsWith('exp:'))) return cur.name;
              cur = cur.parent;
            }
            const m = o as THREE.Mesh;
            const mat = Array.isArray(m.material) ? m.material[0] : m.material;
            return `${o.name || o.type}:${mat?.name || mat?.type || 'mat'}`;
          };
          this.scene.traverse((o) => {
            if (!(o instanceof THREE.Mesh) || !isEffVisible(o)) return;
            const geo = o.geometry;
            if (!geo?.attributes?.position) return;
            const baseTris = geo.index ? Math.floor(geo.index.count / 3) : Math.floor(geo.attributes.position.count / 3);
            const count = o instanceof THREE.InstancedMesh ? o.count : 1;
            const tris = baseTris * count;
            if (o.castShadow) totalShadowTris += tris;
            let inFrustum = true;
            if (o.frustumCulled) {
              if (!geo.boundingSphere) geo.computeBoundingSphere();
              if (o instanceof THREE.InstancedMesh) {
                if (!o.boundingSphere) o.computeBoundingSphere();
                if (o.boundingSphere) {
                  sphere.copy(o.boundingSphere).applyMatrix4(o.matrixWorld);
                  inFrustum = frustum.intersectsSphere(sphere);
                }
              } else if (geo.boundingSphere) {
                sphere.copy(geo.boundingSphere).applyMatrix4(o.matrixWorld);
                inFrustum = frustum.intersectsSphere(sphere);
              } else {
                box.setFromObject(o);
                inFrustum = frustum.intersectsBox(box);
              }
            }
            if (!inFrustum) return;
            const mat = Array.isArray(o.material) ? o.material[0] : o.material;
            const isTrans = Boolean(mat && (mat as THREE.Material).transparent);
            if (isTrans) transparentCount++;
            totalVisibleCalls++;
            totalVisibleTris += tris;
            const label = nameOf(o);
            const grp = bucketOf(o);
            const key = `${grp}|${label}`;
            const cur = groups.get(key) ?? { label, group: grp, calls: 0, tris: 0, instances: 0, castShadow: 0, transparent: 0 };
            cur.calls++;
            cur.tris += tris;
            cur.instances += count;
            if (o.castShadow) cur.castShadow++;
            if (isTrans) cur.transparent++;
            groups.set(key, cur);
          });
          const top = Array.from(groups.values()).sort((a, b) => b.tris - a.tris).slice(0, 20);
          const byGroup: Record<string, { calls: number; tris: number }> = {};
          for (const g of groups.values()) {
            const bg = byGroup[g.group] ?? { calls: 0, tris: 0 };
            bg.calls += g.calls;
            bg.tris += g.tris;
            byGroup[g.group] = bg;
          }
          return {
            effectiveTier: this.effectiveTier,
            shadowMapEnabled: this.renderer.shadowMap.enabled,
            lastRenderCalls: this.pipeline.lastRenderCalls,
            lastTriangles: this.pipeline.lastTriangles,
            totalVisibleCalls,
            totalVisibleTris,
            totalShadowTris,
            transparentCount,
            byGroup,
            top,
          };
        },
        setRound: (n: number) => this.startRound(Math.max(1, Math.floor(n))),
        setPower: (on: boolean) => {
          this.powerOn = on;
          this.builtMap.powerSwitch.statusMat.color.setHex(on ? 0x22c55e : 0xef4444);
          this.builtMap.powerSwitch.light.color.setHex(on ? 0x22c55e : 0xef4444);
          this.audio.setEnvironment(true, on);
        },
        setFlashlight: (on: boolean) => {
          this.devFlashlightEnabled = on;
        },
        setFog: (on: boolean) => {
          this.devFogEnabled = on;
          if (this.scene.fog instanceof THREE.FogExp2 && !on) this.scene.fog.density = 0;
          this.groundFogGroup.visible = on;
        },
        setPostFx: (on: boolean) => {
          this.pipeline.setPostFxBypass(!on);
        },
        spawn: (archetype: ZombieArchetype, x?: number, z?: number, overrideKey?: string, freezeYaw?: number) => {
          this.spawnZombie();
          const last = this.zombies[this.zombies.length - 1];
          if (last) {
            if (last.archetype !== archetype || overrideKey) {
              this.disposeZombieRig(last);
              last.archetype = archetype;
              last.rig = createZombieRig(archetype, this.currentMapId, overrideKey);
              this.scene.add(last.rig.root);
            }
            if (x !== undefined && z !== undefined) {
              last.x = x; last.z = z; last.y = 0;
              last.state = 'chasing';
              last.windowRef = null;
              if (freezeYaw !== undefined) last.yaw = freezeYaw;
              last.rig.root.position.set(x, 0, z);
              last.rig.root.rotation.set(0, last.yaw, 0);
            }
          }
        },
        rendererName: () => {
          const gl = this.renderer.getContext();
          const dbg = gl.getExtension('WEBGL_debug_renderer_info');
          return dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : String(gl.getParameter(gl.RENDERER));
        },
        enemyCount: () => this.zombies.length,
        triggerEvent: (kind: HorrorEventKind, slotIndex?: number) => {
          this.horrorDirector.trigger(kind, this.getHorrorCallbacks(), this.apparitionSlots.length, slotIndex, this.getCurrentZoneId());
        },
        horrorLog: () => ({
          log: [...this.horrorDirector.eventLog],
          cooldowns: this.horrorDirector.getCooldownSnapshot(),
          autonomousScheduledCount: this.horrorDirector.autonomousScheduledCount,
          state: { ...this.horrorDirector.state },
        }),
        setDirectorDelay: (sec: number) => {
          this.horrorDirector.reset(sec);
        },
        isPointVisible: (x: number, y: number, z: number) => this.isWorldPointVisible(x, y, z),
        watchingStats: () => this.watchingFacility?.getDiagnostics() ?? null,
        listEvents: () => HorrorDirector.listEvents(),
        startExtinction: () => this.startExtinction(),
        restartGame: () => {
          this.returnToMenu();
          this.startNewGame();
        },
        triggerPowerSeq: () => this.beginPowerSequence(),
        getZone: () => this.getCurrentZoneId(),
        getPos: () => ({ x: Math.round(this.px * 100) / 100, y: Math.round(this.py * 100) / 100, z: Math.round(this.pz * 100) / 100 }),
        expansionStats: () => this.builtMap?.getExpansionDiagnostics() ?? null,
        anatomyStats: () => this.builtMap?.getAnatomyDiagnostics() ?? null,
        forceVisit: (zoneId: string, count: number) => this.builtMap?.forceAnatomyVisit(zoneId, count),
        setEnemyFree: (on: boolean) => {
          this.devEnemyFree = on;
          if (on) {
            for (const z of this.zombies) this.disposeZombieRig(z);
            this.zombies = [];
          }
        },
        setGodMode: (on: boolean) => {
          this.devGodMode = on;
          if (on) this.health = this.maxHealth;
        },
        setFreezeEnemies: (on: boolean) => {
          this.devFreezeEnemies = on;
        },
        setGraftsEnabled: (on: boolean) => {
          assetLibrary.graftsEnabled = on;
        },
        setNeutralLight: (on: boolean) => {
          this.devNeutralLight = on;
          this.devFogEnabled = !on;
          if (this.scene.fog instanceof THREE.FogExp2 && on) this.scene.fog.density = 0;
          this.groundFogGroup.visible = !on;
          if (this.ambientLight) this.ambientLight.intensity = on ? 1.65 : 0.35;
          if (this.hemiLight) this.hemiLight.intensity = on ? 1.35 : 0.32;
          if (this.headlamp && on) this.headlamp.intensity = 0;
        },
        triggerAnimDemo: (mode: 'hit' | 'death' | 'attack' | 'vault') => {
          const z = this.zombies[this.zombies.length - 1];
          if (!z) return;
          if (mode === 'hit') {
            z.hitFlash = 0.35;
            this.audio.playZombieHurt(z.archetype, { x: z.x, y: 1.4, z: z.z });
            if (z.rig.isGlb) playZombieAnim(z.rig, 'hit');
          } else if (mode === 'attack') {
            z.attackTimer = 0.92;
            this.audio.playZombieAttack(z.archetype, { x: z.x, y: 1.4, z: z.z });
            if (z.rig.isGlb) playZombieAnim(z.rig, 'attack');
          } else if (mode === 'death') {
            z.state = 'dying';
            z.deathTimer = 1.8;
            this.audio.playZombieDeath(z.archetype, { x: z.x, y: 1.1, z: z.z });
            if (z.rig.isGlb) playZombieAnim(z.rig, 'death');
          } else if (mode === 'vault') {
            const win = this.builtMap.windows[0];
            if (win) {
              z.windowRef = win;
              z.state = 'vaulting';
              z.vaultProgress = 0.05;
              z.vaultStartX = win.spec.x - win.spec.dirX * 0.85;
              z.vaultStartZ = win.spec.z - win.spec.dirZ * 0.85;
              z.x = z.vaultStartX;
              z.z = z.vaultStartZ;
              z.y = 0;
              z.yaw = Math.atan2(win.spec.dirX, win.spec.dirZ);
              this.audio.playZombieGroan(3.0, 0, z.archetype === 'hound', z.archetype, { x: z.x, y: 1.3, z: z.z });
            }
          }
        },
        getAmbienceState: () => this.audio.getExpansionAmbienceState(),
        diagnostics: () => assetLibrary.getDiagnostics(),
        stats: () => {
          const buf = new THREE.Vector2();
          this.renderer.getDrawingBufferSize(buf);
          let activeLights = 0;
          this.scene.traverse((o) => { if (o instanceof THREE.PointLight && o.visible) activeLights++; });
          return {
            calls: this.pipeline.lastRenderCalls || this.renderer.info.render.calls,
            tris: this.pipeline.lastTriangles || this.renderer.info.render.triangles,
            geometries: this.renderer.info.memory.geometries,
            textures: this.renderer.info.memory.textures,
            programs: this.renderer.info.programs?.length ?? 0,
            internalWidth: buf.x,
            internalHeight: buf.y,
            pixelRatio: this.renderer.getPixelRatio(),
            activePointLights: activeLights,
          };
        },
        coopState: () => ({
          role: this.coop.role,
          roomCode: this.coop.roomCode,
          connectedCount: this.coop.connectedCount,
          phase: this.phase,
          zombies: this.zombies.length,
          lastZSnapSeq: this.lastZSnapSeq,
          zsnapSeq: this.zsnapSeq,
          hostLoading: this.coop.isHostLoading(),
          watchdogTimeoutMs: this.coop.getActiveWatchdogTimeoutMs(),
          spawnSlot: this.coop.getSpawnSlotIndex(),
          playerPos: { x: round2(this.px), y: round2(this.py), z: round2(this.pz) },
          remoteAvatars: Array.from(this.remoteAvatars.entries()).map(([id, av]) => ({
            id,
            x: round2(av.group.position.x),
            z: round2(av.group.position.z),
            dist: round2(Math.hypot(av.group.position.x - this.px, av.group.position.z - this.pz)),
            visible: av.group.visible,
            state: av.state,
          })),
        }),
        enemySnapshot: () => this.zombies.map((z) => ({
          id: z.id,
          archetype: z.archetype,
          state: z.state,
          x: round2(z.x),
          z: round2(z.z),
          hp: Math.round(z.hp),
          maxHp: Math.round(z.maxHp),
        })),
        damageEnemy: (id: number, dmg: number, headshot = false) => {
          const z = this.zombies.find((e) => e.id === id);
          if (!z || z.state === 'dying') return { ok: false, killed: false };
          const killed = this.damageZombie(z, dmg, headshot, false, this.coop.localId);
          if (killed && this.coop.role === 'host') {
            this.coop.broadcast({
              type: 'zdie',
              zombieId: z.id,
              killerId: this.coop.localId,
              headshot,
              isKnife: false,
              x: round2(z.x),
              y: round2(z.y),
              z: round2(z.z),
            });
          }
          return { ok: true, killed, hp: Math.round(z.hp), state: z.state };
        },
        setVisualStyle: (style: 'ps2' | 'modern') => {
          this.settings.visualStyle = style;
          this.applyGraphicsSettings();
          this.pipeline.configure(this.effectiveTier, style);
          this.pipeline.setSize(
            Math.max(1, this.container.clientWidth || window.innerWidth || 1280),
            Math.max(1, this.container.clientHeight || window.innerHeight || 720)
          );
        },
        setWeapon: (id: WeaponId) => {
          if (!WEAPONS[id]) return false;
          this.giveWeapon(id);
          return this.activeWeapon?.defId === id;
        },
        fireShot: () => {
          this.fireCooldown = 0;
          this.reloadTimer = 0;
          this.fireActiveWeapon();
          return this.lastImpactSummary;
        },
        triggerReload: () => {
          if (!this.activeWeapon) return false;
          if (this.activeWeapon.mag >= this.getEffectiveMagSize(this.activeWeapon)) {
            this.activeWeapon.mag = Math.max(0, this.activeWeapon.mag - 1);
          }
          this.triggerReload();
          return this.reloadTimer > 0;
        },
        applyTestDamage: (dmg: number, fromX?: number, fromZ?: number) => {
          this.applyDamageToPlayer(dmg, fromX, fromZ);
          this.emitHud(true);
          return {
            hp: Math.round(this.health),
            damageAlpha: round2(this.damageAlpha),
            damageHitAngleDeg: Math.round((this.damageHitAngle * 180) / Math.PI),
            lowHpVignette: round2(this.lowHpVignette),
          };
        },
        setHorrorIntensity: (level: 'full' | 'moderate' | 'reduced') => {
          this.settings.horrorIntensity = level;
          this.emitHud(true);
          return this.settings.horrorIntensity;
        },
        setReducedMotion: (on: boolean) => {
          this.settings.reducedMotion = on;
          this.emitHud(true);
          return this.settings.reducedMotion;
        },
        resetAftermath: () => {
          this.particles.resetAftermath();
          return this.particles.getPoolStats();
        },
        getEnemyDetail: (id: number) => {
          const z = this.zombies.find((e) => e.id === id);
          if (!z) return null;
          return {
            id: z.id,
            archetype: z.archetype,
            state: z.state,
            hp: Math.round(z.hp),
            hitFlash: round2(z.hitFlash),
            impactTimer: round2(z.impactTimer ?? 0),
            staggerTimer: round2(z.staggerTimer ?? 0),
            lastHitZone: z.lastHitZone ?? null,
            collapsePitch: round2(z.collapsePitch ?? 0),
            collapseRoll: round2(z.collapseRoll ?? 0),
          };
        },
        triggerStressAudio: (x = 0, y = 0.8, z = 2.0) => {
          const pos = { x, y, z };
          this.audio.playExplosion(2.5, pos);
          this.audio.playZombieHurt('brute', pos, false);
          this.audio.playZombieDeath('hound', pos);
          this.audio.playZombieGroan(3.0, 0, false, 'walker', pos, false);
          return true;
        },
        playerHp: () => ({ hp: Math.round(this.health), maxHp: this.maxHealth }),
        setZoneAudio: (zoneId: string) => {
          this.audio.setZoneAcoustics(zoneId);
          return this.audio.getDeadAirTelemetry();
        },
        setAudioPrefs: (prefs: { creatureVolume?: number; reducedIntensity?: boolean; directionalCaptions?: boolean; ambienceVolume?: number; sfxVolume?: number; masterVolume?: number }) => {
          if (prefs.creatureVolume !== undefined) this.settings.creatureVolume = prefs.creatureVolume;
          if (prefs.reducedIntensity !== undefined) this.settings.audioReducedIntensity = prefs.reducedIntensity;
          if (prefs.directionalCaptions !== undefined) this.settings.directionalCaptions = prefs.directionalCaptions;
          if (prefs.ambienceVolume !== undefined) this.settings.ambienceVolume = prefs.ambienceVolume;
          if (prefs.sfxVolume !== undefined) this.settings.sfxVolume = prefs.sfxVolume;
          if (prefs.masterVolume !== undefined) this.settings.masterVolume = prefs.masterVolume;
          this.audio.setVolumes(this.settings.masterVolume, this.settings.sfxVolume, this.settings.musicVolume, this.settings.ambienceVolume, this.settings.uiVolume, this.settings.muted);
          this.audio.setAudioPreferences({
            creatureVolume: this.settings.creatureVolume,
            reducedIntensity: this.settings.audioReducedIntensity,
            directionalCaptions: this.settings.directionalCaptions,
          });
          return this.audio.getDeadAirTelemetry();
        },
        triggerDeadAirCue: (kind: string, ox = 3.5, oz = -1.5) => {
          const p = { x: this.px + ox, y: 1.4, z: this.pz + oz };
          switch (kind) {
            case 'wall_scratch': this.audio.playWallScratch(p); break;
            case 'underfloor_movement': this.audio.playUnderfloorMovement(p); break;
            case 'furniture_drag': this.audio.playFurnitureDrag(p); break;
            case 'independent_relay': this.audio.playIndependentRelay(p); break;
            case 'stalker_hunt': this.audio.playBlindStalkerHunt(p, Math.hypot(ox, oz)); break;
            case 'emergency_pa': this.audio.playEmergencyAnnouncement(p); break;
            case 'distant_distress': this.audio.playDistantDistress(p); break;
            case 'machinery_winddown': this.audio.playMachineryWindDown(true); break;
            case 'machinery_restart': this.audio.playMachineryWindDown(false); break;
            case 'mimic_step': this.audio.playMimicFootstep(this.px, this.pz, this.yaw, true, 1); break;
            case 'phantom_door': this.audio.playPhantomDoorCreak(p); break;
            case 'door_pressure': this.audio.playDoorPressure(p); break;
            default: break;
          }
          return this.audio.getDeadAirTelemetry();
        },
        getDeadAirTelemetry: () => this.audio.getDeadAirTelemetry(),
        setSilenceDuck: (duck: number | null) => {
          this.devSilenceOverride = duck;
          if (duck !== null) this.audio.setSilenceDuck(duck);
          return this.audio.getDeadAirTelemetry();
        },
        playSpatialProbe: (ox: number, oy: number, oz: number, occluded: boolean, asZombie = true) =>
          this.audio.playSpatialProbe({ x: this.px + ox, y: oy, z: this.pz + oz }, occluded, asZombie),
        runVoiceStressBurst: (count = 55) => this.audio.runVoiceStressBurst(count),
        getDirectorLog: () => [...this.horrorDirector.eventLog],
        getTriggeredDirectorLog: () => this.horrorDirector.getTriggeredLog(),
        getZoneLighting: () => ({
          zone: this.lastZoneLightId,
          flashlightIntensity: Math.round(this.headlamp.intensity * 100) / 100,
          flashlightAngle: Math.round(this.headlamp.angle * 100) / 100,
          flashlightDist: Math.round(this.headlamp.distance * 10) / 10,
          brightness: this.settings.brightness ?? 1.0,
          reducedFlashing: Boolean(this.settings.reducedFlashing),
        }),
        setBrightness: (v: number) => {
          this.settings.brightness = Math.max(0.65, Math.min(1.45, v));
          this.container.style.filter = `brightness(${this.settings.brightness})`;
          return this.settings.brightness;
        },
        setReducedFlashing: (on: boolean) => {
          this.settings.reducedFlashing = on;
          return this.settings.reducedFlashing;
        },
        getReleaseState: () => ({
          yaw: Math.round(this.yaw * 1000) / 1000,
          pitch: Math.round(this.pitch * 1000) / 1000,
          x: Math.round(this.px * 100) / 100,
          z: Math.round(this.pz * 100) / 100,
          hp: Math.round(this.health),
          round: this.round,
          activeWeapon: this.activeWeapon?.defId ?? null,
          mag: this.activeWeapon?.mag ?? 0,
          reserve: this.activeWeapon?.reserve ?? 0,
          slot: this.activeSlot,
          grenades: this.grenades,
          medkits: this.medkits,
          crouching: this.keys.has('KeyC'),
          sprinting: this.keys.has('ShiftLeft'),
          zombiesAlive: this.zombies.length,
          fogDensity: this.scene.fog instanceof THREE.FogExp2 ? Math.round(this.scene.fog.density * 10000) / 10000 : null,
        }),
        getDirectorState: () => ({ ...this.horrorDirector.state }),
        getCombatTelemetry: () => ({
          activeWeapon: this.activeWeapon?.defId ?? null,
          mag: this.activeWeapon?.mag ?? 0,
          reserve: this.activeWeapon?.reserve ?? 0,
          reloading: this.reloadTimer > 0,
          reloadProgress: this.reloadTimer > 0 ? round2(1 - this.reloadTimer / Math.max(0.05, this.reloadDuration)) : 0,
          recoilPitch: round2(this.recoilPitch),
          recoilYaw: round2(this.recoilYaw),
          recoilRoll: round2(this.recoilRoll),
          muzzleLightIntensity: round2(this.muzzleLight.intensity),
          damageAlpha: round2(this.damageAlpha),
          damageHitAngleDeg: Math.round((this.damageHitAngle * 180) / Math.PI),
          lowHpVignette: round2(this.lowHpVignette),
          horrorIntensity: this.settings.horrorIntensity ?? 'full',
          reducedMotion: Boolean(this.settings.reducedMotion),
          lastImpact: this.lastImpactSummary,
          pools: this.particles.getPoolStats(),
          audioIndoor: this.audio.getExpansionAmbienceState?.() ?? null,
        }),
      };
    }
  }

  private get activeWeapon(): WeaponInstance | null {
    return this.inventory[this.activeSlot] ?? null;
  }

  private loadMap(mapId: MapId): void {
    this.clearDynamicEntities();
    if (this.builtMap) {
      this.scene.remove(this.builtMap.root);
      this.builtMap.dispose();
    }
    if (this.particles) {
      this.particles.dispose();
    }
    this.needsStaticRender = true;

    this.currentMapId = mapId;
    this.blueprint = MAPS[mapId];
    this.scene.background = new THREE.Color(DEFAULT_LEVEL_FOG_COLOR);
    this.scene.fog = new THREE.FogExp2(DEFAULT_LEVEL_FOG_COLOR, getLevelFogDensity(this.blueprint.fogDensity, 1));

    // Clear old scene lights (except camera children)
    this.scene.children
      .filter((c) => c instanceof THREE.HemisphereLight || c instanceof THREE.AmbientLight || c instanceof THREE.DirectionalLight)
      .forEach((l) => this.scene.remove(l));

    // NZ-004B: Restrained chiaroscuro ambient fill — lets localized practical light pools
    // carve strong foreground / midground / background depth without universal darkness.
    this.ambientLight = new THREE.AmbientLight(this.blueprint.ambientColor, this.blueprint.ambientIntensity * 0.16);
    this.hemiLight = new THREE.HemisphereLight(this.blueprint.hemiSky, this.blueprint.hemiGround, this.blueprint.hemiIntensity * 0.17);
    this.scene.add(this.ambientLight);
    this.scene.add(this.hemiLight);
    this.rebuildGroundFogSheets();
    // Cool moon directional key light casting crisp courtyard shadows
    const moon = new THREE.DirectionalLight(0x8bb6e8, 1.15);
    moon.position.set(16, 28, -22);
    if (this.effectiveTier === 'high') {
      moon.castShadow = true;
      moon.shadow.mapSize.set(1024, 1024);
      moon.shadow.camera.near = 4;
      moon.shadow.camera.far = 68;
      moon.shadow.camera.left = -24;
      moon.shadow.camera.right = 24;
      moon.shadow.camera.top = 24;
      moon.shadow.camera.bottom = -24;
      moon.shadow.bias = -0.0004;
      moon.shadow.normalBias = 0.03;
    }
    this.scene.add(moon);

    if (this.staticBatch) {
      this.staticBatch.dispose();
      this.staticBatch = null;
    }
    this.builtMap = buildMap(this.blueprint, this.texFactory, this.effectiveTier !== 'low');
    bindHeightFogToObject(this.builtMap.root);
    // NZ-007: Safely batch immutable same-material static architecture meshes + freeze world matrices!
    const dynamicRoots = new Set<THREE.Object3D>([
      this.builtMap.powerSwitch.lever,
      this.builtMap.trap.arcGroup,
      ...this.builtMap.doors.map((d) => d.mesh),
      ...this.builtMap.windows.flatMap((w) => w.boards),
      ...this.builtMap.perkMachines.map((p) => p.light),
      ...(this.builtMap.mysteryBox.lid ? [this.builtMap.mysteryBox.lid] : []),
    ]);
    // Also exclude any mesh whose geometry/visibility changes in `updateDetail` (check `WorldDetail` animations by parent group)
    this.staticBatch = batchStaticWorldMeshes(this.builtMap.root, dynamicRoots);
    this.builtMap.root.add(this.staticBatch.group);
    this.builtMap.root.updateMatrixWorld(true);
    setSubtreeMatrixAutoSkip(this.staticBatch.group, true);
    this.builtMap.root.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.parent && !dynamicRoots.has(obj)) {
        let cur: THREE.Object3D | null = obj;
        while (cur) {
          if (dynamicRoots.has(cur) || cur.userData?.nzNoBatch || cur.name.includes('fan') || cur.name.includes('chain') || cur.name.includes('curtain') || cur.name.includes('beacon') || cur.name.includes('spark') || cur.name.includes('steam') || cur.name.includes('drip')) {
            return;
          }
          cur = cur.parent;
        }
        obj.matrixAutoUpdate = false;
      }
    });
    this.scene.add(this.builtMap.root);
    // NZ-007B: Zero-recompile fixed-size PointLight pool on medium/low (25 map lights -> 8 closest live lights!)
    for (const pl of this.pooledMapLights) this.scene.remove(pl);
    this.pooledMapLights = [];
    this.virtualMapLights = [];
    if (this.effectiveTier !== 'high') {
      this.builtMap.root.updateMatrixWorld(true);
      const found: THREE.PointLight[] = [];
      this.builtMap.root.traverse((o) => {
        if (o instanceof THREE.PointLight) found.push(o);
      });
      for (const pl of found) {
        pl.getWorldPosition(this.tmpLightPos);
        this.virtualMapLights.push({
          light: pl,
          wx: this.tmpLightPos.x,
          wy: this.tmpLightPos.y,
          wz: this.tmpLightPos.z,
          score: 0,
        });
        pl.parent?.remove(pl);
      }
      const POOL_SIZE = 8;
      for (let i = 0; i < POOL_SIZE; i++) {
        const slot = new THREE.PointLight(0x000000, 0, 10, 1.35);
        this.scene.add(slot);
        this.pooledMapLights.push(slot);
      }
    }
    if (this.watchingFacility) {
      this.scene.remove(this.watchingFacility.root);
      this.watchingFacility.dispose();
    }
    this.watchingFacility = new WatchingFacility();
    this.scene.add(this.watchingFacility.root);
    this.roomVisits.clear();
    this.visitedZones.clear();
    this.lastZoneId = 'bay';
    this.roomVisits.set('bay', 1);
    this.visitedZones.add('bay');
    this.peripheralAnchor.active = false;
    this.renderer.shadowMap.needsUpdate = true;
    this.lightning.reset(8.5);
    this.glitchPulse = 0;
    this.lightningFlash = 0;

    this.particles = new ParticleSystem(
      this.scene,
      this.effectiveTier === 'low' ? 120 : 240,
      this.texFactory.glowSpriteTex,
      this.texFactory.smokeSpriteTex
    );

    this.pathfinder = new FlowFieldPathfinder(
      this.blueprint.bounds.minX,
      this.blueprint.bounds.maxX,
      this.blueprint.bounds.minZ,
      this.blueprint.bounds.maxZ,
      1.0
    );
    this.pathfinder.bakeStaticObstacles(this.builtMap.staticColliders, 0.34);
    this.refreshDoorPathfinding();
    this.syncPhysicsColliders();
    this.px = this.blueprint.spawn.x;
    this.pz = this.blueprint.spawn.z;
    this.yaw = this.blueprint.spawn.yaw;
    this.pitch = 0;
  }

  private refreshDoorPathfinding(): void {
    const closedDoors: AABB[] = [];
    for (const d of this.builtMap.doors) {
      if (!d.opened) closedDoors.push(d.collider);
    }
    this.pathfinder.setDynamicObstacles(closedDoors, 0.2);
    this.pathfinder.updateGoal(this.px, this.pz, true);
    this.syncPhysicsColliders();
  }

  private syncPhysicsColliders(): void {
    if (!this.physics || !this.builtMap) return;
    const boxes: AABB[] = [...this.builtMap.staticColliders];
    for (const d of this.builtMap.doors) {
      if (!d.opened) boxes.push(d.collider);
    }
    this.physics.rebuildStaticColliders(boxes);
  }

  public startNewGame(mapId?: MapId, fromNetwork = false): void {
    this.audio.unlock();
    this.audio.playMenuClick();
    if (mapId && mapId !== this.currentMapId) {
      this.settings.mapId = mapId;
    }
    if (!fromNetwork && this.coop.role === 'host') {
      // Broadcast start + authoritative spawn slots BEFORE host's synchronous loadMap()!
      this.coop.broadcast({
        type: 'start',
        mapId: this.settings.mapId,
        difficulty: this.settings.difficulty,
        spawnSlots: this.coop.assignSpawnSlots(),
      });
    }
    this.loadMap(this.settings.mapId);
    this.downed = false;
    this.bleedoutTimer = 0;
    this.reviveHoldTargetId = null;
    this.reviveHoldProgress = 0;
    this.lastZSnapSeq = 0;
    this.zsnapSeq = 0;

    this.phase = 'playing';
    const slotOff = getSquadSpawnOffset(this.coop.getSpawnSlotIndex());
    this.px = this.blueprint.spawn.x + slotOff.dx;
    this.py = 0;
    this.pz = this.blueprint.spawn.z + slotOff.dz;
    this.pvy = 0;
    this.yaw = this.blueprint.spawn.yaw;
    this.pitch = 0;
    this.grounded = true;
    this.eyeHeight = PLAYER_EYE_HEIGHT;

    this.maxHealth = BASE_PLAYER_HEALTH;
    this.health = BASE_PLAYER_HEALTH;
    this.timeSinceHit = 10;
    this.stamina = 1.0;
    this.grenades = 2;
    this.medkits = DEFAULT_MEDKITS;
    this.revivesLeft = 3;
    this.perks.clear();
    this.points = 500;
    this.totalScore = 500;
    this.cheatBuffer = '';
    this.godMode = false;
    this.lastStepCycle = 0;
    this.wasExhausted = false;
    this.wasGrounded = true;
    this.fogBlend = 0;
    this.audio.setPaused(false);
    this.audio.setDarkFogMode(false, 0);
    this.kills = 0;
    this.headshots = 0;
    this.shotsFired = 0;
    this.shotsHit = 0;
    this.isNewHighScore = false;
    this.powerOn = false;
    this.boxState = 'idle';
    this.boxTimer = 0;
    this.clearBoxDisplay();
    this.damageAlpha = 0;
    this.damageHitAngle = 0;
    this.lowHpVignette = 0;
    this.burstShotCount = 0;
    this.recoilRoll = 0;
    this.particles.resetAftermath();
    this.healPulse = 0;
    this.nukeFlash = 0;
    this.screenShake = 0;
    this.explodeRoll = 0;
    this.powerDip = 0;
    this.nextBrownoutAt = this.worldTime + 28;
    this.reloadTimer = 0;
    this.fireCooldown = 0;
    this.popups = [];

    for (const k of Object.keys(this.activePowerUps) as PowerUpType[]) {
      this.activePowerUps[k] = 0;
    }

    // Starting loadout: IRONHAND M11 (classic M1911)
    this.inventory = [
      { defId: 'ironhand', mag: WEAPONS.ironhand.magSize, reserve: WEAPONS.ironhand.maxReserve, upgraded: false },
    ];
    this.activeSlot = 0;
    this.equipViewModel();

    this.round = 1;
    this.extinctionActive = false;
    this.horrorDirector.reset(12.0);
    this.audio.setSilenceDuck(0);
    this.startRound(1);
    this.requestPointerLockSafe();
    this.emitHud(true);
  }

  /**
   * PROJECT EXTINCTION — Single-Room 3-Minute Survival-Horror Vertical Slice.
   * Zero generic zombies: ONE towering rigged Antler Wraith (`THE OBSERVER`) stalks a
   * darkened, high-fog Loading Bay 04 + Ward 03 while the player restores power, endures
   * 90s of escalating psychological horror cues, and escapes through the Rail Yard gate.
   */
  public startExtinction(): void {
    this.startNewGame();
    this.extinctionActive = true;
    this.extinctionStage = 'find_power';
    this.extinctionHoldTimer = 90;
    this.extinctionNextCue = 10;
    this.zombiesToSpawn = 0;
    this.spawnTimer = 9999;
    this.isHoundRound = false;
    for (const z of this.zombies) this.disposeZombieRig(z);
    this.zombies = [];
    this.grenades = 1;
    this.medkits = 1;
    this.inventory = [
      { defId: 'ironhand', mag: WEAPONS.ironhand.magSize, reserve: 16, upgraded: false },
    ];
    this.activeSlot = 0;
    this.equipViewModel();
    this.fogBlend = 0.85;
    this.powerOn = false;
    this.audio.setDarkFogMode(true, 0.22);
    this.audio.setEnvironment(true, false);

    // Spawn a single towering rigged ANTLER WRAITH (`bloated`) watching from the dark Ward doorway
    const spawnWraith = (): void => {
      if (!this.extinctionActive || this.phase === 'menu') return;
      for (const z of this.zombies) this.disposeZombieRig(z);
      this.zombies = [];
      const rig = createZombieRig('bloated', this.settings.mapId);
      rig.root.position.set(-6.4, 0, -4.6);
      rig.root.rotation.y = 0.62;
      this.scene.add(rig.root);
      this.zombies.push({
        id: this.nextZombieId++,
        archetype: 'bloated',
        rig,
        x: -6.4,
        y: 0,
        z: -4.6,
        yaw: 0.62,
        hp: 2600,
        maxHp: 2600,
        speed: 2.35,
        damage: 45,
        state: 'chasing',
        windowRef: null,
        attackTimer: 0.8,
        boardTimer: 0,
        animPhase: 0,
        hitFlash: 0,
        deathTimer: 0,
        groanTimer: 6,
        vaultProgress: 0,
        vaultDuration: 1.2,
        vaultStartX: 0,
        vaultStartZ: 0,
        vaultDustDone: false,
        vaultPitch: 0,
        vaultRoll: 0,
        vaultScaleY: 1,
        vaultUndo: [],
        flankBias: 0,
        knockVX: 0,
        knockVZ: 0,
      });
    };
    if (assetLibrary.getDiagnostics().zombieClips.antler_wraith) {
      spawnWraith();
    } else {
      void assetLibrary.ensureZombie('antler_wraith').then(() => {
        if (this.extinctionActive && this.phase !== 'menu' && this.zombies.every((z) => !z.rig.isGlb)) {
          spawnWraith();
        }
      });
    }
    this.horrorDirector.reset(8.0);
    this.showBanner('EXTINCTION · SECTOR 04', 'RESTORE THE BREAKER · DO NOT LOOK AWAY', 4.0);
    this.emitHud(true);
  }

  private updateExtinctionSequence(dt: number): void {
    this.zombiesToSpawn = 0;
    this.extinctionNextCue -= dt;
    if (this.extinctionNextCue <= 0) {
      this.extinctionNextCue = 18 + Math.random() * 14;
      const ev: HorrorEventKind[] = ['dead_silence', 'walking_knocks', 'hatch_rattle', 'partition_breath', 'blackout'];
      const pick = ev[Math.floor(Math.random() * ev.length)];
      this.horrorDirector.trigger(pick, this.getHorrorCallbacks(), this.apparitionSlots.length);
    }
    if (this.extinctionStage === 'find_power' && this.powerOn) {
      this.extinctionStage = 'survive';
      this.extinctionHoldTimer = 90;
      this.showBanner('POWER ENGAGED', 'SURVIVE 90 SECONDS · RAIL YARD GATE SEALED', 3.4);
      this.horrorDirector.trigger('rail_release', this.getHorrorCallbacks(), this.apparitionSlots.length);
    } else if (this.extinctionStage === 'survive') {
      this.extinctionHoldTimer -= dt;
      if (this.extinctionHoldTimer <= 0) {
        this.extinctionStage = 'escape';
        const west = this.builtMap.doors.find((d) => d.spec.id === 'depot_west_gate');
        if (west) {
          west.opened = true;
          west.openProgress = 1;
          west.mesh.position.y = west.baseY + west.spec.height + 0.8;
          this.refreshDoorPathfinding();
        }
        this.audio.playPowerUp();
        this.showBanner('RAIL YARD OPEN', 'CROSS THE NORTH GATE TO ESCAPE', 4.0);
      }
    } else if (this.extinctionStage === 'escape' && this.pz < -7.8) {
      this.extinctionStage = 'won';
      this.audio.playPowerUp();
      this.showBanner('SURVIVED EXTINCTION', 'CONTAINMENT BREACHED · YOU MADE IT OUT', 6.0);
    }
  }

  public resumeGame(): void {
    if (this.phase !== 'paused') return;
    this.audio.unlock();
    this.audio.setPaused(false);
    this.audio.playMenuClick('confirm');
    this.phase = 'playing';
    this.lastTime = performance.now();
    this.requestPointerLockSafe();
    this.emitHud(true);
  }

  public pauseGame(): void {
    if (this.phase !== 'playing') return;
    this.phase = 'paused';
    this.needsStaticRender = true;
    this.audio.setPaused(true);
    this.audio.playMenuClick('back');
    this.mouseDownLeft = false;
    this.mouseDownRight = false;
    this.keys.clear();
    if (document.pointerLockElement === this.renderer.domElement) {
      document.exitPointerLock?.();
    }
    this.emitHud(true);
  }

  public returnToMenu(): void {
    this.audio.setPaused(false);
    this.audio.setDarkFogMode(false, 0);
    this.audio.setSilenceDuck(0);
    this.horrorDirector.reset(12.0);
    this.audio.playMenuClick('back');
    this.phase = 'menu';
    this.extinctionActive = false;
    this.menuRenderAccum = 1;
    this.needsStaticRender = true;
    this.fogBlend = 0;
    this.mouseDownLeft = false;
    this.mouseDownRight = false;
    this.keys.clear();
    if (document.pointerLockElement === this.renderer.domElement) {
      document.exitPointerLock?.();
    }
    this.clearDynamicEntities();
    this.weaponMount.visible = false;
    this.emitHud(true);
  }

  public previewMap(mapId: MapId): void {
    if (mapId === this.currentMapId) return;
    this.settings.mapId = mapId;
    this.loadMap(mapId);
    this.emitHud(true);
  }

  public updateSettings(next: GameSettings): void {
    const gfxChanged = next.graphics !== this.settings.graphics;
    const styleChanged = next.visualStyle !== this.settings.visualStyle;
    this.settings = { ...next };
    this.camera.fov = next.fov;
    this.camera.updateProjectionMatrix();
    this.touchControls.setSensitivity(next.touchSensitivity ?? 1.0);
    this.container.style.filter = `brightness(${next.brightness ?? 1.0})`;
    this.audio.setVolumes(
      next.masterVolume,
      next.sfxVolume,
      next.musicVolume,
      next.ambienceVolume,
      next.uiVolume,
      next.muted
    );
    this.audio.setAudioPreferences({
      creatureVolume: next.creatureVolume ?? 0.85,
      reducedIntensity: Boolean(next.audioReducedIntensity),
      directionalCaptions: Boolean(next.directionalCaptions),
    });
    if (gfxChanged || styleChanged) {
      if (next.graphics === 'auto' && gfxChanged) {
        this.autoQuality.reset();
      }
      this.effectiveTier = resolveEffectiveTier(next.graphics, this.autoQuality.tier);
      this.applyGraphicsSettings();
      this.pipeline.configure(this.effectiveTier, next.visualStyle);
      this.resize();
      this.renderer.shadowMap.needsUpdate = true;
    }
    this.needsStaticRender = true;
  }

  private applyGraphicsSettings(): void {
    const isPs2 = this.settings.visualStyle === 'ps2';
    document.body.classList.toggle('ps2-mode', isPs2);
    this.effectiveTier = resolveEffectiveTier(this.settings.graphics, this.autoQuality.tier);
    const w = Math.max(1, this.container.clientWidth || window.innerWidth || 1280);
    const h = Math.max(1, this.container.clientHeight || window.innerHeight || 720);

    let dpr: number;
    if (isPs2) {
      // Authentic PS2 ~480p-540p internal fill-rate cap (huge laptop GPU savings!)
      const capH = this.effectiveTier === 'high' ? 540 : this.effectiveTier === 'medium' ? 460 : 380;
      const maxScale = this.effectiveTier === 'high' ? 0.78 : this.effectiveTier === 'medium' ? 0.68 : 0.56;
      dpr = Math.max(0.45, Math.min(maxScale, capH / h));
      this.renderer.domElement.style.imageRendering = this.effectiveTier === 'low' ? 'pixelated' : 'auto';
    } else if (this.settings.graphics === 'auto') {
      // Aspect-preserving pixel budget (1080p -> 900p -> 720p -> 600p -> 540p), zero double DPR!
      dpr = computeBudgetPixelRatio(w, h, this.autoQuality.currentBudget.maxPixels, window.devicePixelRatio || 1, 1.5);
      this.renderer.domElement.style.imageRendering = 'auto';
    } else {
      dpr =
        this.effectiveTier === 'high'
          ? Math.min(window.devicePixelRatio || 1, 1.5)
          : this.effectiveTier === 'medium'
            ? Math.min(window.devicePixelRatio || 1, 1.25)
            : 1;
      this.renderer.domElement.style.imageRendering = 'auto';
    }
    this.renderer.setPixelRatio(dpr);
    this.renderer.shadowMap.enabled = this.effectiveTier === 'high';
    // Keep moon shadow map cached for static depot shadows; headlamp stays shadowless
    // so cached shadowMap.autoUpdate = false never freezes stale flashlight shadows or clips walls.
    if (this.headlamp) {
      this.headlamp.castShadow = false;
    }
    if (this.effectiveTier === 'high') {
      this.renderer.shadowMap.needsUpdate = true;
    }
  }

  private onWebGLContextLost = (ev: Event): void => {
    ev.preventDefault();
    this.webglLost = true;
    if (this.rafId !== 0) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
    if (!this.contextLostEl) {
      const el = document.createElement('div');
      el.setAttribute('role', 'alert');
      el.style.cssText = 'position:fixed;inset:0;z-index:9999;background:rgba(10,12,15,0.92);color:#e5e7eb;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;font-family:monospace;text-align:center;padding:24px;';
      el.innerHTML = '<h2 style="margin:0;color:#ef4444;letter-spacing:0.12em;">GRAPHICS CONTEXT LOST</h2><p style="margin:0;max-width:420px;opacity:0.85;">Your GPU driver reset or ran out of memory. Waiting for automatic recovery, or reload to continue.</p><button id="nz-ctx-reload" style="padding:8px 18px;background:#ef4444;color:#fff;border:0;cursor:pointer;font-weight:bold;">RELOAD GAME</button>';
      el.querySelector('#nz-ctx-reload')?.addEventListener('click', () => window.location.reload());
      document.body.appendChild(el);
      this.contextLostEl = el;
    }
  };

  private onWebGLContextRestored = (): void => {
    this.webglLost = false;
    this.contextLostEl?.remove();
    this.contextLostEl = null;
    this.applyGraphicsSettings();
    this.pipeline.configure(this.effectiveTier, this.settings.visualStyle);
    this.resize();
    this.renderer.shadowMap.needsUpdate = true;
    this.needsStaticRender = true;
    this.framePacer.reset();
    this.lastTime = performance.now();
    if (!this.disposed && !this.tabHidden && this.rafId === 0) {
      this.rafId = requestAnimationFrame(this.loop);
    }
  };

  public requestPointerLockSafe(): void {
    const el = this.renderer.domElement as HTMLCanvasElement & {
      requestPointerLock?: (opts?: { unadjustedMovement?: boolean }) => Promise<void> | void;
    };
    if (!el.requestPointerLock) return;
    try {
      // Request raw unadjusted movement to prevent OS pointer acceleration / DPI jump spikes
      const p = el.requestPointerLock({ unadjustedMovement: true });
      if (p && typeof p.catch === 'function') {
        p.catch(() => {
          try {
            const fallback = el.requestPointerLock?.();
            if (fallback && typeof fallback.catch === 'function') fallback.catch(() => {});
          } catch {
            // Ignore pointer lock rejection in headless/automated browsers
          }
        });
      }
    } catch {
      try {
        const fallback = el.requestPointerLock();
        if (fallback && typeof fallback.catch === 'function') fallback.catch(() => {});
      } catch {
        // Ignore pointer lock rejection in headless/automated browsers
      }
    }
  }

  private startRound(num: number, fromNetwork = false): void {
    this.round = num;
    this.isHoundRound = num % 5 === 0;
    if (!fromNetwork || this.zombiesToSpawn === 0) {
      this.zombiesToSpawn = computeZombiesInRound(num, this.isHoundRound);
    }
    if (!fromNetwork && this.coop.role === 'host') {
      this.coop.broadcast({ type: 'round', round: num, zombiesToSpawn: this.zombiesToSpawn });
    }
    this.spawnTimer = 1.4;
    this.roundFlash = true;
    if (this.roundFlashTimer !== null) window.clearTimeout(this.roundFlashTimer);
    this.roundFlashTimer = window.setTimeout(() => {
      this.roundFlashTimer = null;
      this.roundFlash = false;
    }, 650);

    // Reset barricade repair caps & grant +2 grenades (up to max)
    for (const w of this.builtMap.windows) w.repairedThisRound = 0;
    if (num > 1) {
      this.grenades = Math.min(MAX_GRENADES, this.grenades + 2);
      this.pushPopup(`ROUND ${num}`, 'round', '#ef4444');
    }

    const heavyFog = isFifthRoundFog(num);
    this.audio.setDarkFogMode(heavyFog, heavyFog ? 0.14 : 0);
    if (heavyFog) {
      this.lightning.triggerStrike(0.3, this.settings.reducedMotion ? 0.45 : 1.0);
      this.glitchPulse = Math.max(this.glitchPulse, 0.22);
      this.horrorDirector.trigger('blackout', {
        onPowerFail: (isOff) => this.audio.playPowerFail(isOff),
      });
    }
    this.audio.playRoundChange(this.isHoundRound);
    this.showBanner(
      heavyFog ? `ROUND ${num} · THE FALSE HUMAN` : `ROUND ${num}`,
      heavyFog ? '3X FOG · ARC-IMMUNE PREDATORS · MAX AMMO REWARD' : this.blueprint.name,
      heavyFog ? 3.4 : 3.0
    );
  }

  private equipViewModel(): void {
    if (this.viewModel) {
      this.weaponMount.remove(this.viewModel.root);
      this.viewModel = null;
    }
    const inst = this.activeWeapon;
    if (!inst) return;
    const hadGlb = assetLibrary.hasWeapon(inst.defId);
    this.viewModel = buildWeaponModel(
      inst.defId,
      inst.upgraded,
      this.texFactory.papCamoTex,
      false,
      this.texFactory.glowSpriteTex
    );
    this.viewModel.root.position.copy(this.viewModel.hipOffset);
    this.viewModel.root.rotation.copy(this.viewModel.hipRot);
    this.weaponMount.add(this.viewModel.root);
    this.weaponMount.visible = this.phase === 'playing' || this.phase === 'reviving';
    this.reloadTimer = 0;
    if (!hadGlb) {
      const wantedId = inst.defId;
      void assetLibrary.ensureWeaponById(wantedId).then(() => {
        if (
          this.activeWeapon?.defId === wantedId &&
          (this.phase === 'playing' || this.phase === 'reviving') &&
          assetLibrary.hasWeapon(wantedId)
        ) {
          this.equipViewModel();
        }
      });
    }
  }

  private disposeZombieRig(z: ZombieEntity): void {
    this.scene.remove(z.rig.root);
    if (z.rig.mixer) {
      z.rig.mixer.stopAllAction();
      z.rig.mixer.uncacheRoot(z.rig.root);
    }
    if (z.rig.skinnedSkeletons) {
      for (let i = 0; i < z.rig.skinnedSkeletons.length; i++) {
        z.rig.skinnedSkeletons[i].dispose();
      }
    }
    if (z.rig.ownsMaterials !== false) {
      z.rig.bodyMaterials.forEach((m) => m.dispose());
    }
  }

  private clearDynamicEntities(): void {
    for (const z of this.zombies) this.disposeZombieRig(z);
    this.zombies = [];

    for (const p of this.powerUps) this.scene.remove(p.mesh);
    this.powerUps = [];

    for (const g of this.thrownGrenades) {
      this.scene.remove(g.mesh);
      this.physics?.removeBody(g.body);
    }
    this.thrownGrenades = [];
    this.physics?.clearDynamic();

    this.clearBoxDisplay();
  }

  private clearBoxDisplay(): void {
    if (this.boxDisplayMesh) {
      this.builtMap?.mysteryBox.displayMount.remove(this.boxDisplayMesh);
      this.boxDisplayMesh = null;
    }
  }

  private addPoints(amount: number, showPopup = true, label?: string): void {
    const diffMult = DIFFICULTIES[this.settings.difficulty].pointsMult;
    const doubleMult = this.activePowerUps.double_points > 0 ? 2 : 1;
    const total = Math.round(amount * diffMult * doubleMult);
    this.points += total;
    this.totalScore += total;
    if (showPopup && total > 0) {
      this.pushPopup(label ?? `+${total}`, 'points', doubleMult > 1 ? '#fde047' : '#fbbf24');
    }
  }

  private pushPopup(text: string, kind: HudPopup['kind'], color: string): void {
    this.popups.push({ id: this.nextPopupId++, text, kind, color, life: kind === 'powerup' ? 2.4 : 1.05 });
    if (this.popups.length > 7) this.popups.shift();
  }

  private showBanner(text: string, subtext: string | null, duration = 2.6): void {
    this.bannerText = text;
    this.bannerSubtext = subtext;
    this.bannerTimer = duration;
    this.bannerAlpha = 1;
  }

  private loop = (now: number): void => {
    if (this.disposed || this.tabHidden || this.webglLost) return;
    this.rafId = requestAnimationFrame(this.loop);

    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const cap = this.settings.frameCap ?? '60';
    if (this.phase === 'playing' && cap !== 'uncapped') {
      const paced = this.framePacer.step(rawDt, cap === '30' ? 30 : 60);
      if (!paced) return;
      this.tickFrame(paced.simDt, paced.intervalDt);
      return;
    }
    this.framePacer.reset();
    const dt = Math.min(0.05, Math.max(0.001, rawDt));
    this.tickFrame(dt, rawDt);
  };

  private tickFrame(dt: number, rawDt: number): void {

    // Paused / Game Over: zero unnecessary simulation or GPU rendering once static frame is shown!
    if (this.phase === 'paused' || this.phase === 'gameover') {
      if (this.needsStaticRender) {
        this.needsStaticRender = false;
        this.pipeline.render();
      }
      return;
    }

    // Menu phase: cap smooth orbiting camera & atmosphere to 30 FPS (cuts idle GPU/power usage in half)
    if (this.phase === 'menu') {
      this.menuRenderAccum += rawDt;
      if (this.menuRenderAccum < 1 / 30 && !this.needsStaticRender) return;
      const menuDt = Math.min(0.08, this.menuRenderAccum);
      this.menuRenderAccum = 0;
      this.needsStaticRender = false;
      this.worldTime += menuDt;
      this.menuTime += menuDt * (this.settings.reducedMotion ? 0.25 : 1);
      if (assetLibrary.hasPendingWarm()) {
        assetLibrary.prewarmStep(this.renderer, this.scene, this.camera);
      }
      this.updateAtmosphere(menuDt);
      const mc = this.blueprint.menuCamera;
      this.camera.position.set(
        mc.centerX + Math.cos(this.menuTime * 0.22) * mc.radiusX,
        mc.height + Math.sin(this.menuTime * 0.35) * 0.25,
        mc.centerZ + Math.sin(this.menuTime * 0.22) * mc.radiusZ
      );
      this.camera.lookAt(mc.centerX, mc.lookY, mc.centerZ);
      this.weaponMount.visible = false;
      this.pipeline.setDreadState({
        fogBlend: this.fogBlend,
        hpRatio: 1,
        hitPulse: 0,
        downed: false,
        lightningFlash: this.lightningFlash,
        glitchPulse: 0,
        reducedMotion: this.settings.reducedMotion,
        worldTime: this.worldTime,
      });
      this.pipeline.render();
      return;
    }

    this.fpsAccum += dt;
    this.fpsFrames++;
    if (this.fpsAccum >= 0.5) {
      this.currentFps = Math.round(this.fpsFrames / this.fpsAccum);
      this.fpsAccum = 0;
      this.fpsFrames = 0;
    }

    this.worldTime += dt;
    this.devFrameCount++;
    if (assetLibrary.hasPendingWarm()) {
      assetLibrary.prewarmStep(this.renderer, this.scene, this.camera);
    }
    // Periodic static shadow refresh (1.2s cadence during active combat instead of every single frame!)
    if (this.effectiveTier === 'high' && this.renderer.shadowMap.enabled) {
      this.shadowUpdateAccum += dt;
      if (this.shadowUpdateAccum >= 1.2) {
        this.shadowUpdateAccum = 0;
        this.renderer.shadowMap.needsUpdate = true;
      }
    }
    // Adaptive Auto quality governor (ignores loading, warming, hidden tabs, pause)
    if (this.settings.graphics === 'auto' && this.phase === 'playing') {
      const targetFps = this.settings.frameCap === '30' ? 30 : 60;
      const ev = this.autoQuality.recordFrame(rawDt, targetFps, assetLibrary.hasPendingWarm());
      if (ev.changed) {
        this.effectiveTier = ev.tier;
        this.applyGraphicsSettings();
        this.pipeline.configure(ev.tier, this.settings.visualStyle);
        this.resize();
      }
    }
    this.updateAtmosphere(dt);

    if (this.phase === 'playing' || this.phase === 'reviving') {
      this.weaponMount.visible = true;
      if (this.phase === 'reviving') {
        this.reviveTimer -= dt;
        this.damageAlpha = Math.max(0.25, this.reviveTimer / 2.2);
        this.camera.rotation.z = Math.sin(this.worldTime * 8) * 0.08 * Math.min(1, this.reviveTimer);
        if (this.reviveTimer <= 0) {
          this.phase = 'playing';
          this.health = this.maxHealth;
          this.damageAlpha = 0;
          this.healPulse = 1;
          this.camera.rotation.z = 0;
          this.pushPopup('SELF-REVIVED!', 'powerup', '#38bdf8');
        }
      } else {
        this.updatePlayer(dt);
        this.updateWeapon(dt);
        this.interactAccum += dt;
        if (this.interactAccum >= 0.08) {
          this.interactAccum = 0;
          this.updateInteraction();
        }
      }
      this.updateDoorsAndWorld(dt);
      this.updateWaveSpawner(dt);
      this.updateZombies(dt);
      this.updatePowerUps(dt);
      this.updateGrenades(dt);
      this.physics.step(dt);
      this.updateCoop(dt);
      this.updateRemoteAvatars(dt);
      this.particles.update(dt);
      this.updateTimersAndFeedback(dt);
    }

    this.pipeline.setDreadState({
      fogBlend: this.fogBlend,
      eventFog: this.horrorDirector.state.eventFog,
      blackout: this.horrorDirector.state.blackout,
      hpRatio: this.maxHealth > 0 ? this.health / this.maxHealth : 1,
      hitPulse: this.damageAlpha,
      downed: this.downed,
      lightningFlash: this.lightningFlash,
      glitchPulse: this.glitchPulse,
      reducedMotion: this.settings.reducedMotion,
      worldTime: this.worldTime,
    });
    this.pipeline.render();

    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.05) {
      this.hudEmitAccum = 0;
      this.emitHud(false);
    }
  };

  private updateAtmosphere(dt: number): void {
    // Permanent default atmosphere = former Round 5 dark slate-blue fog (constant on every level!)
    // Every 5th round (5, 10, 15, ...) smoothly multiplies fog density by 10x.
    const heavyFog = isFifthRoundFog(this.round);
    const targetBlend = heavyFog ? 1 : 0;
    const blendRate = heavyFog ? 0.55 : 0.42;
    this.fogBlend = THREE.MathUtils.lerp(this.fogBlend, targetBlend, Math.min(1, dt * blendRate));
    if (Math.abs(this.fogBlend - targetBlend) < 0.002) this.fogBlend = targetBlend;

    // Track quiet anticipation window (resets on gunfire, muzzle flash or taking damage!)
    if (this.muzzleLight.intensity > 0.25 || this.damageAlpha > 0.05) {
      this.timeSinceCombatSec = 0;
    } else {
      this.timeSinceCombatSec += dt;
    }

    // Intensity-paced Horror Director powered by live TensionModel + full 26-event EventRegistry (NZ-006B)
    const directorActive = this.phase === 'playing' || this.phase === 'reviving';
    const curZone = this.getCurrentZoneId();
    const justChangedRoom = curZone !== this.lastZoneId;
    if (justChangedRoom) {
      this.lastZoneId = curZone;
      this.roomVisits.set(curZone, (this.roomVisits.get(curZone) ?? 0) + 1);
      this.visitedZones.add(curZone);
      // NZ-006B: Removed duplicate unconditional displaceZoneProp()!
      // Single canonical displacement path runs STRICTLY via HorrorDirector + frustum/LOS/cooldown gates.
    }
    const visits = this.roomVisits.get(curZone) ?? 1;
    const moving = this.keys.has('KeyW') || this.keys.has('KeyA') || this.keys.has('KeyS') || this.keys.has('KeyD') || Math.hypot(this.touchMoveX, this.touchMoveY) > 0.1;
    const yawDelta = Math.abs(Math.atan2(Math.sin(this.yaw - this.lastYaw), Math.cos(this.yaw - this.lastYaw)));
    this.lastYaw = this.yaw;
    this.lookStillSec = !moving && yawDelta < 0.015 ? this.lookStillSec + dt : 0;
    if (directorActive && moving) {
      this.watchingFacility?.recordPlayerCrumb(this.px, this.pz, this.yaw, curZone);
    }

    // Update live camera frustum ONCE per tick (zero allocations!) using FULL Box3 bounding volumes (NZ-007)
    this.camera.updateMatrixWorld(false);
    this.tmpProjMat.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse);
    this.tmpFrustum.setFromProjectionMatrix(this.tmpProjMat);
    const isBoxVis = (box: THREE.Box3): boolean => this.tmpFrustum.intersectsBox(box);
    const canDisplaceZoneId = this.watchingFacility?.findUnobservedDisplacementZone(curZone, this.visitedZones, isBoxVis) ?? null;
    const eligiblePhantomDoorId = this.watchingFacility?.pickPhantomDoorBehindPlayer(this.px, this.pz, this.yaw, isBoxVis, 2.5, 14.0, curZone) ?? null;

    // Live LOS/gaze checks for #1 (vanish when looked away), #8 (peripheral retreat from light), #9 (dormant approach)
    const fwdX = -Math.sin(this.yaw);
    const fwdZ = -Math.cos(this.yaw);
    let lookingAtApparition = false;
    let lookedAwayFromApparition = false;
    const activeSlot = this.horrorDirector.state.silhouetteSlot;
    if (activeSlot >= 0 && !this.horrorDirector.state.silhouettePeripheral) {
      const sl = this.apparitionSlots[activeSlot % this.apparitionSlots.length];
      const dx = sl.x - this.px;
      const dz = sl.z - this.pz;
      const len = Math.max(0.001, Math.hypot(dx, dz));
      const dot = (dx * fwdX + dz * fwdZ) / len;
      if (dot > 0.62 && len < 26) lookingAtApparition = true;
      if (dot < 0.25) lookedAwayFromApparition = true;
    }
    let illuminatingSilhouette = false;
    if (this.horrorDirector.state.silhouettePeripheral && this.peripheralAnchor.active && this.devFlashlightEnabled && !this.devNeutralLight) {
      const dx = this.peripheralAnchor.x - this.px;
      const dz = this.peripheralAnchor.z - this.pz;
      const len = Math.max(0.001, Math.hypot(dx, dz));
      const dot = (dx * fwdX + dz * fwdZ) / len;
      if (dot > 0.80 && len < 16) illuminatingSilhouette = true;
    }
    const distToDormant = Math.hypot(this.dormantPos.x - this.px, this.dormantPos.z - this.pz);

    const aw = this.activeWeapon;
    const ammoRatio = aw ? Math.min(1, (aw.mag + aw.reserve) / Math.max(1, WEAPONS[aw.defId].magSize * 3)) : 1;
    const hasSealedDoor = this.builtMap.doors.some((d) => !d.opened);
    const hd = this.horrorDirector.update(
      dt,
      directorActive,
      this.round,
      this.fogBlend,
      this.settings.reducedMotion,
      this.getHorrorCallbacks(),
      this.apparitionSlots.length,
      {
        hasSealedDoor,
        hasRoomRevisit: visits >= 2,
        canDisplaceZoneId,
        eligiblePhantomDoorId,
        lookingAtApparition,
        lookedAwayFromApparition,
        illuminatingSilhouette,
        distToDormant,
        tension: {
          zoneId: curZone,
          timeSinceCombatSec: this.timeSinceCombatSec,
          activeEnemies: this.zombies.length,
          remainingEnemies: this.zombies.length + this.zombiesToSpawn,
          hpRatio: this.maxHealth > 0 ? this.health / this.maxHealth : 1,
          ammoRatio,
          round: this.round,
          powerOn: this.powerOn,
          fogBlend: this.fogBlend,
          playerSpeed: moving ? (this.keys.has('ShiftLeft') ? 5.2 : 3.2) : 0,
          teammatesNearby: this.remoteAvatars.size,
          roomVisits: visits,
          justChangedRoom,
          flashlightOn: this.devFlashlightEnabled && !this.devNeutralLight,
          lookStillSec: this.lookStillSec,
          enemyFreeMode: this.devEnemyFree,
        },
      }
    );
    this.audio.setSilenceDuck(this.devSilenceOverride !== null ? this.devSilenceOverride : directorActive ? hd.silenceDuck : 0);
    this.audio.setCombatState(this.countAliveZombies() > 0 && this.timeSinceHit < 8.0, hd.tensionScore);
    if (hd.rumbleShake > 0.02 && !this.settings.reducedMotion) {
      this.screenShake = Math.max(this.screenShake, hd.rumbleShake * 0.09);
    }

    for (const l of this.builtMap.lights) {
      const targetColor = this.powerOn ? l.powerColor : l.baseColor;
      l.light.color.setHex(targetColor).lerp(this.coolTint, 0.42);
      l.bulbMat.color.setHex(targetColor).lerp(this.coolTint, 0.38);
      (l.halo.material as THREE.SpriteMaterial).color.setHex(targetColor).lerp(this.coolTint, 0.38);

      let mult = l.requiresPower && !this.powerOn ? 0.32 : 1.0;
      if (l.flicker && !this.settings.reducedMotion) {
        const wave = Math.sin(this.worldTime * 9.5 + l.phase) * Math.sin(this.worldTime * 23 + l.phase);
        if (wave > 0.72) mult *= 0.38;
      }
      if (heavyFog && !this.settings.reducedMotion && Math.random() < 0.02) {
        mult *= 0.26 + Math.random() * 0.22;
      }
      // Drop ceiling/bay lights heavily during blackout events + subtle drift on environmental_change
      mult *= Math.max(0.06, 1 - hd.blackout * 0.92);
      if (hd.envFlickerShift > 0.02 && !this.settings.reducedMotion) {
        mult *= 1 - hd.envFlickerShift * (0.25 + 0.2 * Math.sin(this.worldTime * 13.4 + l.phase));
      }
      mult *= THREE.MathUtils.lerp(0.52, 0.32, this.fogBlend);
      l.light.intensity = l.baseIntensity * mult;
    }

    // NZ-007B: Feed the 8 closest/strongest live map lights into the fixed-count GPU pool (zero shader recompiles!)
    if (this.pooledMapLights.length > 0 && this.virtualMapLights.length > 0) {
      const vl = this.virtualMapLights;
      for (let i = 0; i < vl.length; i++) {
        const v = vl[i];
        const inten = v.light.intensity;
        if (inten <= 0.01) { v.score = -1; continue; }
        const dx = v.wx - this.px;
        const dz = v.wz - this.pz;
        const distSq = dx * dx + dz * dz;
        const maxR = Math.max(8, v.light.distance + 8);
        v.score = distSq > maxR * maxR ? -1 : inten / (4.0 + distSq);
      }
      // Simple partial selection sort for top-K (zero GC allocations!)
      const k = Math.min(this.pooledMapLights.length, vl.length);
      for (let s = 0; s < k; s++) {
        let bestIdx = s;
        for (let j = s + 1; j < vl.length; j++) {
          if (vl[j].score > vl[bestIdx].score) bestIdx = j;
        }
        if (bestIdx !== s) {
          const tmp = vl[s]; vl[s] = vl[bestIdx]; vl[bestIdx] = tmp;
        }
        const slot = this.pooledMapLights[s];
        const src = vl[s];
        if (src.score > 0) {
          slot.position.set(src.wx, src.wy, src.wz);
          slot.color.copy(src.light.color);
          slot.intensity = src.light.intensity;
          slot.distance = src.light.distance;
          slot.decay = src.light.decay;
        } else {
          slot.intensity = 0;
        }
      }
    }

    // Update animated swirling multi-layer height-fog shader uniforms (1 CPU write/frame)
    updateHeightFogUniforms(this.worldTime, this.fogBlend, hd.eventFog);

    // Procedural storm lightning bolts exposing silhouettes through dark fog
    const stormActive = this.phase === 'playing' || this.phase === 'menu' || this.phase === 'reviving';
    this.lightningFlash = this.lightning.update(dt, Math.min(1, this.fogBlend + hd.eventFog * 0.5), this.settings.reducedMotion, stormActive);

    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.setHex(DEFAULT_LEVEL_FOG_COLOR);
      if (this.lightningFlash > 0.01) {
        // Brief cold-slate sky illumination lifts silhouettes out of the darkness
        this.scene.fog.color.lerp(this.coolTint, this.lightningFlash * 0.48);
      }
      if (this.scene.background instanceof THREE.Color) {
        this.scene.background.copy(this.scene.fog.color);
      }
      const normalDensity = getLevelFogDensity(this.blueprint.fogDensity, 1) * 1.12;
      const surgeDensity = getLevelFogDensity(this.blueprint.fogDensity, 5);
      const targetDensity = this.devFogEnabled
        ? THREE.MathUtils.lerp(normalDensity, surgeDensity, Math.min(1, this.fogBlend + hd.eventFog * 0.65))
        : 0;
      this.scene.fog.density = this.devFogEnabled
        ? THREE.MathUtils.lerp(this.scene.fog.density, targetDensity, Math.min(1, dt * 1.4))
        : 0;
    }
    if (this.ambientLight) {
      const blkMult = 1 - hd.blackout * 0.68;
      this.ambientLight.intensity =
        this.blueprint.ambientIntensity *
        (THREE.MathUtils.lerp(0.26, 0.13, this.fogBlend) * blkMult + this.lightningFlash * 0.58);
    }
    if (this.hemiLight) {
      const blkMult = 1 - hd.blackout * 0.7;
      this.hemiLight.intensity =
        this.blueprint.hemiIntensity *
        (THREE.MathUtils.lerp(0.24, 0.12, this.fogBlend) * blkMult + this.lightningFlash * 0.68);
    }

    // Drive generative FM/granular drone from dark fog + blackout + low health + power state
    if (this.phase === 'playing' || this.phase === 'reviving') {
      const hpRatio = this.maxHealth > 0 ? this.health / this.maxHealth : 1;
      const lowHpDread = Math.max(0, (0.45 - hpRatio) / 0.45);
      const powerDread = this.powerOn ? 0 : 0.25;
      this.audio.setDreadLevel(Math.min(1, Math.max(this.fogBlend, hd.blackout * 0.9, hd.eventFog * 0.75, lowHpDread * 0.85, powerDread, this.downed ? 0.95 : 0)));
    } else {
      this.audio.setDreadLevel(0);
    }
    if (this.headlamp) {
      const zl = resolveZoneLighting(this.getCurrentZoneId());
      this.lastZoneLightId = zl.id;
      const rf = Boolean(this.settings.reducedFlashing);
      const flick = rf ? 1.0 : 1 - hd.flashlightFlicker * 0.78;
      const baseInt = this.extinctionActive ? zl.flashlightIntensity * 0.92 : zl.flashlightIntensity;
      this.headlamp.intensity = this.devNeutralLight || !this.devFlashlightEnabled
        ? 0
        : THREE.MathUtils.lerp(
            this.headlamp.intensity,
            baseInt * THREE.MathUtils.lerp(1.0, 1.22, this.fogBlend) * (1 + hd.blackout * (rf ? 0.04 : 0.14)) * flick,
            Math.min(1, dt * 8)
          );
      this.headlamp.color.lerp(this.tmpZoneFlash.setHex(zl.flashlightColor), Math.min(1, dt * 2.5));
      this.headlamp.angle = THREE.MathUtils.lerp(this.headlamp.angle, zl.flashlightAngle, Math.min(1, dt * 2.5));
      this.headlamp.distance = THREE.MathUtils.lerp(
        this.headlamp.distance,
        THREE.MathUtils.lerp(zl.flashlightDistance, Math.max(15, zl.flashlightDistance - 6), Math.min(1, this.fogBlend + hd.eventFog * 0.5)),
        Math.min(1, dt * 2.5)
      );
      if (this.ambientLight && !this.devNeutralLight) {
        this.ambientLight.color.lerp(this.tmpZoneCol.setHex(zl.ambientColor), Math.min(1, dt * 2.0));
        this.ambientLight.intensity = THREE.MathUtils.lerp(
          this.ambientLight.intensity,
          zl.ambientIntensity * (this.powerOn ? 1.0 : 0.78) * (1 - hd.blackout * (rf ? 0.25 : 0.52)),
          Math.min(1, dt * 2.2)
        );
      }
      if (this.hemiLight && !this.devNeutralLight) {
        this.hemiLight.color.lerp(this.tmpZoneSky.setHex(zl.hemiSky), Math.min(1, dt * 2.0));
        this.hemiLight.groundColor.lerp(this.tmpZoneGnd.setHex(zl.hemiGround), Math.min(1, dt * 2.0));
      }
      if (!this.settings.reducedMotion && this.phase === 'playing') {
        this.headlamp.target.position.x = Math.sin(this.worldTime * 0.9) * 0.18;
        this.headlamp.target.position.y = -0.14 + Math.cos(this.worldTime * 1.25) * 0.1;
      } else {
        this.headlamp.target.position.set(0, -0.14, -11);
      }
    }

    // Update pulsing biological nightmare shader uniforms (intensity-scaled)
    updateOrganicUniforms(this.worldTime, this.settings.horrorIntensity ?? 'full');
    if (this.mimicCueCooldown > 0) this.mimicCueCooldown -= dt;
    if (this.extinctionActive && this.phase === 'playing') {
      this.updateExtinctionSequence(dt);
    }

    // Permanent drifting Round-5 ground fog banks (thickens during 10x fog rounds)
    this.groundFogGroup.visible = !this.devNeutralLight && this.devFogEnabled;
    if (this.devNeutralLight) {
      if (this.ambientLight) this.ambientLight.intensity = 1.65;
      if (this.hemiLight) this.hemiLight.intensity = 1.35;
      if (this.scene.fog instanceof THREE.FogExp2) this.scene.fog.density = 0;
    }
    if (this.groundFogMat) {
      this.groundFogMat.opacity = THREE.MathUtils.lerp(0.28, 0.62, this.fogBlend);
      this.groundFogMat.color.setHex(0x253242);
      if (!this.settings.reducedMotion) {
        for (const s of this.groundFogSheets) {
          s.mesh.position.x = s.baseX + Math.sin(this.worldTime * s.speed + s.phase) * 2.8;
          s.mesh.position.z = s.baseZ + Math.cos(this.worldTime * s.speed * 0.78 + s.phase) * 2.4;
          s.mesh.rotation.z += s.rotSpeed * dt;
          // NZ-007D: Cull distant ground fog sheets outside sightline to curb native-720p alpha overdraw!
          const dxF = s.mesh.position.x - this.px;
          const dzF = s.mesh.position.z - this.pz;
          s.mesh.visible = dxF * dxF + dzF * dzF <= 28 * 28;
        }
      }
    }

    // Slowly drift ambient dust/ash motes (throttled to 30 Hz to cut GPU buffer uploads in half)
    this.dustAccum += dt;
    if (this.dustAccum >= 1 / 30) {
      const ddt = this.dustAccum;
      this.dustAccum = 0;
      const posAttr = this.builtMap.dustPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      const moteDrift = heavyFog ? 0.14 : 0.08;
      for (let i = 1; i < arr.length; i += 3) {
        arr[i] += Math.sin(this.worldTime * 0.6 + i) * moteDrift * ddt;
        if (arr[i] > 5.0) arr[i] = 0.6;
        if (arr[i] < 0.5) arr[i] = 4.6;
      }
      posAttr.needsUpdate = true;
    }

    // Spin Pack-a-Punch core crystal
    this.builtMap.packAPunch.coreMesh.rotation.y += dt * (this.powerOn ? 2.4 : 0.4);
    this.builtMap.packAPunch.coreMesh.rotation.x += dt * (this.powerOn ? 1.1 : 0.2);
  }

  private getSurfaceAt(x: number, z: number): { surface: SurfaceType; isIndoor: boolean } {
    return resolveSurfaceAt(this.blueprint, x, z);
  }

  private updatePlayer(dt: number): void {
    // Keyboard look fallback (Arrow Keys / J & L)
    const turnSpeed = 2.1 * this.settings.sensitivity;
    if (this.keys.has('ArrowLeft') || this.keys.has('KeyJ')) this.yaw += turnSpeed * dt;
    if (this.keys.has('ArrowRight') || this.keys.has('KeyL')) this.yaw -= turnSpeed * dt;
    if (this.keys.has('ArrowUp')) this.pitch = Math.min(1.42, this.pitch + turnSpeed * 0.65 * dt);
    if (this.keys.has('ArrowDown')) this.pitch = Math.max(-1.42, this.pitch - turnSpeed * 0.65 * dt);

    // Movement vector (keyboard + touch joystick)
    let f = this.touchMoveY;
    let r = this.touchMoveX;
    if (this.keys.has('KeyW')) f += 1;
    if (this.keys.has('KeyS')) f -= 1;
    if (this.keys.has('KeyD')) r += 1;
    if (this.keys.has('KeyA')) r -= 1;

    const crouching = this.downed || this.keys.has('KeyC') || this.keys.has('ControlLeft');
    const moving = f !== 0 || r !== 0;
    const wantsSprint = !this.downed && this.keys.has('ShiftLeft') && f > 0 && !crouching && !this.mouseDownRight && this.reloadTimer <= 0;
    const hasStamin = this.perks.has('staminup');
    const sprinting = wantsSprint && this.stamina > 0.08;

    // Trigger tactical power-slide when pressing C while sprinting!
    if (this.slideCooldown > 0) this.slideCooldown -= dt;
    if (sprinting && (this.keys.has('KeyC') || this.keys.has('ControlLeft')) && this.slideTimer <= 0 && this.slideCooldown <= 0 && this.grounded) {
      const sin = Math.sin(this.yaw);
      const cos = Math.cos(this.yaw);
      this.slideDirX = -sin;
      this.slideDirZ = -cos;
      this.slideTimer = 0.52;
      this.slideCooldown = 0.9;
      this.audio.playSlideWhoosh();
    }

    if (this.godMode) {
      this.stamina = 1;
    } else if (sprinting) {
      this.stamina = Math.max(0, this.stamina - dt * (hasStamin ? 0.14 : 0.24));
    } else {
      this.stamina = Math.min(1, this.stamina + dt * (hasStamin ? 0.28 : 0.2));
    }

    const def = this.activeWeapon ? WEAPONS[this.activeWeapon.defId] : WEAPONS.ironhand;
    if (this.slideTimer > 0) {
      this.slideTimer -= dt;
      const slideSpd = 9.4 * (0.4 + 0.6 * (this.slideTimer / 0.52));
      this.moveWithCollision(this.slideDirX * slideSpd * dt, this.slideDirZ * slideSpd * dt);
    } else {
      let speed = 5.4 * def.moveSpeedMult;
      if (crouching) speed *= 0.55;
      else if (sprinting) speed *= hasStamin ? 1.52 : 1.32;
      else if (this.mouseDownRight) speed *= 0.68;

      if (moving) {
        const len = Math.hypot(f, r);
        f /= len;
        r /= len;
        const sin = Math.sin(this.yaw);
        const cos = Math.cos(this.yaw);
        const moveX = (-sin * f + cos * r) * speed * dt;
        const moveZ = (-cos * f - sin * r) * speed * dt;
        this.moveWithCollision(moveX, moveZ);
        this.bobTime += dt * (sprinting ? 13 : crouching ? 6 : 9);

        // Stride-synced, surface-aware footsteps!
        const cycle = Math.floor(this.bobTime / Math.PI);
        if (this.grounded && cycle !== this.lastStepCycle) {
          this.lastStepCycle = cycle;
          const { surface } = this.getSurfaceAt(this.px, this.pz);
          this.audio.playFootstep(surface, sprinting ? 'sprint' : crouching ? 'crouch' : 'walk');
        }
      }
    }

    // Dynamic listener 3D HRTF transform, indoor/outdoor cross-fade & zone-specific acoustics
    const env = this.getSurfaceAt(this.px, this.pz);
    this.audio.setListenerTransform(this.px, this.py + this.eyeHeight, this.pz, this.yaw, this.pitch);
    this.audio.setEnvironment(env.isIndoor, this.powerOn);
    this.audio.setZoneAcoustics(this.getCurrentZoneId());

    // Exhausted post-sprint breathing / calm ambient breathing
    if (this.stamina < 0.28) this.wasExhausted = true;
    else if (this.stamina > 0.78) this.wasExhausted = false;
    if (this.wasExhausted || (this.health > 0 && this.health <= this.maxHealth * 0.45)) {
      this.audio.playBreathing(true);
    }

    // Low-health horror heartbeat audio pulse
    if (this.health > 0 && this.health <= this.maxHealth * 0.4) {
      this.heartbeatTimer -= dt;
      if (this.heartbeatTimer <= 0) {
        this.heartbeatTimer = 0.85;
        this.audio.playHeartbeat();
      }
    }

    // Jump & gravity with surface-aware takeoff effort & velocity-scaled landing thud
    if (this.keys.has('Space') && this.grounded && !crouching) {
      this.pvy = 6.2;
      this.grounded = false;
      this.audio.playJump(env.surface);
    }
    const prevVy = this.pvy;
    this.pvy -= 17.5 * dt;
    this.py += this.pvy * dt;
    if (this.py <= 0) {
      if (!this.wasGrounded && prevVy < -3.2) {
        this.audio.playLand(env.surface, Math.abs(prevVy));
      }
      this.py = 0;
      this.pvy = 0;
      this.grounded = true;
    }
    this.wasGrounded = this.grounded;

    // Smooth eye height for crouch & power-slide
    const targetEye = crouching || this.slideTimer > 0 ? PLAYER_CROUCH_HEIGHT : PLAYER_EYE_HEIGHT;
    this.eyeHeight = THREE.MathUtils.lerp(this.eyeHeight, targetEye, dt * 12);

    // Health regeneration (classic CoD delay)
    this.timeSinceHit += dt;
    if (this.timeSinceHit > 4.2 && this.health < this.maxHealth && this.health > 0) {
      this.health = Math.min(this.maxHealth, this.health + (this.perks.has('juggernog') ? 55 : 28) * dt);
    }

    // Per-weapon recoil recovery & low-HP psychological pressure (NZ-008B: zero-alloc single pass + idle skip!)
    const activeHandle = WEAPON_HANDLING[def.id];
    if (Math.abs(this.recoilPitch) > 1e-5 || Math.abs(this.recoilYaw) > 1e-5 || Math.abs(this.recoilRoll) > 1e-5) {
      const recRate = activeHandle.recoveryRate;
      this.recoilPitch = Math.abs(this.recoilPitch) > 1e-5 ? THREE.MathUtils.lerp(this.recoilPitch, 0, Math.min(1, dt * recRate)) : 0;
      this.recoilYaw = Math.abs(this.recoilYaw) > 1e-5 ? THREE.MathUtils.lerp(this.recoilYaw, 0, Math.min(1, dt * recRate * 0.92)) : 0;
      this.recoilRoll = Math.abs(this.recoilRoll) > 1e-5 ? THREE.MathUtils.lerp(this.recoilRoll, 0, Math.min(1, dt * recRate * 0.88)) : 0;
    }
    computePlayerTraumaState(
      this.health / Math.max(1, this.maxHealth),
      this.timeSinceHit,
      this.worldTime,
      Boolean(this.settings.reducedMotion),
      this.settings.horrorIntensity === 'reduced',
      this.traumaState
    );
    this.lowHpVignette = this.traumaState.vignetteOpacity;

    // Update dynamic pathfinding goal if player moved across grid cell
    this.pathfinder.updateGoal(this.px, this.pz);

    // Apply camera transform + subtle head bob + restrained shake
    const bobAmp = moving && this.grounded && !this.settings.reducedMotion ? (sprinting ? 0.052 : 0.028) : 0;
    const shakeX = this.screenShake > 0 && !this.settings.reducedMotion ? (Math.random() - 0.5) * this.screenShake : 0;
    const shakeY = this.screenShake > 0 && !this.settings.reducedMotion ? (Math.random() - 0.5) * this.screenShake : 0;

    this.camera.position.set(
      this.px + shakeX,
      this.py + this.eyeHeight + Math.sin(this.bobTime) * bobAmp + shakeY,
      this.pz
    );
    this.camera.rotation.y = this.yaw + this.recoilYaw;
    this.camera.rotation.x = THREE.MathUtils.clamp(this.pitch + this.recoilPitch, -1.45, 1.45);
    this.camera.rotation.z =
      Math.cos(this.bobTime * 0.5) * (sprinting && !this.settings.reducedMotion ? 0.011 : 0.002) +
      (!this.settings.reducedMotion ? this.explodeRoll + this.recoilRoll : 0);

    // Smooth ADS FOV zoom
    const targetFov = this.mouseDownRight && this.reloadTimer <= 0 ? def.adsFov : sprinting ? this.settings.fov + 5 : this.settings.fov;
    if (Math.abs(this.camera.fov - targetFov) > 0.08) {
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, dt * 14);
      this.camera.updateProjectionMatrix();
    }
  }

  private moveWithCollision(dx: number, dz: number): void {
    // Separate X and Z resolution for silky wall-sliding
    const nx = this.px + dx;
    if (!this.collidesAt(nx, this.pz, PLAYER_RADIUS)) this.px = nx;
    const nz = this.pz + dz;
    if (!this.collidesAt(this.px, nz, PLAYER_RADIUS)) this.pz = nz;

    // Clamp to outer map bounds
    this.px = THREE.MathUtils.clamp(this.px, this.blueprint.bounds.minX + 1, this.blueprint.bounds.maxX - 1);
    this.pz = THREE.MathUtils.clamp(this.pz, this.blueprint.bounds.minZ + 1, this.blueprint.bounds.maxZ - 1);
  }

  private collidesAt(x: number, z: number, radius: number): boolean {
    const check = (box: AABB): boolean => {
      if (box.maxY < 0.3 || box.minY > 1.8) return false;
      const closestX = Math.max(box.minX, Math.min(x, box.maxX));
      const closestZ = Math.max(box.minZ, Math.min(z, box.maxZ));
      const dx = x - closestX;
      const dz = z - closestZ;
      return dx * dx + dz * dz < radius * radius;
    };
    for (const c of this.builtMap.staticColliders) {
      if (check(c)) return true;
    }
    for (const d of this.builtMap.doors) {
      if (!d.opened && check(d.collider)) return true;
    }
    return false;
  }

  private updateWeapon(dt: number): void {
    const inst = this.activeWeapon;
    if (!inst || !this.viewModel) return;
    const def = WEAPONS[inst.defId];

    if (this.fireCooldown > 0) this.fireCooldown -= dt;
    if (this.knifeCooldown > 0) this.knifeCooldown -= dt;
    if (this.knifeSwingTimer > 0) this.knifeSwingTimer -= dt;
    if (this.grenadeCooldown > 0) this.grenadeCooldown -= dt;
    if (this.medkitCooldown > 0) this.medkitCooldown -= dt;

    if (this.muzzleTimer > 0) {
      this.muzzleTimer -= dt;
      if (this.muzzleTimer <= 0) {
        this.viewModel.flashMesh.visible = false;
        this.muzzleLight.intensity = 0;
      }
    }

    // Reload state machine
    if (this.reloadTimer > 0) {
      this.reloadTimer -= dt;
      const progress = 1 - Math.max(0, this.reloadTimer) / this.reloadDuration;
      if (progress > 0.2 && this.reloadStage === 0) {
        this.reloadStage = 1;
        this.audio.playReload('out', inst.defId);
      } else if (progress > 0.6 && this.reloadStage === 1) {
        this.reloadStage = 2;
        this.audio.playReload('in', inst.defId);
      }
      if (this.reloadTimer <= 0) {
        const needed = def.magSize * (inst.upgraded ? 1.5 : 1) - inst.mag;
        const cap = Math.round(def.magSize * (inst.upgraded ? 1.5 : 1));
        const take = Math.min(cap - inst.mag, Math.min(needed, inst.reserve));
        inst.mag += Math.max(0, take);
        inst.reserve -= Math.max(0, take);
        this.audio.playReload('rack', inst.defId);
      }
    }

    // Fire input (supports mouse left click OR Space? No, Space is jump; Enter fires as keyboard fallback!)
    if (this.downed) return; // cannot fire while downed (wait for teammate revive!)
    const wantsFire = this.mouseDownLeft || this.keys.has('Enter');
    if (wantsFire && this.fireCooldown <= 0 && this.reloadTimer <= 0) {
      if (def.automatic || this.triggerReleased) {
        this.triggerReleased = false;
        this.fireActiveWeapon();
      }
    }
    if (!wantsFire) {
      this.triggerReleased = true;
      this.burstShotCount = 0;
    }

    // Viewmodel positioning: per-weapon handling, weighted inertia, injury breathing & reload transitions (NZ-008B: reuses traumaState)
    const handle = WEAPON_HANDLING[def.id];
    const reducedMotion = Boolean(this.settings.reducedMotion);
    const trauma = this.traumaState;
    if (this.recoilKickZ > 1e-5) {
      this.recoilKickZ = THREE.MathUtils.lerp(this.recoilKickZ, 0, Math.min(1, dt * handle.recoveryRate));
    } else {
      this.recoilKickZ = 0;
    }
    const targetPos = this.mouseDownRight && this.reloadTimer <= 0 ? this.viewModel.adsOffset : this.viewModel.hipOffset;
    const vm = this.viewModel.root;

    const bobX = !reducedMotion ? Math.cos(this.bobTime * 0.5) * 0.012 : 0;
    const bobY = !reducedMotion ? Math.abs(Math.sin(this.bobTime)) * 0.014 : 0;

    const isAds = this.mouseDownRight && this.reloadTimer <= 0;
    const isSprinting = this.keys.has('ShiftLeft') && this.keys.has('KeyW') && !this.mouseDownRight;
    const isHeavy = def.category === 'lmg' || def.category === 'shotgun' || def.category === 'rifle';
    const isPistol = def.category === 'pistol';

    // Injury-dependent breathing figure-8 idle sway (suppressed when reducedMotion!)
    const breathScale = !reducedMotion ? (isAds ? 0.25 : isSprinting ? 1.38 : 1.0) * trauma.swayAmp : 0;
    const breathX = Math.sin(this.worldTime * trauma.breathFreq) * 0.004 * breathScale;
    const breathY = Math.sin(this.worldTime * trauma.breathFreq * 2.0) * 0.003 * breathScale;

    // Choreographed per-weapon 3-stage reload arc: cant inward -> dip -> mag tap-in bounce -> rack kick!
    let reloadDrop = 0;
    let reloadPitch = 0;
    let reloadRoll = 0;
    if (this.reloadTimer > 0) {
      const p = Math.min(1, Math.max(0, 1 - this.reloadTimer / Math.max(0.05, this.reloadDuration)));
      reloadDrop = Math.sin(p * Math.PI) * handle.reloadDip;
      reloadRoll = Math.sin(p * Math.PI) * handle.reloadCant;
      const tapIn = p > 0.48 && p < 0.68 ? Math.sin(((p - 0.48) / 0.2) * Math.PI) : 0;
      const rackKick = p > 0.72 && p < 0.9 ? Math.sin(((p - 0.72) / 0.18) * Math.PI) : 0;
      reloadDrop -= tapIn * 0.032;
      reloadPitch = -0.34 * Math.sin(p * Math.PI) + rackKick * handle.reloadRackKick;
    }

    // Weapon-weight sprint carry
    const sprintDrop = isSprinting && this.reloadTimer <= 0 ? (isHeavy ? 0.068 : isPistol ? 0.025 : 0.048) : 0;
    const sprintYaw = isSprinting ? (isHeavy ? 0.56 : isPistol ? 0.28 : 0.44) : 0;
    const sprintRoll = isSprinting ? (isHeavy ? -0.24 : isPistol ? -0.1 : -0.18) : 0;

    // Per-weapon weighted directional inertia recovery
    const lag = Math.min(1, dt * handle.inertiaLag);
    this.swayX = THREE.MathUtils.lerp(this.swayX, 0, lag * 0.85);
    this.swayY = THREE.MathUtils.lerp(this.swayY, 0, lag * 0.85);
    vm.position.x = THREE.MathUtils.lerp(vm.position.x, targetPos.x + bobX + breathX + this.swayX, lag * 1.15);
    vm.position.y = THREE.MathUtils.lerp(
      vm.position.y,
      targetPos.y - bobY + breathY + this.swayY - reloadDrop - sprintDrop,
      lag * 1.15
    );
    vm.position.z = THREE.MathUtils.lerp(vm.position.z, targetPos.z + this.recoilKickZ, Math.min(1, dt * 18));

    const targetRot = isAds ? this.viewModel.adsRot : this.viewModel.hipRot;
    vm.rotation.x = THREE.MathUtils.lerp(
      vm.rotation.x,
      targetRot.x + this.recoilKickZ * handle.kickUpPitch + reloadPitch + (this.knifeSwingTimer > 0 ? -0.6 : 0),
      Math.min(1, dt * 16)
    );
    vm.rotation.y = THREE.MathUtils.lerp(
      vm.rotation.y,
      isSprinting ? sprintYaw : this.knifeSwingTimer > 0 ? 0.7 : targetRot.y,
      lag
    );
    vm.rotation.z = THREE.MathUtils.lerp(
      vm.rotation.z,
      (isSprinting ? sprintRoll : targetRot.z) + reloadRoll + this.swayX * 0.48 + this.recoilRoll * 1.8,
      lag
    );
  }

  private getEffectiveMagSize(inst: WeaponInstance): number {
    return Math.round(WEAPONS[inst.defId].magSize * (inst.upgraded ? 1.5 : 1));
  }

  private triggerReload(): void {
    const inst = this.activeWeapon;
    if (!inst || this.reloadTimer > 0) return;
    if (inst.mag >= this.getEffectiveMagSize(inst) || inst.reserve <= 0) return;
    const base = WEAPONS[inst.defId].reloadTime;
    this.reloadDuration = this.perks.has('speedcola') ? base * 0.5 : base;
    this.reloadTimer = this.reloadDuration;
    this.reloadStage = 0;
  }

  private fireActiveWeapon(): void {
    const inst = this.activeWeapon;
    if (!inst || !this.viewModel) return;
    const def = WEAPONS[inst.defId];

    if (inst.mag <= 0) {
      this.audio.playDryFire(inst.defId);
      this.triggerReload();
      this.fireCooldown = 0.25;
      return;
    }

    inst.mag--;
    this.shotsFired++;

    const dtap = this.perks.has('doubletap');
    const rof = def.fireRate * (inst.upgraded ? def.papFireRateMult : 1) * (dtap ? 1.35 : 1);
    this.fireCooldown = 1 / rof;

    const handle = WEAPON_HANDLING[def.id];
    const reducedFx = Boolean(this.settings.reducedMotion) || this.settings.horrorIntensity === 'reduced';
    const adsFactor = this.mouseDownRight ? 0.65 : 1.0;
    this.burstShotCount++;
    const driftMult = Math.min(1.6, 0.7 + this.burstShotCount * 0.14);
    this.recoilPitch += def.recoilPitch * adsFactor;
    this.recoilYaw += ((Math.random() - 0.5) * def.recoilYaw * 2 + handle.driftYawBias * driftMult) * adsFactor;
    this.recoilRoll = THREE.MathUtils.clamp(
      this.recoilRoll + (Math.random() > 0.5 ? 1 : -1) * handle.kickRoll * (this.settings.reducedMotion ? 0.25 : 0.45),
      -0.06,
      0.06
    );
    this.recoilKickZ = Math.min(0.14, handle.kickBackZ * (this.mouseDownRight ? 0.82 : 1.0));
    this.screenShake = Math.max(this.screenShake, handle.camShake * (reducedFx ? 0.3 : 1.0));

    // Context-sensitive muzzle flash illumination (tight indoor walls bounce brighter than open courtyard!)
    const envHere = this.getSurfaceAt(this.px, this.pz);
    const indoors = envHere.isIndoor;
    const flashScale = handle.flashScale * (0.9 + Math.random() * 0.22) * (reducedFx ? 0.6 : 1.0);
    const flashIntensity = handle.flashIntensity * (indoors ? 1.15 : 0.72) * (reducedFx ? 0.42 : 1.0);
    this.viewModel.flashMesh.visible = true;
    if (this.viewModel.flashMesh instanceof THREE.Sprite) {
      this.viewModel.flashMesh.material.rotation = Math.random() * Math.PI * 2;
      this.viewModel.flashMesh.scale.setScalar(flashScale);
    }
    this.muzzleLight.color.setHex(inst.upgraded ? def.papTracerColor : def.muzzleColor);
    this.muzzleLight.distance = handle.flashDistance;
    this.muzzleLight.intensity = flashIntensity;
    this.muzzleTimer = reducedFx ? Math.min(0.032, handle.flashDuration * 0.7) : handle.flashDuration;

    this.lastImpactSummary = {
      weapon: def.id,
      zone: 'none',
      indoors,
      flashIntensity: round2(flashIntensity),
      reducedFx,
    };

    this.audio.playGunshot(inst.defId, inst.upgraded, envHere.surface);

    // Eject brass shell casing on ballistic weapons
    if (def.category !== 'wonder') {
      this.viewModel.muzzlePoint.getWorldPosition(this.tmpVec);
      this.tmpRight.set(1, 0, 0).applyQuaternion(this.camera.quaternion);
      this.tmpUp.set(0, 1, 0).applyQuaternion(this.camera.quaternion);
      this.particles.ejectCasing(this.tmpVec, this.tmpRight, this.tmpUp);
    }

    const muzzleWorld = this.tmpMuzzle;
    this.viewModel.muzzlePoint.getWorldPosition(muzzleWorld);
    this.particles.burstMuzzleSmoke(muzzleWorld);

    const pellets = inst.upgraded && def.papPellets ? def.papPellets : def.pellets;
    const baseDmg = (inst.upgraded ? def.papDamage : def.damage) * (dtap ? 1.25 : 1);
    const spread = this.mouseDownRight ? def.adsSpread : def.spread;
    const tracerColor = inst.upgraded ? def.papTracerColor : def.tracerColor;

    let anyHit = false;
    let anyHeadshot = false;
    let anyKill = false;

    for (let p = 0; p < pellets; p++) {
      const dir = this.tmpDir
        .set((Math.random() - 0.5) * spread, (Math.random() - 0.5) * spread, -1)
        .normalize()
        .applyQuaternion(this.camera.quaternion);

      const origin = this.camera.position;

      // Test walls / environment distance first
      this.raycaster.set(origin, dir);
      this.raycaster.near = 0.1;
      this.raycaster.far = def.range;
      const envHits = this.raycaster.intersectObjects(this.builtMap.bulletMeshes, false);
      let maxDist = envHits.length > 0 ? envHits[0].distance : def.range;

      // Analytic ray-vs-zombie head sphere & torso capsule for crisp, fair headshots (zero alloc!)
      let hitZombie: ZombieEntity | null = null;
      let hitHead = false;
      this.tmpBestHit.copy(origin).addScaledVector(dir, maxDist);

      for (const z of this.zombies) {
        if (z.state === 'dying') continue;
        // 1) Head sphere test (follows leaning forward torso during window climb/vault!)
        const lean = z.vaultPitch > 0.01 ? Math.sin(z.vaultPitch) * z.rig.headCenterY : 0;
        const headY = z.y + z.rig.headCenterY * (z.vaultPitch > 0.01 ? Math.cos(z.vaultPitch) : 1);
        this.tmpHeadCenter.set(z.x + Math.sin(z.yaw) * lean, headY, z.z + Math.cos(z.yaw) * lean);
        const th = this.intersectRaySphere(origin, dir, this.tmpHeadCenter, z.rig.headRadius);
        if (th !== null && th < maxDist) {
          maxDist = th;
          hitZombie = z;
          hitHead = true;
          this.tmpBestHit.copy(origin).addScaledVector(dir, th);
          continue;
        }
        // 2) Torso cylinder/capsule approximation
        this.tmpBodyCenter.set(z.x, z.y + z.rig.bodyMaxY * 0.48, z.z);
        const tb = this.intersectRaySphere(origin, dir, this.tmpBodyCenter, z.rig.hitRadius * 1.15);
        if (tb !== null && tb < maxDist) {
          maxDist = tb;
          hitZombie = z;
          hitHead = false;
          this.tmpBestHit.copy(origin).addScaledVector(dir, tb);
        }
      }
      const hitPoint = this.tmpBestHit;

      if (def.id === 'volt' && hitZombie) {
        if (this.coop.role === 'client') {
          this.particles.addLightningArc(muzzleWorld, hitPoint, tracerColor);
          this.coop.broadcast({
            type: 'hit',
            shooterId: this.coop.localId,
            zombieId: hitZombie.id,
            damage: 99999,
            headshot: false,
            isKnife: false,
          });
        } else {
          // Tesla chain lightning!
          this.fireChainLightning(hitZombie, muzzleWorld, inst.upgraded ? def.papChainCount ?? 9 : def.chainCount ?? 5, tracerColor);
        }
        anyHit = true;
        anyKill = true;
      } else {
        this.particles.addTracer(muzzleWorld, hitPoint, tracerColor, def.category === 'wonder' ? 0.14 : 0.065);
        if (this.coop.role !== 'solo') {
          this.coop.broadcast({
            type: 'shot',
            id: this.coop.localId,
            fx: round2(muzzleWorld.x),
            fy: round2(muzzleWorld.y),
            fz: round2(muzzleWorld.z),
            tx: round2(hitPoint.x),
            ty: round2(hitPoint.y),
            tz: round2(hitPoint.z),
            color: tracerColor,
          });
        }

        const expRadius = inst.upgraded ? def.papExplosiveRadius : def.explosiveRadius;
        if (expRadius) {
          // Explosive / Solaris splash weapon!
          this.particles.burstExplosion(hitPoint, tracerColor, expRadius * 0.7);
          this.audio.playExplosion(hitPoint.distanceTo(origin), { x: hitPoint.x, y: hitPoint.y, z: hitPoint.z });
          const blastResult = this.applySplashDamage(hitPoint, expRadius, baseDmg, false);
          if (blastResult.hits > 0) anyHit = true;
          if (blastResult.kills > 0) anyKill = true;
        } else if (hitZombie) {
          anyHit = true;
          if (hitHead) anyHeadshot = true;
          const zone = classifyHitZone(
            hitPoint.y,
            hitPoint.x,
            hitPoint.z,
            hitZombie.x,
            hitZombie.y,
            hitZombie.z,
            hitZombie.yaw,
            hitZombie.rig.bodyMaxY,
            hitHead
          );
          const dmg = this.activePowerUps.insta_kill > 0 ? 999999 : baseDmg * (hitHead ? def.headshotMult : 1.0);
          if (this.coop.role === 'client') {
            this.coop.broadcast({
              type: 'hit',
              shooterId: this.coop.localId,
              zombieId: hitZombie.id,
              damage: dmg,
              headshot: hitHead,
              isKnife: false,
            });
            hitZombie.hitFlash = 0.1;
            const localImp = computeImpactReaction(zone, def.category, handle.staggerPower, dir.x, dir.z, hitZombie.yaw, false, hitZombie.id);
            hitZombie.impactSpineX = localImp.spinePitchDelta;
            hitZombie.impactSpineZ = localImp.spineRollDelta;
            hitZombie.impactHeadX = localImp.headPitchDelta;
            hitZombie.impactHeadY = localImp.headYawDelta;
            hitZombie.impactDuration = Math.max(0.18, localImp.staggerSec);
            hitZombie.impactTimer = hitZombie.impactDuration;
            hitZombie.lastHitZone = zone;
            this.lastImpactSummary = {
              weapon: def.id,
              zone,
              attackInterrupted: localImp.attackInterrupted,
              staggerSec: round2(localImp.staggerSec),
              indoors,
              flashIntensity: round2(flashIntensity),
              reducedFx,
            };
          } else {
            const killed = this.damageZombie(hitZombie, dmg, hitHead, false, undefined, {
              zone,
              rayDirX: dir.x,
              rayDirZ: dir.z,
              staggerPower: handle.staggerPower,
              weaponCategory: def.category,
            });
            if (killed) anyKill = true;
            this.lastImpactSummary = {
              weapon: def.id,
              zone,
              attackInterrupted: hitZombie.attackTimer > 0.65,
              staggerSec: round2(hitZombie.staggerTimer ?? 0),
              indoors,
              flashIntensity: round2(flashIntensity),
              reducedFx,
            };
          }
          const isHeavyShot = def.category === 'shotgun' || def.category === 'rifle' || def.category === 'wonder';
          this.particles.burstBloodDirectional(hitPoint, dir, hitHead, isHeavyShot, reducedFx);
        } else if (envHits.length > 0) {
          const hit = envHits[0];
          const n = hit.face
            ? this.tmpNormal.copy(hit.face.normal).transformDirection(hit.object.matrixWorld)
            : this.tmpNormal.set(0, 1, 0);
          const mat = (hit.object as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
          const impSurface: SurfaceType =
            mat && mat.metalness && mat.metalness > 0.45
              ? 'metal'
              : mat && mat.roughness > 0.88 && hit.point.y < 1.3
                ? 'wood'
                : !indoors && hit.point.y < 0.25
                  ? 'dirt'
                  : 'concrete';
          this.particles.burstSurfaceImpact(hit.point, n, impSurface, reducedFx);
          this.particles.addBulletDecal(hit.point, n, impSurface);
          this.audio.playBulletImpact(impSurface, { x: hit.point.x, y: hit.point.y, z: hit.point.z });
          this.lastImpactSummary = {
            weapon: def.id,
            zone: 'env',
            surface: impSurface,
            indoors,
            flashIntensity: round2(flashIntensity),
            reducedFx,
          };
        }
      }
    }

    if (anyHit) {
      this.shotsHit++;
      this.hitmarkerKind = anyHeadshot ? 'headshot' : anyKill ? 'kill' : 'normal';
      this.hitmarkerAlpha = 1;
      this.audio.playHitmarker(anyHeadshot, anyKill);
    }

    if (inst.mag === 0 && inst.reserve > 0) {
      this.triggerReload();
    }
  }

  private fireChainLightning(startZombie: ZombieEntity, muzzleWorld: THREE.Vector3, maxChains: number, color: number): void {
    const hitSet = new Set<number>();
    let current = startZombie;
    let prevPos = muzzleWorld.clone();

    for (let i = 0; i < maxChains; i++) {
      hitSet.add(current.id);
      const curPos = new THREE.Vector3(current.x, current.y + 1.15, current.z);
      this.particles.addLightningArc(prevPos, curPos, color);
      this.damageZombie(current, 99999, false, false);
      prevPos = curPos;

      // Find nearest unhit zombie within 7.5m
      let next: ZombieEntity | null = null;
      let bestD = 7.5;
      for (const z of this.zombies) {
        if (z.state === 'dying' || hitSet.has(z.id)) continue;
        const d = Math.hypot(z.x - current.x, z.z - current.z);
        if (d < bestD) {
          bestD = d;
          next = z;
        }
      }
      if (!next) break;
      current = next;
    }
  }

  private useMedkit(): void {
    if (this.phase !== 'playing' || this.downed || this.medkitCooldown > 0) return;
    if (this.medkits <= 0) {
      this.audio.playErrorBuzz();
      this.pushPopup('NO HEALTH KITS', 'warning', '#f87171');
      this.medkitCooldown = 0.25;
      return;
    }
    if (this.health >= this.maxHealth) {
      this.audio.playErrorBuzz();
      this.pushPopup('FULL HEALTH', 'warning', '#94a3b8');
      this.medkitCooldown = 0.25;
      return;
    }
    this.medkitCooldown = 0.45;
    this.medkits--;
    this.health = this.maxHealth;
    this.damageAlpha = 0;
    this.healPulse = 1.0;
    this.timeSinceHit = 10;
    this.audio.playPowerUp();
    this.pushPopup(`MAX HEALTH (${this.medkits} LEFT)`, 'powerup', '#34d399');
    this.emitHud(true);
  }

  private performKnife(): void {
    if (this.downed || this.knifeCooldown > 0 || this.phase !== 'playing') return;
    this.knifeCooldown = 0.65;
    this.knifeSwingTimer = 0.24;
    this.reloadTimer = 0;

    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion);
    let best: ZombieEntity | null = null;
    let bestDist = 2.65;

    for (const z of this.zombies) {
      if (z.state === 'dying') continue;
      const to = new THREE.Vector3(z.x - this.px, 0, z.z - this.pz);
      const d = Math.hypot(to.x, to.z);
      if (d > bestDist) continue;
      to.normalize();
      if (to.x * fwd.x + to.z * fwd.z > 0.35) {
        best = z;
        bestDist = d;
      }
    }

    if (best) {
      const dmg = this.activePowerUps.insta_kill > 0 ? 999999 : 150;
      let killed = false;
      if (this.coop.role === 'client') {
        this.coop.broadcast({
          type: 'hit',
          shooterId: this.coop.localId,
          zombieId: best.id,
          damage: dmg,
          headshot: false,
          isKnife: true,
        });
      } else {
        killed = this.damageZombie(best, dmg, false, true);
      }
      this.audio.playKnifeSwing(true);
      this.particles.burstBlood(new THREE.Vector3(best.x, best.y + 1.2, best.z), killed);
      this.hitmarkerKind = killed ? 'kill' : 'normal';
      this.hitmarkerAlpha = 1;
    } else {
      this.audio.playKnifeSwing(false);
    }
  }

  private throwGrenade(): void {
    if (this.downed || this.grenadeCooldown > 0 || this.phase !== 'playing') return;
    if (this.grenades <= 0) {
      this.audio.playErrorBuzz();
      this.pushPopup('NO GRENADES', 'warning', '#f87171');
      this.grenadeCooldown = 0.25;
      return;
    }
    this.grenades--;
    this.grenadeCooldown = 0.7;
    this.emitHud(true);

    const { group: mesh, fuseSpark } = createRealisticGrenadeGroup();
    const fwd = this.tmpDir.set(0, 0, -1).applyQuaternion(this.camera.quaternion);
    const start = this.tmpVec.copy(this.camera.position).addScaledVector(fwd, 0.55);
    mesh.position.copy(start);
    this.scene.add(mesh);

    const vx = fwd.x * 13.5;
    const vy = fwd.y * 10 + 4.2;
    const vz = fwd.z * 13.5;
    const body = this.physics.createGrenadeBody(start, vx, vy, vz);

    this.thrownGrenades.push({
      mesh,
      fuseSpark,
      body,
      x: start.x,
      y: start.y,
      z: start.z,
      vx,
      vy,
      vz,
      fuse: 2.1,
      lastBounceSound: 0,
    });
    if (this.coop.role !== 'solo') {
      this.coop.broadcast({
        type: 'grenade',
        id: this.coop.localId,
        x: round2(start.x),
        y: round2(start.y),
        z: round2(start.z),
        vx: round2(vx),
        vy: round2(vy),
        vz: round2(vz),
      });
    }
    this.audio.playGrenadeThrow();
  }

  private updateGrenades(dt: number): void {
    for (let i = this.thrownGrenades.length - 1; i >= 0; i--) {
      const g = this.thrownGrenades[i];
      g.fuse -= dt;
      g.lastBounceSound = Math.max(0, g.lastBounceSound - dt);
      // Fast flickering fuse spark accelerates as detonation nears
      const blinkHz = g.fuse < 0.7 ? 24 : 10;
      g.fuseSpark.visible = Math.sin(this.worldTime * blinkHz) > -0.2;

      if (g.body) {
        const t = g.body.translation();
        const r = g.body.rotation();
        const lv = g.body.linvel();
        const speedDelta = Math.hypot(lv.x - g.vx, lv.y - g.vy, lv.z - g.vz);
        if (speedDelta > 3.2 && g.lastBounceSound <= 0) {
          g.lastBounceSound = 0.14;
          this.audio.playGrenadeBounce({ x: t.x, y: t.y, z: t.z }, Math.min(1, speedDelta / 10));
        }
        g.x = t.x;
        g.y = t.y;
        g.z = t.z;
        g.vx = lv.x;
        g.vy = lv.y;
        g.vz = lv.z;
        g.mesh.position.set(t.x, t.y, t.z);
        g.mesh.quaternion.set(r.x, r.y, r.z, r.w);
      } else {
        g.vy -= 18 * dt;
        const nx = g.x + g.vx * dt;
        if (this.collidesAt(nx, g.z, 0.14)) {
          g.vx *= -0.45;
          this.audio.playGrenadeBounce({ x: g.x, y: g.y, z: g.z }, Math.min(1, Math.abs(g.vx) / 8));
        } else g.x = nx;
        const nz = g.z + g.vz * dt;
        if (this.collidesAt(g.x, nz, 0.14)) {
          g.vz *= -0.45;
          this.audio.playGrenadeBounce({ x: g.x, y: g.y, z: g.z }, Math.min(1, Math.abs(g.vz) / 8));
        } else g.z = nz;
        g.y += g.vy * dt;
        if (g.y < 0.12) {
          if (Math.abs(g.vy) > 1.4) {
            this.audio.playGrenadeBounce({ x: g.x, y: 0.12, z: g.z }, Math.min(1, Math.abs(g.vy) / 8));
          }
          g.y = 0.12;
          g.vy *= -0.4;
          g.vx *= 0.65;
          g.vz *= 0.65;
        }
        g.mesh.position.set(g.x, g.y, g.z);
      }

      if (g.fuse <= 0) {
        const pos = this.tmpVec.set(g.x, g.y + 0.15, g.z);
        this.particles.burstExplosion(pos, 0xff6b21, 5.2);
        this.particles.burstQuarksExplosion(pos, 1.15);
        this.physics.spawnGoreChunks(pos, 5);
        // Project a scorched blast mark onto the nearest floor mesh underneath
        this.tmpHeadCenter.set(pos.x, pos.y + 0.4, pos.z);
        this.tmpDir.set(0, -1, 0);
        this.auxRaycaster.set(this.tmpHeadCenter, this.tmpDir);
        this.auxRaycaster.near = 0;
        this.auxRaycaster.far = 2.0;
        const fHits = this.auxRaycaster.intersectObjects(this.builtMap.bulletMeshes, false);
        if (fHits.length > 0 && fHits[0].object instanceof THREE.Mesh && fHits[0].face) {
          const n = this.tmpNormal.copy(fHits[0].face.normal).transformDirection(fHits[0].object.matrixWorld);
          this.particles.addProjectedDecal(fHits[0].object, fHits[0].point, n, 'scorch', 2.2);
        }
        this.audio.playExplosion(pos.distanceTo(this.camera.position), { x: pos.x, y: pos.y, z: pos.z });
        this.screenShake = Math.max(this.screenShake, 0.22);
        this.explodeRoll = (Math.random() > 0.5 ? 1 : -1) * 0.048;
        this.powerDip = Math.max(this.powerDip, 0.85);
        this.applySplashDamage(pos, 5.5, 420 + this.round * 45, false);
        this.physics.removeBody(g.body);
        this.scene.remove(g.mesh);
        this.thrownGrenades.splice(i, 1);
      }
    }
  }

  private applySplashDamage(center: THREE.Vector3, radius: number, dmg: number, knife: boolean): { hits: number; kills: number } {
    let hits = 0;
    let kills = 0;
    for (const z of this.zombies) {
      if (z.state === 'dying') continue;
      const d = Math.hypot(z.x - center.x, z.z - center.z);
      if (d <= radius) {
        hits++;
        const falloff = 1 - (d / radius) * 0.55;
        const actual = this.activePowerUps.insta_kill > 0 ? 999999 : dmg * falloff;
        if (this.coop.role === 'client') {
          this.coop.broadcast({
            type: 'hit',
            shooterId: this.coop.localId,
            zombieId: z.id,
            damage: actual,
            headshot: false,
            isKnife: knife,
          });
        } else if (this.damageZombie(z, actual, false, knife)) {
          kills++;
        }
      }
    }
    return { hits, kills };
  }

  private damageZombie(
    z: ZombieEntity,
    amount: number,
    headshot: boolean,
    isKnife: boolean,
    killerId?: string,
    impact?: {
      zone: HitZone;
      rayDirX: number;
      rayDirZ: number;
      staggerPower: number;
      weaponCategory: 'pistol' | 'smg' | 'ar' | 'rifle' | 'shotgun' | 'lmg' | 'wonder';
    }
  ): boolean {
    if (z.state === 'dying') return false;
    z.hp -= amount;
    z.hitFlash = 0.12;

    const dx = impact ? impact.rayDirX : z.x - this.px;
    const dz = impact ? impact.rayDirZ : z.z - this.pz;
    const rx = computeImpactReaction(
      impact ? impact.zone : headshot ? 'head' : 'torso',
      impact ? impact.weaponCategory : isKnife ? 'shotgun' : 'pistol',
      impact ? impact.staggerPower : isKnife ? 1.6 : 1.0,
      dx,
      dz,
      z.yaw,
      z.hp <= 0,
      z.id + Math.round(z.hp)
    );
    z.lastHitZone = rx.zone;
    z.impactSpineX = rx.spinePitchDelta;
    z.impactSpineZ = rx.spineRollDelta;
    z.impactHeadX = rx.headPitchDelta;
    z.impactHeadY = rx.headYawDelta;
    z.impactDuration = Math.max(0.18, rx.staggerSec);
    z.impactTimer = z.impactDuration;
    z.staggerTimer = Math.max(z.staggerTimer ?? 0, rx.staggerSec);
    if (z.hp > 0) {
      z.knockVX = rx.knockVX;
      z.knockVZ = rx.knockVZ;
      if (rx.attackInterrupted && z.attackTimer > 0 && z.attackTimer < 0.72) {
        z.attackTimer = 0.85; // brief melee windup interruption on heavy/head/leg stagger
      }
      if (z.rig.isGlb) playZombieAnim(z.rig, 'hit');
      this.audio.playZombieHurt(
        z.archetype,
        { x: z.x, y: z.y + 1.3, z: z.z },
        this.isBlockedByClosedDoor(this.px, this.pz, z.x, z.z)
      );
    }

    const isRemoteKiller = Boolean(killerId && killerId !== this.coop.localId);
    const rewardPoints = (pts: number): void => {
      if (isRemoteKiller && killerId) {
        const diffMult = DIFFICULTIES[this.settings.difficulty].pointsMult;
        const doubleMult = this.activePowerUps.double_points > 0 ? 2 : 1;
        this.coop.sendTo(killerId, {
          type: 'pts',
          targetId: killerId,
          amount: Math.round(pts * diffMult * doubleMult),
        });
      } else {
        this.addPoints(pts, true);
      }
    };

    if (z.hp <= 0) {
      z.state = 'dying';
      z.deathTimer = z.rig.isGlb ? 1.55 : 0.9;
      if (z.rig.isGlb) playZombieAnim(z.rig, 'death');
      if (!z.deathSoundPlayed) {
        z.deathSoundPlayed = true;
        this.audio.playZombieDeath(z.archetype, { x: z.x, y: z.y + 1.2, z: z.z });
      }
      if (!isRemoteKiller) {
        this.kills++;
        if (headshot) this.headshots++;
      }
      if (this.coop.role === 'host') {
        this.coop.broadcast({
          type: 'zdie',
          zombieId: z.id,
          killerId: killerId ?? this.coop.localId,
          headshot,
          isKnife,
          x: round2(z.x),
          y: round2(z.y),
          z: round2(z.z),
        });
      }
      this.particles.addBloodPool(z.x, z.z);
      const killPos = this.tmpVec.set(z.x, z.y + (headshot ? z.rig.headCenterY : z.rig.bodyMaxY * 0.55), z.z);
      const impDir = this.tmpDir.set(z.x - this.px, 0, z.z - this.pz).normalize();
      const reducedDeathFx = this.settings.horrorIntensity === 'reduced';
      this.particles.burstGoreGibs(killPos, !reducedDeathFx && (headshot || isKnife || z.archetype === 'brute'));
      if (!reducedDeathFx) {
        this.physics.spawnGoreChunks(killPos, headshot || z.archetype === 'brute' ? 7 : 4, impDir);
      }
      // Conformed DecalGeometry blood splatter on nearby wall behind zombie on lethal hit
      if (headshot || isKnife) {
        this.auxRaycaster.set(killPos, impDir);
        this.auxRaycaster.near = 0;
        this.auxRaycaster.far = 3.0;
        const bHits = this.auxRaycaster.intersectObjects(this.builtMap.bulletMeshes, false);
        if (bHits.length > 0 && bHits[0].object instanceof THREE.Mesh && bHits[0].face) {
          const n = this.tmpNormal.copy(bHits[0].face.normal).transformDirection(bHits[0].object.matrixWorld);
          this.particles.addProjectedDecal(bHits[0].object, bHits[0].point, n, 'blood', headshot ? 1.1 : 0.75);
        }
      }
      // Weighted, direction-dependent non-repetitive collapse impulse away from incoming momentum
      z.collapsePitch = rx.collapsePitch;
      z.collapseRoll = rx.collapseRoll;
      z.collapseYawDelta = rx.collapseYawDelta;
      z.knockVX = rx.knockVX;
      z.knockVZ = rx.knockVZ;
      const pts = isKnife ? 130 : headshot ? 100 : z.archetype === 'brute' ? 200 : 50;
      rewardPoints(pts);

      // Volatile bloated / crawler toxic death splash (unless headshot!)
      if ((z.archetype === 'crawler' || z.archetype === 'bloated') && !headshot) {
        this.particles.burstExplosion(new THREE.Vector3(z.x, 0.75, z.z), 0x84cc16, z.archetype === 'bloated' ? 3.2 : 2.4);
      }

      // Power-up drops (guaranteed on brute kill, ~6% chance otherwise!)
      if (this.coop.role !== 'client' && (z.archetype === 'brute' || Math.random() < 0.065)) {
        this.spawnPowerUp(z.x, z.z);
      }
      return true;
    }

    // +10 points per non-lethal hit (authentic NZ:P / CoD economy!)
    rewardPoints(10);
    return false;
  }

  private spawnPowerUp(x: number, z: number, forced?: PowerUpType): void {
    const types: PowerUpType[] = ['max_ammo', 'insta_kill', 'double_points', 'nuke', 'carpenter'];
    const type = forced ?? types[Math.floor(Math.random() * types.length)];
    const puId = this.nextPowerUpId++;
    this.spawnPowerUpLocal(puId, type, x, z);
    if (this.coop.role === 'host') {
      this.coop.broadcast({ type: 'pu_spawn', puId, puType: type, x: round2(x), z: round2(z) });
    }
  }

  private spawnPowerUpLocal(id: number, type: PowerUpType, x: number, z: number): void {
    let mats = this.powerUpMats.get(type);
    if (!mats) {
      const color = POWERUP_COLORS[type];
      mats = {
        core: new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 2.2, roughness: 0.2 }),
        ring: new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85 }),
      };
      this.powerUpMats.set(type, mats);
    }

    const group = new THREE.Group();
    const core = new THREE.Mesh(this.powerUpCoreGeo, mats.core);
    const ring = new THREE.Mesh(this.powerUpRingGeo, mats.ring);
    ring.rotation.x = Math.PI / 2;
    group.add(core, ring);
    group.position.set(x, 0.9, z);
    this.scene.add(group);

    this.powerUps.push({ id, type, mesh: group, x, y: 0.9, z, life: 22, phase: Math.random() * 6 });
  }

  private updatePowerUps(dt: number): void {
    for (const k of Object.keys(this.activePowerUps) as PowerUpType[]) {
      if (this.activePowerUps[k] > 0) this.activePowerUps[k] = Math.max(0, this.activePowerUps[k] - dt);
    }

    for (let i = this.powerUps.length - 1; i >= 0; i--) {
      const p = this.powerUps[i];
      p.life -= dt;
      p.phase += dt;
      p.mesh.rotation.y += dt * 2.6;
      p.mesh.position.y = 0.92 + Math.sin(p.phase * 3.5) * 0.16;
      p.mesh.visible = p.life > 4 || Math.floor(p.life * 6) % 2 === 0;

      if (Math.hypot(p.x - this.px, p.z - this.pz) < 1.55) {
        this.activatePowerUp(p.type, p.id);
        this.scene.remove(p.mesh);
        this.powerUps.splice(i, 1);
        continue;
      }
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        this.powerUps.splice(i, 1);
      }
    }
  }

  private activatePowerUp(type: PowerUpType, puId?: number): void {
    if (this.coop.role !== 'solo' && puId !== undefined) {
      this.coop.broadcast({ type: 'pu_take', puId, takerId: this.coop.localId, puType: type });
    }
    this.applyPowerUpEffect(type);
  }

  private applyPowerUpEffect(type: PowerUpType): void {
    this.audio.playPowerUp();
    this.pushPopup(POWERUP_LABELS[type], 'powerup', `#${POWERUP_COLORS[type].toString(16).padStart(6, '0')}`);

    if (type === 'max_ammo') {
      for (const w of this.inventory) {
        const def = WEAPONS[w.defId];
        w.mag = this.getEffectiveMagSize(w);
        w.reserve = Math.round(def.maxReserve * (w.upgraded ? 1.5 : 1));
      }
      this.grenades = MAX_GRENADES;
    } else if (type === 'insta_kill') {
      this.activePowerUps.insta_kill = 30;
    } else if (type === 'double_points') {
      this.activePowerUps.double_points = 30;
    } else if (type === 'carpenter') {
      for (const w of this.builtMap.windows) {
        w.boardCount = 4;
        w.boards.forEach((b) => (b.visible = true));
      }
      this.addPoints(200, true, 'CARPENTER +200');
    } else if (type === 'nuke') {
      this.nukeFlash = 1.0;
      this.screenShake = 0.3;
      this.audio.playExplosion(0);
      for (const z of this.zombies) {
        if (z.state !== 'dying') {
          z.state = 'dying';
          z.deathTimer = 0.6;
          this.kills++;
          this.particles.burstExplosion(new THREE.Vector3(z.x, 1.0, z.z), 0xfef08a, 1.8);
        }
      }
      this.addPoints(400, true, 'NUKE +400');
    }
  }

  private updateWaveSpawner(dt: number): void {
    if (this.coop.role === 'client' || this.devEnemyFree) return;
    const alive = this.countAliveZombies();
    const cap = computeMaxActiveZombies(this.round, DIFFICULTIES[this.settings.difficulty].spawnCapBonus);

    if (this.zombiesToSpawn > 0 && alive < cap) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        this.spawnZombie();
        this.zombiesToSpawn--;
        this.spawnTimer = this.isHoundRound ? 1.15 : Math.max(0.45, 2.0 - this.round * 0.11);
      }
    }

    if (this.zombiesToSpawn === 0 && alive === 0) {
      this.betweenRoundTimer += dt;
      if (this.betweenRoundTimer === dt && this.isHoundRound) {
        this.spawnPowerUp(this.px, this.pz, 'max_ammo');
      }
      if (this.betweenRoundTimer >= 3.2) {
        this.betweenRoundTimer = 0;
        this.startRound(this.round + 1);
      }
    } else {
      this.betweenRoundTimer = 0;
    }
  }

  private spawnZombie(): void {
    const diff = DIFFICULTIES[this.settings.difficulty];
    let archetype: ZombieArchetype = 'walker';
    if (this.isHoundRound) {
      archetype = 'hound';
    } else if (this.round >= 5 && this.zombiesToSpawn === 1 && this.round % 3 === 0) {
      archetype = 'brute';
    } else if (this.round >= 4 && Math.random() < 0.1) {
      archetype = 'brute';
    } else if (this.round >= 3 && Math.random() < 0.16) {
      archetype = 'bloated';
    } else if (this.round >= 2 && Math.random() < 0.2) {
      archetype = 'runner';
    } else if (this.round >= 2 && Math.random() < 0.16) {
      archetype = 'crawler';
    }

    const rig = createZombieRig(archetype, this.currentMapId);
    // Zombie GLB materials already inherit pre-warmed height-fog hooks from AssetLibrary!
    const houndStats = archetype === 'hound' ? computeHoundStats(this.round, diff) : null;
    const baseHp = computeZombieHealth(this.round, diff.healthMult);
    const hp =
      houndStats
        ? houndStats.hp
        : archetype === 'brute'
          ? baseHp * 3.1
          : archetype === 'bloated'
            ? baseHp * 1.45
            : archetype === 'crawler'
              ? baseHp * 0.8
              : archetype === 'runner'
                ? baseHp * 0.85
                : baseHp;
    const baseSpd = computeZombieSpeed(this.round, diff.speedMult);
    const speed =
      houndStats
        ? houndStats.speed
        : archetype === 'runner'
          ? Math.min(5.4, baseSpd * 1.38)
          : archetype === 'crawler'
            ? baseSpd * 1.12
            : archetype === 'brute'
              ? baseSpd * 0.78
              : archetype === 'bloated'
                ? baseSpd * 0.72
                : baseSpd * (0.88 + Math.random() * 0.24);

    // Ensure flow-field matches player's exact cell before choosing spawn window
    this.pathfinder.updateGoal(this.px, this.pz);

    // CRITICAL FIX: Only spawn at windows whose interior entry point is actually
    // REACHABLE from the player (never behind locked blast doors or debris!)
    const reachableWindows = this.builtMap.windows.filter(
      (w) => this.pathfinder.getDistanceAt(w.spec.entryX, w.spec.entryZ) !== -1
    );
    const candidateWindows = reachableWindows.length > 0 ? reachableWindows : this.builtMap.windows;

    const sorted = [...candidateWindows].sort(
      (a, b) =>
        this.pathfinder.getDistanceAt(a.spec.entryX, a.spec.entryZ) -
          this.pathfinder.getDistanceAt(b.spec.entryX, b.spec.entryZ) ||
        Math.hypot(a.spec.x - this.px, a.spec.z - this.pz) - Math.hypot(b.spec.x - this.px, b.spec.z - this.pz)
    );
    // During Dark Fog (every 5th round), spawn unpredictably from ANY reachable window (flanks included!)
    const pool = this.isHoundRound ? sorted : sorted.slice(0, Math.min(4, sorted.length));
    const win = pool[Math.floor(Math.random() * pool.length)];

    const spawnX = archetype === 'hound' ? win.spec.entryX + (Math.random() - 0.5) * 2 : win.spec.spawnX + (Math.random() - 0.5) * 1.4;
    const spawnZ = archetype === 'hound' ? win.spec.entryZ + (Math.random() - 0.5) * 2 : win.spec.spawnZ + (Math.random() - 0.5) * 1.4;

    rig.root.position.set(spawnX, 0, spawnZ);
    this.scene.add(rig.root);

    this.zombies.push({
      id: this.nextZombieId++,
      archetype,
      rig,
      x: spawnX,
      y: 0,
      z: spawnZ,
      yaw: 0,
      hp,
      maxHp: hp,
      speed,
      curSpeed: houndStats ? speed * 0.55 : speed,
      damage: houndStats ? houndStats.damage : archetype === 'brute' ? diff.damagePerHit * 1.35 : diff.damagePerHit,
      state: archetype === 'hound' ? 'chasing' : 'approaching_window',
      windowRef: archetype === 'hound' ? null : win,
      attackTimer: houndStats ? houndStats.attackWindup : 0.4,
      boardTimer: 0.8,
      animPhase: Math.random() * Math.PI * 2,
      hitFlash: 0,
      deathTimer: 0,
      groanTimer: 1.5 + Math.random() * 4.0,
      vaultProgress: 0,
      vaultDuration: 1.25,
      vaultStartX: spawnX,
      vaultStartZ: spawnZ,
      vaultDustDone: false,
      vaultPitch: 0,
      vaultRoll: 0,
      vaultScaleY: 1,
      vaultUndo: [],
      flankBias: ((this.nextZombieId % 5) - 2) * 0.24,
      knockVX: 0,
      knockVZ: 0,
    });
  }

  private updateZombies(dt: number): void {
    // Co-op clients interpolate host's authoritative zombie snapshots instead of simulating AI locally
    if (this.coop.role === 'client') {
      const lk = Math.min(1, dt * 12);
      for (let i = this.zombies.length - 1; i >= 0; i--) {
        const z = this.zombies[i];
        if (z.hitFlash > 0) {
          z.hitFlash -= dt;
          setRigHitFlash(z.rig, z.hitFlash > 0, z.archetype === 'crawler');
        }
        if (z.state === 'dying') {
          z.deathTimer -= dt;
          if (z.rig.isGlb && z.rig.mixer) {
            setSubtreeMatrixAutoSkip(z.rig.root, false);
            z.rig.mixer.update(dt);
            markRigSkeletonsDirty(z.rig);
            if (z.deathTimer < 0.35) z.rig.root.position.y = THREE.MathUtils.lerp(z.rig.root.position.y, -0.45, dt * 4);
          } else {
            z.rig.root.rotation.x = THREE.MathUtils.lerp(z.rig.root.rotation.x, -Math.PI / 2.1, dt * 7);
          }
          if (z.deathTimer <= 0) {
            this.disposeZombieRig(z);
            this.zombies.splice(i, 1);
          }
          continue;
        }
        if (z.netTargetX !== undefined && z.netTargetZ !== undefined) {
          z.x = THREE.MathUtils.lerp(z.x, z.netTargetX, lk);
          z.y = THREE.MathUtils.lerp(z.y, z.netTargetY ?? 0, lk);
          z.z = THREE.MathUtils.lerp(z.z, z.netTargetZ, lk);
          z.yaw = z.netTargetYaw ?? z.yaw;
        }
        z.rig.root.position.set(z.x, z.y, z.z);
        z.rig.root.rotation.set(0, z.yaw, 0);
        if (z.rig.isGlb && z.rig.mixer) {
          if (z.state === 'breaking_window') playZombieAnim(z.rig, 'attack');
          else if (z.archetype === 'crawler') playZombieAnim(z.rig, 'crawl');
          else if (z.archetype === 'runner' || z.archetype === 'hound') playZombieAnim(z.rig, 'run');
          else playZombieAnim(z.rig, 'walk');
          z.rig.mixer.update(dt);
          markRigSkeletonsDirty(z.rig);
        }
      }
      return;
    }

    const trapBox = this.blueprint.trap;
    const squadPlayers = this.coop.role === 'host' ? this.getAllSquadPlayers() : null;
    // Sync yuka crowd vehicles once per frame (O(N) instead of O(N²)!)
    while (this.yukaVehicles.length < this.zombies.length) {
      this.yukaVehicles.push(new Vehicle());
    }
    for (let k = 0; k < this.zombies.length; k++) {
      const zk = this.zombies[k];
      const vk = this.yukaVehicles[k];
      vk.position.set(zk.x, 0, zk.z);
      vk.boundingRadius = zk.rig.hitRadius;
    }

    for (let i = this.zombies.length - 1; i >= 0; i--) {
      const z = this.zombies[i];

      // Restore previous frame's additive vault/horror bone pose ONLY when mixer will tick (avoids 1-frame snaps at LOD 2/4!)
      if (z.vaultUndo.length > 0) {
        let shouldRestore = z.state === 'dying' || z.state === 'vaulting' || !z.rig.isGlb || !z.rig.mixer;
        if (!shouldRestore) {
          this.tmpSphere.center.set(z.x, z.y + 1.0, z.z);
          this.tmpSphere.radius = 1.65;
          const distPre = Math.hypot(this.px - z.x, this.pz - z.z);
          const inViewPre = distPre < 3.2 || this.tmpFrustum.intersectsSphere(this.tmpSphere);
          shouldRestore = shouldTickZombieMixer(this.devFrameCount, z.id, inViewPre, distPre, false);
        }
        if (shouldRestore) {
          for (const u of z.vaultUndo) {
            u.bone.rotation.x -= u.dx;
            if (u.dy) u.bone.rotation.y -= u.dy;
            if (u.dz) u.bone.rotation.z -= u.dz;
          }
          z.vaultUndo.length = 0;
        }
      }

      if (z.state === 'dying') {
        z.deathTimer -= dt;
        // If killed while climbing over a window sill, drop the body back down to the floor naturally
        if (z.y > 0) {
          z.y = Math.max(0, z.y - dt * 3.8);
          z.rig.root.position.y = z.y;
        }
        // Weighted, direction-dependent non-repetitive collapse (falls away from projectile momentum!)
        const dv = z.rig.deathVariant ?? (z.id % 4);
        const targetRoll = z.collapseRoll ?? (dv === 1 ? 0.28 : dv === 2 ? -0.26 : 0);
        const targetPitch = z.collapsePitch ?? (dv === 0 ? -0.18 : dv === 3 ? 0.16 : -0.1);
        z.rig.root.rotation.z = THREE.MathUtils.lerp(z.rig.root.rotation.z, targetRoll, Math.min(1, dt * 6));
        z.rig.root.rotation.x = THREE.MathUtils.lerp(
          z.rig.root.rotation.x,
          z.rig.isGlb ? targetPitch : -Math.PI / 2.1,
          Math.min(1, dt * 6)
        );
        if (z.collapseYawDelta) {
          z.rig.root.rotation.y += z.collapseYawDelta * dt * 0.9;
        }
        z.rig.root.scale.set(1, 1, 1);
        if (z.rig.jawBone && z.rig.jawBaseX !== undefined) {
          z.rig.jawBone.rotation.x = THREE.MathUtils.lerp(z.rig.jawBone.rotation.x, z.rig.jawBaseX + 0.34, dt * 8);
        }
        if (z.rig.isGlb && z.rig.mixer) {
          setSubtreeMatrixAutoSkip(z.rig.root, false);
          z.rig.mixer.update(dt);
          markRigSkeletonsDirty(z.rig);
          if (z.deathTimer < 0.35) {
            z.rig.root.position.y = THREE.MathUtils.lerp(z.rig.root.position.y, -0.45, dt * 4);
          }
        } else {
          z.rig.root.position.y = THREE.MathUtils.lerp(z.rig.root.position.y, -0.3, dt * 4);
        }
        if (z.deathTimer <= 0) {
          this.disposeZombieRig(z);
          this.zombies.splice(i, 1);
        }
        continue;
      }

      // Hit flash + Blind Stalker predator silhouette & readable lunge windup telegraph!
      if (z.hitFlash > 0) {
        z.hitFlash -= dt;
        setRigHitFlash(z.rig, z.hitFlash > 0, z.archetype === 'crawler');
      } else if (z.archetype === 'hound') {
        const lungeTelegraph = z.state === 'chasing' && z.attackTimer <= 0.26 && Math.hypot(this.px - z.x, this.pz - z.z) < 2.2;
        const emHex = lungeTelegraph ? 0x7a2410 : this.fogBlend > 0.15 ? 0x3b1e0c : 0x1a0c06;
        const emInt = lungeTelegraph ? 0.62 : this.fogBlend > 0.15 ? 0.26 + this.fogBlend * 0.18 : 0.1;
        for (const m of z.rig.bodyMaterials) {
          m.emissive.setHex(emHex);
          m.emissiveIntensity = emInt;
        }
      }

      // Electric Arc Trap kills zombies stepping through the doorway frame (hounds are IMMUNE!)
      if (
        !isZombieImmuneToTrap(z.archetype) &&
        this.builtMap.trap.active &&
        z.x >= trapBox.minX &&
        z.x <= trapBox.maxX &&
        z.z >= trapBox.minZ - 0.5 &&
        z.z <= trapBox.maxZ + 0.5
      ) {
        this.particles.addLightningArc(new THREE.Vector3(z.x, 1.8, z.z), new THREE.Vector3(z.x, 0.2, z.z), 0x38bdf8);
        this.damageZombie(z, 999999, false, false);
        continue;
      }

      // Spatialized groan, Blind Stalker hunting click & stride-synced footsteps (NZ-009)
      z.groanTimer -= dt;
      if (z.groanTimer <= 0) {
        z.groanTimer = z.archetype === 'hound' ? 1.8 + Math.random() * 2.2 : 3.5 + Math.random() * 5.0;
        const dist = Math.hypot(z.x - this.px, z.z - this.pz);
        const relAngle = Math.atan2(z.x - this.px, z.z - this.pz) + this.yaw;
        const occluded = this.isBlockedByClosedDoor(this.px, this.pz, z.x, z.z);
        if (z.archetype === 'hound' && dist < 13) {
          this.audio.playBlindStalkerHunt({ x: z.x, y: z.y + 1.0, z: z.z }, dist);
        } else {
          this.audio.playZombieGroan(
            dist,
            -Math.sin(relAngle),
            z.archetype === 'hound',
            z.archetype,
            { x: z.x, y: z.y + 1.4, z: z.z },
            occluded
          );
        }
        if (dist < 16 && z.speed > 0.3) {
          this.audio.playZombieLocomotionStep(
            z.archetype,
            { x: z.x, y: z.y + 0.1, z: z.z },
            this.getSurfaceAt(z.x, z.z).surface,
            occluded
          );
        }
      }

      let targetDirX = 0;
      let targetDirZ = 0;

      if (z.state === 'approaching_window' && z.windowRef) {
        const w = z.windowRef.spec;
        const tx = w.x - w.dirX * 1.1;
        const tz = w.z - w.dirZ * 1.1;
        const d = Math.hypot(tx - z.x, tz - z.z);
        if (d < 0.75) {
          z.state = 'breaking_window';
          z.boardTimer = 0.7;
        } else {
          targetDirX = (tx - z.x) / d;
          targetDirZ = (tz - z.z) / d;
        }
      } else if (z.state === 'breaking_window' && z.windowRef) {
        const w = z.windowRef;
        z.yaw = Math.atan2(w.spec.dirX, w.spec.dirZ);
        if (w.boardCount > 0) {
          z.boardTimer -= dt;
          if (z.boardTimer <= 0) {
            z.boardTimer = 1.05;
            w.boardCount--;
            const board = w.boards[w.boardCount];
            if (board) board.visible = false;
            const bPos = new THREE.Vector3(w.spec.x, 1.5, w.spec.z);
            this.particles.burstWoodSplinters(bPos, 7);
            this.physics.spawnFlyingPlank(bPos, w.spec.dirX, w.spec.dirZ);
            this.audio.playBoardEvent(false, { x: w.spec.x, y: 1.5, z: w.spec.z });
            if (this.coop.role === 'host') {
              this.coop.broadcast({ type: 'board', windowId: w.spec.id, boardCount: w.boardCount });
            }
          }
        } else {
          z.state = 'vaulting';
          z.vaultStartX = z.x;
          z.vaultStartZ = z.z;
          z.vaultProgress = 0;
          z.vaultDustDone = false;
          z.vaultDuration =
            z.archetype === 'runner' || z.archetype === 'hound'
              ? 0.82
              : z.archetype === 'crawler'
                ? 1.05
                : z.archetype === 'brute'
                  ? 1.42
                  : 1.26;
        }
      } else if (z.state === 'vaulting' && z.windowRef) {
        const w = z.windowRef.spec;
        z.vaultProgress = Math.min(1, z.vaultProgress + dt / Math.max(0.25, z.vaultDuration));
        const pose = sampleVaultPose(z.vaultProgress, z.archetype);

        // Interpolate smoothly from exterior grab position right over the 1.0m sill to interior landing point
        const endX = w.entryX;
        const endZ = w.entryZ;
        z.x = THREE.MathUtils.lerp(z.vaultStartX, endX, pose.horiz);
        z.z = THREE.MathUtils.lerp(z.vaultStartZ, endZ, pose.horiz);
        z.y = pose.y;
        z.yaw = Math.atan2(w.dirX, w.dirZ);
        z.vaultPitch = pose.pitch;
        z.vaultRoll = pose.roll;
        z.vaultScaleY = pose.scaleY;

        if (!z.vaultDustDone && z.vaultProgress >= 0.14) {
          z.vaultDustDone = true;
          this.particles.burstMuzzleSmoke(new THREE.Vector3(w.x, 1.04, w.z));
        }

        if (z.vaultProgress >= 1) {
          z.state = 'chasing';
          z.windowRef = null;
          z.y = 0;
          z.vaultPitch = 0;
          z.vaultRoll = 0;
          z.vaultScaleY = 1;
          this.particles.burstMuzzleSmoke(new THREE.Vector3(z.x, 0.15, z.z));
          this.audio.playZombieVaultLand({ x: z.x, y: 0.2, z: z.z }, z.archetype === 'brute');
        }
      } else {
        // CHASING PLAYER — host targets nearest alive squadmate; solo uses flow-field toward local player
        const chaseTarget =
          squadPlayers ? pickNearestAliveTarget(z.x, z.z, squadPlayers) : { id: this.coop.localId, x: this.px, z: this.pz, dist: Math.hypot(this.px - z.x, this.pz - z.z) };
        const tx = chaseTarget ? chaseTarget.x : this.px;
        const tz = chaseTarget ? chaseTarget.z : this.pz;
        const isLocalTarget = !chaseTarget || chaseTarget.id === this.coop.localId;
        const distToPlayer = chaseTarget ? chaseTarget.dist : Math.hypot(this.px - z.x, this.pz - z.z);
        const isHound = z.archetype === 'hound';
        const houndCfg = isHound ? computeHoundStats(this.round, DIFFICULTIES[this.settings.difficulty]) : null;
        if (distToPlayer < 2.2 || !isLocalTarget) {
          targetDirX = (tx - z.x) / Math.max(0.01, distToPlayer);
          targetDirZ = (tz - z.z) / Math.max(0.01, distToPlayer);
        } else {
          const flow = this.pathfinder.getDirectionInto(z.x, z.z, this.tmpFlow);
          if (flow.reachable) {
            // Subtle multi-lane flanking offset; hounds weave more aggressively while closing distance
            const weave = isHound && distToPlayer > 3.0 ? Math.sin(this.worldTime * 3.8 + z.id * 1.7) * 0.26 : 0;
            const flankWeight = distToPlayer > 3.6 ? z.flankBias * (isHound ? 0.85 : 0.55) + weave : weave;
            const fx = flow.dx - flow.dz * flankWeight;
            const fz = flow.dz + flow.dx * flankWeight;
            const fLen = Math.hypot(fx, fz) || 1;
            targetDirX = fx / fLen;
            targetDirZ = fz / fLen;
          } else {
            targetDirX = (tx - z.x) / Math.max(0.01, distToPlayer);
            targetDirZ = (tz - z.z) / Math.max(0.01, distToPlayer);
          }
        }

        // Melee attack when close (and NOT separated by a locked door!)
        const doorBlocked = this.isBlockedByClosedDoor(tx, tz, z.x, z.z);
        const atkRange = houndCfg ? houndCfg.attackRange : z.archetype === 'brute' ? 1.8 : 1.48;
        if (chaseTarget && !doorBlocked && distToPlayer < atkRange) {
          z.attackTimer -= dt;
          if (z.attackTimer <= 0) {
            z.attackTimer = houndCfg ? houndCfg.attackCooldown : 0.95;
            this.audio.playZombieAttack(z.archetype, { x: z.x, y: z.y + 1.4, z: z.z });
            if (isLocalTarget) {
              this.applyDamageToPlayer(z.damage, z.x, z.z);
            } else {
              this.coop.sendTo(chaseTarget.id, { type: 'zhit', targetId: chaseTarget.id, damage: z.damage });
            }
          }
        } else {
          const minWindup = houndCfg ? houndCfg.attackWindup : 0.2;
          z.attackTimer = Math.max(minWindup, z.attackTimer - dt * 0.5);
        }
      }

      // Crowd separation powered by `yuka` SeparationBehavior (positions pre-synced once per frame!)
      const veh = this.yukaVehicles[i];
      veh.neighbors.length = 0;
      for (let j = 0; j < this.zombies.length; j++) {
        if (j === i) continue;
        const other = this.zombies[j];
        if (other.state === 'dying') continue;
        const dx = z.x - other.x;
        const dz = z.z - other.z;
        if (dx * dx + dz * dz < 1.8) {
          veh.neighbors.push(this.yukaVehicles[j]);
        }
      }
      let sepX = 0;
      let sepZ = 0;
      if (veh.neighbors.length > 0) {
        this.yukaForce.set(0, 0, 0);
        this.yukaSepBehavior.calculate(veh, this.yukaForce);
        sepX = this.yukaForce.x * 1.9;
        sepZ = this.yukaForce.z * 1.9;
      }

      // Decay knockback impulse smoothly
      z.knockVX *= Math.max(0, 1 - dt * 8);
      z.knockVZ *= Math.max(0, 1 - dt * 8);

      if (targetDirX !== 0 || targetDirZ !== 0) {
        // THE OBSERVER: freezes rigidly while directly in player's gaze, stalks rapidly in periphery!
        const distNow = Math.hypot(this.px - z.x, this.pz - z.z);
        const observerWatched =
          z.archetype === 'bloated' &&
          z.state === 'chasing' &&
          isEntityInPlayerGaze(this.px, this.pz, this.yaw, z.x, z.z, 0.80, 24);
        // THE MIMIC: emits deceptive behind-player knocks while flanking out of sight
        if (
          z.archetype === 'runner' &&
          z.state === 'chasing' &&
          distNow > 6.5 &&
          distNow < 18 &&
          this.mimicCueCooldown <= 0 &&
          !isEntityInPlayerGaze(this.px, this.pz, this.yaw, z.x, z.z, 0.55, 22)
        ) {
          this.mimicCueCooldown = 16 + Math.random() * 14;
          this.audio.playBehindCue(this.px, this.pz, this.yaw);
        }
        // THE CRAWLER: subtly clings/rises along corridor walls outside melee range
        if (z.archetype === 'crawler' && z.state === 'chasing') {
          const nearWall =
            this.collidesAt(z.x + 0.9, z.z, 0.25) ||
            this.collidesAt(z.x - 0.9, z.z, 0.25) ||
            this.collidesAt(z.x, z.z + 0.9, 0.25) ||
            this.collidesAt(z.x, z.z - 0.9, 0.25);
          z.y = THREE.MathUtils.lerp(z.y, computeCrawlerClingOffset(distNow, this.worldTime, z.id, nearWall), Math.min(1, dt * 6));
        }

        // Predatory chase acceleration for False Human (`hound`), peripheral surge for Observer
        const baseTargetSpd =
          z.archetype === 'hound' && z.state === 'chasing' && distNow < 10
            ? z.speed * 1.06
            : z.archetype === 'bloated' && z.state === 'chasing'
              ? observerWatched
                ? 0.04
                : z.speed * 1.32
              : z.speed;
        const accelRate = z.archetype === 'hound' ? 11.5 : 18;
        z.curSpeed = THREE.MathUtils.lerp(z.curSpeed ?? z.speed, baseTargetSpd, Math.min(1, dt * accelRate));
        const effSpeed = observerWatched || this.devFreezeEnemies ? 0 : z.curSpeed;
        const mx = targetDirX * effSpeed + sepX + z.knockVX;
        const mz = targetDirZ * effSpeed + sepZ + z.knockVZ;
        const mLen = Math.hypot(mx, mz);
        const step = Math.min(effSpeed, mLen) * dt;
        const nx = z.x + (mx / Math.max(0.001, mLen)) * step;
        const nz = z.z + (mz / Math.max(0.001, mLen)) * step;

        // Only enforce walls & melee near-plane stop distance during chasing
        // (prevents zombies from clipping through the camera and exposing hollow backfaces!)
        if (z.state === 'chasing') {
          const minStopDist = z.archetype === 'brute' ? 1.32 : 1.08;
          const nextDist = Math.hypot(nx - this.px, nz - this.pz);
          if (nextDist >= minStopDist) {
            if (!this.collidesAt(nx, z.z, 0.36)) z.x = nx;
            if (!this.collidesAt(z.x, nz, 0.36)) z.z = nz;
          }
        } else {
          z.x = nx;
          z.z = nz;
        }
        // Weighted natural turn rate toward heading (no instant robotic 180° snaps!)
        if (!this.devFreezeEnemies) {
          const desiredYaw = Math.atan2(targetDirX, targetDirZ);
          let dYaw = desiredYaw - z.yaw;
          while (dYaw > Math.PI) dYaw -= Math.PI * 2;
          while (dYaw < -Math.PI) dYaw += Math.PI * 2;
          z.yaw += dYaw * Math.min(1, dt * (z.archetype === 'hound' ? 11.5 : 6.8));
        }
      }

      // Update skeletal GLB AnimationMixer OR procedural limb animation!
      z.animPhase += dt * (z.speed * 3.1);
      const prevPosX = z.rig.root.position.x;
      const prevPosY = z.rig.root.position.y;
      const prevPosZ = z.rig.root.position.z;
      const prevRotX = z.rig.root.rotation.x;
      const prevRotY = z.rig.root.rotation.y;
      const prevRotZ = z.rig.root.rotation.z;
      const prevScaleY = z.rig.root.scale.y;
      z.rig.root.position.set(z.x, z.y, z.z);
      z.rig.root.rotation.set(z.vaultPitch, z.yaw, z.vaultRoll);
      z.rig.root.scale.set(1, z.vaultScaleY, 1);
      const zMoved =
        Math.abs(z.x - prevPosX) > 0.0005 ||
        Math.abs(z.y - prevPosY) > 0.0005 ||
        Math.abs(z.z - prevPosZ) > 0.0005 ||
        Math.abs(z.vaultPitch - prevRotX) > 0.0005 ||
        Math.abs(z.yaw - prevRotY) > 0.0005 ||
        Math.abs(z.vaultRoll - prevRotZ) > 0.0005 ||
        Math.abs(z.vaultScaleY - prevScaleY) > 0.0005;

      if (z.rig.isGlb && z.rig.mixer) {
        const dzSq = (this.px - z.x) * (this.px - z.x) + (this.pz - z.z) * (this.pz - z.z);
        const distToP = Math.sqrt(dzSq);
        // NZ-007/007B: Real camera-frustum sphere culling + dirty mark on offscreen re-entry!
        this.tmpSphere.center.set(z.x, z.y + 1.0, z.z);
        this.tmpSphere.radius = 1.65;
        const inRealView = distToP < 3.2 || this.tmpFrustum.intersectsSphere(this.tmpSphere);
        const wasVisible = z.rig.root.visible;
        z.rig.root.visible = inRealView;
        const reEnteredView = !wasVisible && inRealView;
        if (reEnteredView) markRigSkeletonsDirty(z.rig);
        const baseSpd = computeZombieSpeed(this.round, DIFFICULTIES[this.settings.difficulty].speedMult);
        const targetYawForAnim = z.state === 'vaulting' && z.windowRef ? Math.atan2(z.windowRef.spec.dirX, z.windowRef.spec.dirZ) : z.yaw;
        const playerYawFromZ = Math.atan2(this.px - z.x, this.pz - z.z);
        if (z.impactTimer && z.impactTimer > 0) z.impactTimer = Math.max(0, z.impactTimer - dt);
        if (z.staggerTimer && z.staggerTimer > 0) z.staggerTimer = Math.max(0, z.staggerTimer - dt);
        const impW =
          z.impactTimer && z.impactDuration && z.impactDuration > 0.01
            ? Math.min(1, z.impactTimer / z.impactDuration)
            : 0;
        const { telemetry } = updateZombieAnimController(z.rig, z.archetype, this.devFrameCount, {
          dt,
          speed: z.speed,
          baseSpeed: baseSpd,
          distToPlayer: distToP,
          playerYawFromZombie: playerYawFromZ,
          isAttacking: z.state === 'breaking_window' || z.attackTimer > 0.65,
          isCrawling: z.archetype === 'crawler',
          isVaulting: z.state === 'vaulting',
          isDead: false,
          staggerTimer: Math.max(z.hitFlash, z.staggerTimer ?? 0),
          impactWeight: impW,
          impactSpineX: z.impactSpineX,
          impactSpineZ: z.impactSpineZ,
          impactHeadX: z.impactHeadX,
          impactHeadY: z.impactHeadY,
          targetYaw: targetYawForAnim,
          currentYaw: z.yaw,
          worldTime: this.worldTime,
          seed: z.id,
          inView: inRealView,
          undoOut: z.vaultUndo,
        });
        // NZ-007B: Skip 66-bone updateMatrixWorld traversal when invisible or static between LOD ticks!
        const zNeedsMW = inRealView && (zMoved || telemetry.mixerTicked || z.state === 'vaulting' || reEnteredView);
        setSubtreeMatrixAutoSkip(z.rig.root, !zNeedsMW);

        // Layer additive climb/tuck bone pose onto Mixamo skeleton while vaulting the window!
        if (z.state === 'vaulting' && z.rig.vaultBones) {
          markRigSkeletonsDirty(z.rig);
          const pose = sampleVaultPose(z.vaultProgress, z.archetype);
          const tk = pose.tuck;
          const vb = z.rig.vaultBones;
          const pushBone = (bone: THREE.Object3D | null, deltaX: number) => {
            if (!bone || Math.abs(deltaX) < 0.001) return;
            bone.rotation.x += deltaX;
            z.vaultUndo.push({ bone, dx: deltaX });
          };
          // Bow spine forward, tuck thighs up toward chest, fold shins back, reach hands forward onto sill
          pushBone(vb.spine, 0.34 * tk);
          pushBone(vb.leftUpLeg, (-0.88 - pose.legSwing * 0.22) * tk);
          pushBone(vb.rightUpLeg, (-0.88 + pose.legSwing * 0.22) * tk);
          pushBone(vb.leftLeg, 1.05 * tk);
          pushBone(vb.rightLeg, 0.95 * tk);
          pushBone(vb.leftArm, -0.34 * tk);
          pushBone(vb.rightArm, -0.34 * tk);
        }
      } else {
        if (z.state === 'vaulting') {
          const pose = sampleVaultPose(z.vaultProgress, z.archetype);
          const tk = pose.tuck;
          z.rig.leftLeg.rotation.x = -1.05 * tk + pose.legSwing * 0.28;
          z.rig.rightLeg.rotation.x = -1.05 * tk - pose.legSwing * 0.28;
          z.rig.leftArm.rotation.x = -1.1 * tk - Math.sin(z.vaultProgress * Math.PI * 2) * 0.2;
          z.rig.rightArm.rotation.x = -1.1 * tk + Math.sin(z.vaultProgress * Math.PI * 2) * 0.2;
          z.rig.head.rotation.z = pose.roll * 0.5;
        } else {
          const swing = Math.sin(z.animPhase) * (z.archetype === 'hound' ? 0.65 : 0.55);
          z.rig.leftLeg.rotation.x = swing;
          z.rig.rightLeg.rotation.x = -swing;
          if (z.archetype === 'hound') {
            z.rig.leftArm.rotation.x = -swing;
            z.rig.rightArm.rotation.x = swing;
          } else {
            const atkLift = z.state === 'breaking_window' || z.attackTimer > 0.72 ? Math.sin(this.worldTime * 16) * 0.45 : 0;
            z.rig.leftArm.rotation.x = -0.15 + swing * 0.25 + atkLift;
            z.rig.rightArm.rotation.x = -0.15 - swing * 0.25 - atkLift;
            z.rig.head.rotation.z = Math.sin(z.animPhase * 0.5) * 0.1;
          }
        }
      }
    }
  }

  private triggerGameOver(): void {
    this.health = 0;
    this.downed = false;
    this.phase = 'gameover';
    this.needsStaticRender = true;
    this.audio.playGameOver();
    if (document.pointerLockElement === this.renderer.domElement) {
      document.exitPointerLock?.();
    }
    const { isNewHighScore } = recordLeaderboardEntry({
      mapId: this.currentMapId,
      difficulty: this.settings.difficulty,
      round: this.round,
      kills: this.kills,
      headshots: this.headshots,
      score: this.totalScore,
    });
    this.isNewHighScore = isNewHighScore;
    this.emitHud(true);
  }

  private applyDamageToPlayer(dmg: number, attackerX?: number, attackerZ?: number): void {
    if (this.phase !== 'playing' || this.godMode || this.downed) return;
    if (this.devGodMode) return;
    this.health -= dmg;
    this.timeSinceHit = 0;
    this.damageAlpha = Math.min(0.95, this.damageAlpha + 0.62);
    if (attackerX !== undefined && attackerZ !== undefined) {
      this.damageHitAngle = computeDirectionalHitAngle(this.px, this.pz, this.yaw, attackerX, attackerZ);
    } else {
      this.damageHitAngle = 0;
    }
    const reducedFx = Boolean(this.settings.reducedMotion) || this.settings.horrorIntensity === 'reduced';
    if (!reducedFx) {
      this.glitchPulse = Math.max(this.glitchPulse, dmg >= 30 ? 0.11 : 0.06);
    }
    this.screenShake = Math.max(this.screenShake, reducedFx ? 0.02 : 0.09);
    this.audio.playPlayerDamage();

    if (this.health <= 0) {
      // Quick Revive solo self-revive!
      if (this.perks.has('quickrevive') && this.revivesLeft > 0) {
        this.revivesLeft--;
        this.perks.delete('quickrevive');
        this.phase = 'reviving';
        this.reviveTimer = 2.0;
        this.health = 1;
        this.audio.playPowerUp();
        // Knock back nearby zombies so player wakes up safe
        for (const z of this.zombies) {
          const dx = z.x - this.px;
          const dz = z.z - this.pz;
          const d = Math.hypot(dx, dz);
          if (d < 5.5 && d > 0.01) {
            z.x += (dx / d) * 3.5;
            z.z += (dz / d) * 3.5;
          }
        }
        this.particles.burstExplosion(new THREE.Vector3(this.px, 0.9, this.pz), 0x2563eb, 4.5);
        return;
      }

      // In co-op, enter 30s downed state so a teammate can revive you!
      if (this.coop.role !== 'solo' && this.coop.connectedCount > 1) {
        this.health = 0;
        this.downed = true;
        this.bleedoutTimer = 30;
        this.pushPopup('DOWNED — WAIT FOR REVIVE', 'warning', '#ef4444');
        this.emitHud(true);
        if (this.coop.role === 'host') this.checkSquadWipe();
        return;
      }

      this.triggerGameOver();
    }
  }

  private updateDoorsAndWorld(dt: number): void {
    // Sliding blast doors / clearing debris
    for (const d of this.builtMap.doors) {
      if (d.opened && d.openProgress < 1) {
        d.openProgress = Math.min(1, d.openProgress + dt * 1.9);
        d.mesh.position.y = d.baseY + d.openProgress * (d.spec.height + 0.8);
        if (d.openProgress >= 0.99 && d.spec.kind === 'debris') {
          d.mesh.visible = false;
        }
      }
    }

    // Decay explosion camera roll & drive subtle periodic horror power brownouts (Round 2+)
    this.explodeRoll = THREE.MathUtils.lerp(this.explodeRoll, 0, Math.min(1, dt * 7.5));
    this.powerDip = Math.max(0, this.powerDip - dt * 0.85);
    this.updatePowerSequence(dt);
    if (this.phase === 'playing' && this.round >= 2 && this.worldTime >= this.nextBrownoutAt) {
      this.nextBrownoutAt = this.worldTime + 28 + Math.random() * 18;
      this.powerDip = Math.max(this.powerDip, 0.72);
    }

    // Living industrial world animations (swaying cables/chains, curtains, flicker, beacon, drips)
    const westDoorOpen = this.builtMap.doors.some((d) => d.spec.id === 'depot_west_gate' && d.opened);
    const eastDoorOpen = this.builtMap.doors.some((d) => d.spec.id === 'depot_east_gate' && d.opened);
    const anyYardDoorOpen = westDoorOpen || eastDoorOpen;
    this.builtMap.updateDetail(
      dt,
      this.worldTime,
      this.powerOn,
      this.fogBlend,
      this.powerDip,
      this.particles,
      this.effectiveTier !== 'low' && !this.settings.reducedMotion,
      this.horrorDirector.state.blackout,
      this.horrorDirector.state.chainImpulse,
      this.horrorDirector.state.curtainGust,
      this.px,
      this.pz,
      anyYardDoorOpen,
      westDoorOpen,
      eastDoorOpen,
      this.getCurrentZoneId()
    );
    // Proximity-driven 3D HRTF sewer drip & cryo-pod hum (smoothly attenuated by distance)
    this.audio.updateExpansionAmbience(this.px, this.pz, this.powerOn, this.horrorDirector.state.blackout);

    // REAL rigged GLB horror apparition (#1 window look-away vanish & #8 peripheral retreating silhouette!)
    const silSlot = this.horrorDirector.state.silhouetteSlot;
    const silAlpha = this.horrorDirector.state.silhouetteAlpha;
    const isPeriph = this.horrorDirector.state.silhouettePeripheral;
    if (silSlot >= 0 && silAlpha > 0.05 && assetLibrary.ready) {
      if (!this.apparitionRig) {
        this.apparitionRig = createZombieRig('walker', this.currentMapId);
        playZombieAnim(this.apparitionRig, 'idle');
        this.apparitionRig.root.traverse((obj) => {
          if (obj instanceof THREE.Mesh && obj.material instanceof THREE.MeshStandardMaterial) {
            const isoMat = obj.material.clone();
            isoMat.color.setHex(0x1f262e);
            isoMat.roughness = 0.85;
            isoMat.emissive.setHex(0x3b4d63);
            isoMat.emissiveIntensity = 0.52;
            isoMat.transparent = true;
            isoMat.opacity = 0.0;
            obj.material = isoMat;
          }
        });
        this.scene.add(this.apparitionRig.root);
      }
      if (isPeriph) {
        if (!this.peripheralAnchor.active) {
          const side = this.horrorDirector.state.silhouetteSide || 1;
          // Place genuinely OUTSIDE flashlight core (0.80 rad -> cos=0.70 < 0.80 trigger threshold!)
          const angle = this.yaw + side * 0.80;
          const bx = -Math.sin(angle);
          const bz = -Math.cos(angle);
          this.peripheralAnchor = {
            x: this.px + bx * 6.8,
            z: this.pz + bz * 6.8,
            ry: angle + Math.PI,
            backX: bx,
            backZ: bz,
            active: true,
          };
        }
        const retreatDist = this.horrorDirector.state.silhouetteRetreat * 4.2;
        this.apparitionRig.root.position.set(
          this.peripheralAnchor.x + this.peripheralAnchor.backX * retreatDist,
          0,
          this.peripheralAnchor.z + this.peripheralAnchor.backZ * retreatDist
        );
        this.apparitionRig.root.rotation.set(0, this.peripheralAnchor.ry, 0);
      } else {
        this.peripheralAnchor.active = false;
        const slot = this.apparitionSlots[silSlot % this.apparitionSlots.length];
        this.apparitionRig.root.position.set(slot.x, 0, slot.z);
        this.apparitionRig.root.rotation.set(0, slot.ry + Math.sin(this.worldTime * 0.45) * 0.06, 0);
      }
      this.apparitionRig.root.visible = true;
      this.apparitionRig.root.traverse((obj) => {
        if (obj instanceof THREE.Mesh && obj.material instanceof THREE.MeshStandardMaterial && obj.material.transparent) {
          obj.material.opacity = Math.min(0.86, silAlpha);
        }
      });
      this.apparitionRig.mixer?.update(dt * 0.55);
      markRigSkeletonsDirty(this.apparitionRig);
    } else {
      this.peripheralAnchor.active = false;
      if (this.apparitionRig) this.apparitionRig.root.visible = false;
    }

    // #6: Slowly opening non-progression utility doors
    this.watchingFacility?.updatePhantomDoor(
      this.horrorDirector.state.phantomDoorId,
      this.horrorDirector.state.phantomDoorProgress,
      dt
    );

    // #9: Apparently dormant non-combat infected husk (reuses frozen walker geometry, ZERO creature redesign/hitbox!)
    const dormAlert = this.horrorDirector.state.dormantAlertLevel;
    if (this.phase === 'playing' && assetLibrary.ready) {
      if (!this.dormantRig) {
        this.dormantRig = createZombieRig('walker', this.currentMapId, 'walker');
        playZombieAnim(this.dormantRig, 'idle');
        this.dormantHeadBone = this.dormantRig.animBones?.head ?? null;
        this.dormantRig.root.position.set(this.dormantPos.x, 0, this.dormantPos.z);
        this.dormantRig.root.rotation.set(0.32, this.dormantPos.yaw, 0);
        this.dormantRig.root.scale.setScalar(0.92);
        this.scene.add(this.dormantRig.root);
      }
      this.dormantRig.root.visible = true;
      // Advance idle mixer so the slumped husk breathes organically (ZERO bind T-pose!)
      this.dormantRig.mixer?.update(dt * (0.28 + dormAlert * 0.55));
      markRigSkeletonsDirty(this.dormantRig);
      // Slump down when dormant, slowly straighten & turn head toward player when alert!
      const slumpX = THREE.MathUtils.lerp(0.32, 0.04, dormAlert);
      this.dormantRig.root.rotation.x = slumpX;
      this.dormantRig.root.position.y = THREE.MathUtils.lerp(-0.18, 0.0, dormAlert);
      if (this.dormantHeadBone) {
        const toPlayer = Math.atan2(this.px - this.dormantPos.x, this.pz - this.dormantPos.z) - this.dormantPos.yaw;
        const clamped = THREE.MathUtils.clamp(Math.atan2(Math.sin(toPlayer), Math.cos(toPlayer)), -0.75, 0.75);
        this.dormantHeadBone.rotation.y = clamped * dormAlert;
        this.dormantHeadBone.rotation.x = THREE.MathUtils.lerp(0.45, -0.05, dormAlert);
      }
    } else if (this.dormantRig) {
      this.dormantRig.root.visible = false;
    }

    // Power Switch lever animation
    const targetLever = this.powerOn ? -0.65 : 0.65;
    this.builtMap.powerSwitch.lever.rotation.x = THREE.MathUtils.lerp(
      this.builtMap.powerSwitch.lever.rotation.x,
      targetLever,
      dt * 10
    );

    // Perk machines glow bright when Power is ON
    for (const pm of this.builtMap.perkMachines) {
      pm.panelMat.emissiveIntensity = this.powerOn || pm.spec.perkId === 'quickrevive' ? 1.15 : 0.18;
      pm.light.intensity = this.powerOn || pm.spec.perkId === 'quickrevive' ? 4.8 : 1.0;
    }
    this.builtMap.packAPunch.light.intensity = this.powerOn ? 7.5 : 1.8;

    // Electric Arc Trap update
    const trap = this.builtMap.trap;
    if (trap.active) {
      trap.timer -= dt;
      trap.arcGroup.visible = Math.random() > 0.12;
      trap.light.intensity = 10 + Math.random() * 8;
      const tb = this.blueprint.trap;
      if (
        this.px >= tb.minX &&
        this.px <= tb.maxX &&
        this.pz >= tb.minZ - 0.35 &&
        this.pz <= tb.maxZ + 0.35
      ) {
        this.applyDamageToPlayer(35 * dt, (tb.minX + tb.maxX) * 0.5, (tb.minZ + tb.maxZ) * 0.5);
      }
      if (trap.timer <= 0) {
        trap.active = false;
        trap.cooldown = 18;
        trap.arcGroup.visible = false;
        trap.light.intensity = 1.6;
      }
    } else if (trap.cooldown > 0) {
      trap.cooldown -= dt;
    }

    // Mystery Box cycle animation
    const mb = this.builtMap.mysteryBox;
    const lidTarget = this.boxState === 'idle' ? 0 : -1.55;
    mb.lid.rotation.x = THREE.MathUtils.lerp(mb.lid.rotation.x, lidTarget, dt * 8);

    if (this.boxState === 'spinning') {
      this.boxTimer -= dt;
      this.boxCycleTimer -= dt;
      mb.displayMount.position.y = THREE.MathUtils.lerp(mb.displayMount.position.y, 1.85, dt * 2.5);
      if (this.boxCycleTimer <= 0) {
        this.boxCycleTimer = 0.12;
        const pool = Object.keys(WEAPONS).filter((k) => k !== 'ironhand') as WeaponId[];
        const randId = pool[Math.floor(Math.random() * pool.length)];
        this.showBoxWeapon(randId);
      }
      if (this.boxTimer <= 0) {
        this.boxState = 'ready';
        this.boxTimer = 9.0;
        this.showBoxWeapon(this.boxResultWeapon);
        this.audio.playPurchase();
        if (this.coop.role !== 'solo') {
          this.coop.broadcast({ type: 'box', state: 'ready', weaponId: this.boxResultWeapon });
        }
      }
    } else if (this.boxState === 'ready') {
      this.boxTimer -= dt;
      if (this.boxDisplayMesh) {
        this.boxDisplayMesh.rotation.y += dt * 1.4;
      }
      if (this.boxTimer <= 0) {
        this.boxState = 'closing';
        this.boxTimer = 0.7;
      }
    } else if (this.boxState === 'closing') {
      this.boxTimer -= dt;
      mb.displayMount.position.y = THREE.MathUtils.lerp(mb.displayMount.position.y, 0.9, dt * 5);
      if (this.boxTimer <= 0) {
        this.boxState = 'idle';
        this.clearBoxDisplay();
        if (this.coop.role !== 'solo') this.coop.broadcast({ type: 'box', state: 'idle' });
      }
    }
  }

  private showBoxWeapon(id: WeaponId): void {
    this.clearBoxDisplay();
    const built = buildWeaponModel(id, false, this.texFactory.papCamoTex, true);
    this.boxDisplayMesh = built.root;
    this.builtMap.mysteryBox.displayMount.add(this.boxDisplayMesh);
  }

  private updateInteraction(): void {
    let best: { prompt: InteractPrompt; dist: number; action: () => void } | null = null;
    const consider = (x: number, z: number, maxD: number, prompt: InteractPrompt, action: () => void): void => {
      const d = Math.hypot(x - this.px, z - this.pz);
      if (d <= maxD && (!best || d < best.dist)) {
        best = { prompt, dist: d, action };
      }
    };

    // Downed teammates (highest priority co-op revive prompt!)
    if (!this.downed && this.coop.role !== 'solo') {
      for (const [peerId, av] of this.remoteAvatars) {
        if (av.state !== 'downed') continue;
        const pct = this.reviveHoldTargetId === peerId ? Math.round(this.reviveHoldProgress * 100) : 0;
        consider(
          av.targetX,
          av.targetZ,
          2.6,
          {
            id: `revive_${peerId}`,
            label: pct > 0 ? `REVIVING TEAMMATE (${pct}%)` : 'HOLD [E] TO REVIVE TEAMMATE',
            sublabel: 'STAND CLOSE & HOLD E',
            canAfford: true,
            key: 'E',
            progress: pct / 100,
          },
          () => {
            this.reviveHoldTargetId = peerId;
          }
        );
      }
    }

    // Doors
    for (const door of this.builtMap.doors) {
      if (door.opened) continue;
      consider(
        door.spec.x,
        door.spec.z,
        3.2,
        {
          id: door.spec.id,
          label: `OPEN ${door.spec.label}`,
          cost: door.spec.cost,
          canAfford: this.points >= door.spec.cost,
          key: 'E',
        },
        () => {
          if (this.points < door.spec.cost) return this.audio.playErrorBuzz();
          this.points -= door.spec.cost;
          door.opened = true;
          this.coop.broadcast({ type: 'door', doorId: door.spec.id });
          this.audio.playDoorOpen(door.spec.kind, { x: door.spec.x, y: 1.5, z: door.spec.z });
          this.refreshDoorPathfinding();
          this.pushPopup(`${door.spec.label} UNLOCKED`, 'powerup', '#f59e0b');
        }
      );
    }

    // Window Barricade repair
    for (const win of this.builtMap.windows) {
      if (win.boardCount >= 4) continue;
      consider(
        win.spec.x,
        win.spec.z,
        2.7,
        {
          id: win.spec.id,
          label: 'REBUILD BARRICADE',
          sublabel: win.repairedThisRound < 8 ? '+10 PTS' : 'BOARD CAP REACHED',
          canAfford: true,
          key: 'E',
        },
        () => {
          if (win.boardCount < 4) {
            win.boards[win.boardCount].visible = true;
            win.boardCount++;
            this.audio.playBoardEvent(true, { x: win.spec.x, y: 1.5, z: win.spec.z });
            if (this.coop.role !== 'solo') {
              this.coop.broadcast({ type: 'board', windowId: win.spec.id, boardCount: win.boardCount });
            }
            if (win.repairedThisRound < 8) {
              win.repairedThisRound++;
              this.addPoints(10, true);
            }
          }
        }
      );
    }

    // Health Kit Wall-Buy (100 PTS, holds up to 5)
    const mkPos = this.builtMap.medkitPos;
    const isFull = this.medkits >= MAX_MEDKITS;
    consider(
      mkPos.x,
      mkPos.z,
      2.6,
      {
        id: 'wb_medkit',
        label: isFull ? `HEALTH KITS FULL (${this.medkits}/${MAX_MEDKITS})` : 'BUY HEALTH KIT',
        sublabel: 'PRESS [H] FOR MAX HEALTH',
        cost: isFull ? undefined : MEDKIT_COST,
        canAfford: !isFull && this.points >= MEDKIT_COST,
        key: 'E',
      },
      () => {
        if (this.medkits >= MAX_MEDKITS) return this.audio.playErrorBuzz();
        if (this.points < MEDKIT_COST) return this.audio.playErrorBuzz();
        this.points -= MEDKIT_COST;
        this.medkits = Math.min(MAX_MEDKITS, this.medkits + 1);
        this.audio.playPurchase();
        this.pushPopup(`+1 HEALTH KIT (${this.medkits}/${MAX_MEDKITS})`, 'powerup', '#34d399');
        this.emitHud(true);
      }
    );

    // Frag Grenade Wall-Buy right beside Health Kit (50 PTS, holds up to 5)
    const grPos = this.builtMap.grenadePos;
    const grFull = this.grenades >= MAX_GRENADES;
    consider(
      grPos.x,
      grPos.z,
      2.6,
      {
        id: 'wb_grenade',
        label: grFull ? `GRENADES FULL (${this.grenades}/${MAX_GRENADES})` : 'BUY FRAG GRENADE',
        sublabel: 'PRESS [G] TO THROW',
        cost: grFull ? undefined : GRENADE_COST,
        canAfford: !grFull && this.points >= GRENADE_COST,
        key: 'E',
      },
      () => {
        if (this.grenades >= MAX_GRENADES) return this.audio.playErrorBuzz();
        if (this.points < GRENADE_COST) return this.audio.playErrorBuzz();
        this.points -= GRENADE_COST;
        this.grenades = Math.min(MAX_GRENADES, this.grenades + 1);
        this.audio.playPurchase();
        this.pushPopup(`+1 FRAG GRENADE (${this.grenades}/${MAX_GRENADES})`, 'powerup', '#fbbf24');
        this.emitHud(true);
      }
    );

    // Wall-Buy Weapons / Ammo Refill
    for (const wb of this.builtMap.wallBuys) {
      const def = WEAPONS[wb.spec.weaponId];
      const owned = this.inventory.find((w) => w.defId === wb.spec.weaponId);
      const cost = owned ? (owned.upgraded ? def.papAmmoCost ?? 2250 : def.ammoCost ?? 250) : def.wallCost ?? 500;
      consider(
        wb.pos.x,
        wb.pos.z,
        2.8,
        {
          id: wb.spec.id,
          label: owned ? `BUY AMMO: ${owned.upgraded ? def.papName : def.name}` : `BUY ${def.name}`,
          cost,
          canAfford: this.points >= cost,
          key: 'E',
        },
        () => {
          if (this.points < cost) return this.audio.playErrorBuzz();
          this.points -= cost;
          this.audio.playPurchase();
          if (owned) {
            owned.mag = this.getEffectiveMagSize(owned);
            owned.reserve = Math.round(def.maxReserve * (owned.upgraded ? 1.5 : 1));
          } else {
            this.giveWeapon(wb.spec.weaponId);
          }
        }
      );
    }

    // Power Switch
    if (!this.powerOn) {
      const ps = this.builtMap.powerSwitch.position;
      consider(
        ps.x,
        ps.z,
        2.8,
        { id: 'power', label: 'ACTIVATE MAIN POWER', sublabel: 'ENABLES PERKS, FORGE & TRAPS', canAfford: true, key: 'E' },
        () => {
          this.coop.broadcast({ type: 'power' });
          this.beginPowerSequence();
        }
      );
    }

    // Perk Machines
    for (const pm of this.builtMap.perkMachines) {
      const def = PERKS[pm.spec.perkId];
      if (this.perks.has(def.id)) continue;
      const requiresPow = def.id !== 'quickrevive';
      const powered = !requiresPow || this.powerOn;
      consider(
        pm.spec.x,
        pm.spec.z,
        2.6,
        {
          id: pm.spec.id,
          label: powered ? `BUY ${def.name}` : 'REQUIRES POWER',
          sublabel: def.description,
          cost: powered ? def.cost : undefined,
          canAfford: powered && this.points >= def.cost,
          key: 'E',
        },
        () => {
          if (!powered || this.points < def.cost) return this.audio.playErrorBuzz();
          this.points -= def.cost;
          this.perks.add(def.id);
          if (def.id === 'juggernog') {
            this.maxHealth = JUG_PLAYER_HEALTH;
            this.health = JUG_PLAYER_HEALTH;
          }
          this.audio.playPowerUp();
          this.pushPopup(def.name, 'powerup', def.hex);
        }
      );
    }

    // Mystery Box
    const mbPos = this.builtMap.mysteryBox.position;
    if (this.boxState === 'idle') {
      consider(
        mbPos.x,
        mbPos.z,
        2.9,
        {
          id: 'mystery_box',
          label: 'MYSTERY BOX',
          sublabel: 'RANDOM WEAPON OR WONDER GEAR',
          cost: MYSTERY_BOX_COST,
          canAfford: this.points >= MYSTERY_BOX_COST,
          key: 'E',
        },
        () => {
          if (this.points < MYSTERY_BOX_COST) return this.audio.playErrorBuzz();
          this.points -= MYSTERY_BOX_COST;
          this.boxState = 'spinning';
          this.boxTimer = 2.4;
          this.boxCycleTimer = 0.05;
          this.boxResultWeapon = pickRandomBoxWeapon(this.inventory.map((w) => w.defId));
          this.audio.playMysteryBoxOpen({ x: mbPos.x, y: 1.0, z: mbPos.z });
          if (this.coop.role !== 'solo') this.coop.broadcast({ type: 'box', state: 'spinning' });
        }
      );
    } else if (this.boxState === 'ready') {
      const def = WEAPONS[this.boxResultWeapon];
      consider(
        mbPos.x,
        mbPos.z,
        2.9,
        { id: 'box_claim', label: `TAKE ${def.name}`, canAfford: true, key: 'E' },
        () => {
          this.giveWeapon(this.boxResultWeapon);
          this.audio.playWeaponSwitch(this.boxResultWeapon);
          this.boxState = 'closing';
          this.boxTimer = 0.4;
        }
      );
    }

    // Pack-a-Punch Forge
    const pap = this.builtMap.packAPunch.position;
    const curW = this.activeWeapon;
    if (curW && !curW.upgraded) {
      consider(
        pap.x,
        pap.z,
        3.0,
        {
          id: 'pap',
          label: this.powerOn ? `FORGE ${WEAPONS[curW.defId].name}` : 'FORGE REQUIRES POWER',
          sublabel: this.powerOn ? `→ ${WEAPONS[curW.defId].papName}` : undefined,
          cost: this.powerOn ? PACK_A_PUNCH_COST : undefined,
          canAfford: this.powerOn && this.points >= PACK_A_PUNCH_COST,
          key: 'E',
        },
        () => {
          if (!this.powerOn || this.points < PACK_A_PUNCH_COST) return this.audio.playErrorBuzz();
          this.points -= PACK_A_PUNCH_COST;
          curW.upgraded = true;
          const def = WEAPONS[curW.defId];
          curW.mag = this.getEffectiveMagSize(curW);
          curW.reserve = Math.round(def.maxReserve * 1.5);
          this.equipViewModel();
          this.audio.playPackAPunch({ x: pap.x, y: 1.4, z: pap.z });
          this.showBanner(def.papName, 'WEAPON FORGED', 2.4);
        }
      );
    }

    // Electric Arc Trap Switch
    const tr = this.blueprint.trap;
    if (!this.builtMap.trap.active) {
      consider(
        tr.switchX,
        tr.switchZ,
        2.8,
        {
          id: tr.id,
          label: !this.powerOn ? 'TRAP REQUIRES POWER' : this.builtMap.trap.cooldown > 0 ? 'TRAP RECHARGING' : `ACTIVATE ${tr.label}`,
          cost: this.powerOn && this.builtMap.trap.cooldown <= 0 ? tr.cost : undefined,
          canAfford: this.powerOn && this.builtMap.trap.cooldown <= 0 && this.points >= tr.cost,
          key: 'E',
        },
        () => {
          if (!this.powerOn || this.builtMap.trap.cooldown > 0 || this.points < tr.cost) return this.audio.playErrorBuzz();
          this.points -= tr.cost;
          this.builtMap.trap.active = true;
          this.builtMap.trap.timer = 18;
          this.audio.playPowerOn();
          this.pushPopup('ARC TRAP ENGAGED', 'powerup', '#38bdf8');
          if (this.coop.role !== 'solo') this.coop.broadcast({ type: 'trap', active: true, timer: 18 });
        }
      );
    }

    this.interactPrompt = best ? (best as { prompt: InteractPrompt }).prompt : null;
    this.pendingInteractAction = best ? (best as { action: () => void }).action : null;
  }

  private pendingInteractAction: (() => void) | null = null;

  private giveWeapon(id: WeaponId): void {
    const def = WEAPONS[id];
    const inst: WeaponInstance = { defId: id, mag: def.magSize, reserve: def.maxReserve, upgraded: false };
    if (this.inventory.length < 2) {
      this.inventory.push(inst);
      this.activeSlot = this.inventory.length - 1;
    } else {
      this.inventory[this.activeSlot] = inst;
    }
    this.equipViewModel();
  }

  private updateTimersAndFeedback(dt: number): void {
    this.screenShake = Math.max(0, this.screenShake - dt * 1.1);
    this.damageAlpha = Math.max(0, this.damageAlpha - dt * 0.85);
    this.glitchPulse = Math.max(0, this.glitchPulse - dt);
    this.healPulse = Math.max(0, this.healPulse - dt * 1.6);
    this.nukeFlash = Math.max(0, this.nukeFlash - dt * 1.4);
    this.hitmarkerAlpha = Math.max(0, this.hitmarkerAlpha - dt * 4.2);

    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer < 0.6) this.bannerAlpha = Math.max(0, this.bannerTimer / 0.6);
    } else {
      this.bannerAlpha = 0;
    }

    for (let i = this.popups.length - 1; i >= 0; i--) {
      this.popups[i].life -= dt;
      if (this.popups[i].life <= 0) this.popups.splice(i, 1);
    }
  }

  private intersectRaySphere(origin: THREE.Vector3, dir: THREE.Vector3, center: THREE.Vector3, radius: number): number | null {
    this.tmpVec2.subVectors(origin, center);
    const b = this.tmpVec2.dot(dir);
    const c = this.tmpVec2.dot(this.tmpVec2) - radius * radius;
    const disc = b * b - c;
    if (disc < 0) return null;
    const t = -b - Math.sqrt(disc);
    return t >= 0 ? t : null;
  }

  private isBlockedByClosedDoor(ax: number, az: number, bx: number, bz: number): boolean {
    for (const d of this.builtMap.doors) {
      if (d.opened) continue;
      const c = d.collider;
      // Fast 2D slab check for segment A->B against closed door footprint
      const dx = bx - ax;
      const dz = bz - az;
      let tmin = 0;
      let tmax = 1;
      if (Math.abs(dx) < 1e-6) {
        if (ax < c.minX || ax > c.maxX) continue;
      } else {
        const tx1 = (c.minX - ax) / dx;
        const tx2 = (c.maxX - ax) / dx;
        tmin = Math.max(tmin, Math.min(tx1, tx2));
        tmax = Math.min(tmax, Math.max(tx1, tx2));
      }
      if (Math.abs(dz) < 1e-6) {
        if (az < c.minZ || az > c.maxZ) continue;
      } else {
        const tz1 = (c.minZ - az) / dz;
        const tz2 = (c.maxZ - az) / dz;
        tmin = Math.max(tmin, Math.min(tz1, tz2));
        tmax = Math.min(tmax, Math.max(tz1, tz2));
      }
      if (tmax >= tmin) return true;
    }
    return false;
  }

  private getCurrentZoneName(): string {
    for (const z of this.blueprint.zones) {
      if (this.px >= z.minX && this.px <= z.maxX && this.pz >= z.minZ && this.pz <= z.maxZ) {
        return z.name;
      }
    }
    return this.blueprint.name;
  }

  private emitHud(force: boolean): void {
    if (this.disposed && !force) return;
    const def = this.activeWeapon ? WEAPONS[this.activeWeapon.defId] : null;
    const secondary = this.inventory.length > 1 ? this.inventory[this.activeSlot === 0 ? 1 : 0] : null;
    this.touchControls?.setVisible(this.phase === 'playing');
    this.onHudUpdate({
      phase: this.phase,
      round: this.round,
      roundFlash: this.roundFlash,
      isHoundRound: this.isHoundRound,
      zombiesRemaining: this.zombiesToSpawn + this.countAliveZombies(),
      points: this.points,
      totalScore: this.totalScore,
      kills: this.kills,
      headshots: this.headshots,
      shotsFired: this.shotsFired,
      shotsHit: this.shotsHit,
      health: Math.ceil(this.health),
      maxHealth: this.maxHealth,
      stamina: this.stamina,
      grenades: this.grenades,
      medkits: this.medkits,
      revivesLeft: this.revivesLeft,
      powerOn: this.powerOn,
      activeWeapon: this.activeWeapon ? { ...this.activeWeapon } : null,
      secondaryWeapon: secondary ? { ...secondary } : null,
      isReloading: this.reloadTimer > 0,
      reloadProgress: this.reloadTimer > 0 ? 1 - this.reloadTimer / this.reloadDuration : 0,
      isAds: this.mouseDownRight,
      isSprinting: this.keys.has('ShiftLeft') && this.keys.has('KeyW'),
      spreadFactor: def ? (this.mouseDownRight ? def.adsSpread : def.spread) : 0.02,
      hitmarkerKind: this.hitmarkerKind,
      hitmarkerAlpha: this.hitmarkerAlpha,
      damageAlpha: this.damageAlpha,
      damageHitAngle: this.damageHitAngle,
      lowHpVignette: this.lowHpVignette,
      healPulse: this.healPulse,
      nukeFlash: this.nukeFlash,
      perks: Array.from(this.perks),
      activePowerUps: { ...this.activePowerUps },
      interactPrompt: this.interactPrompt,
      popups: [...this.popups],
      bannerText: this.bannerText,
      bannerSubtext: this.bannerSubtext,
      bannerAlpha: this.bannerAlpha,
      fps: this.currentFps,
      zoneName: this.getCurrentZoneName(),
      pointerLocked: this.pointerLocked,
      isNewHighScore: this.isNewHighScore,
      coopCount: this.coop.connectedCount,
      isDowned: this.downed,
      bleedoutTimer: this.bleedoutTimer,
    });
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code) && this.phase === 'playing') {
      e.preventDefault();
    }
    this.keys.add(e.code);

    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (this.phase === 'playing') this.pauseGame();
      else if (this.phase === 'paused') this.resumeGame();
      return;
    }

    if (this.phase !== 'playing') return;

    // Secret cheat codes (STRICTLY disabled during co-op multiplayer!)
    const target = e.target as HTMLElement | null;
    const isTypingInField =
      target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT');
    if (this.coop.role === 'solo' && !isTypingInField && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && e.key.length === 1) {
      this.cheatBuffer = (this.cheatBuffer + e.key.toLowerCase()).slice(-16);
      if (this.cheatBuffer.endsWith('kamil')) {
        this.cheatBuffer = '';
        const bonus = 9_999_999;
        this.points += bonus;
        this.totalScore += bonus;
        this.audio.playPowerUp();
        this.pushPopup(`+${bonus.toLocaleString()}`, 'powerup', '#facc15');
        this.showBanner('CHEAT ACTIVATED', 'KAMIL · +9,999,999 PTS', 2.4);
        this.emitHud(true);
      } else if (this.cheatBuffer.endsWith('5008')) {
        this.cheatBuffer = '';
        this.godMode = !this.godMode;
        if (this.godMode) {
          this.health = this.maxHealth;
          this.stamina = 1;
          this.damageAlpha = 0;
          this.healPulse = 1;
        }
        this.audio.playPowerUp();
        this.pushPopup(this.godMode ? 'GOD MODE ON' : 'GOD MODE OFF', 'powerup', this.godMode ? '#38bdf8' : '#94a3b8');
        this.showBanner(
          this.godMode ? 'GOD MODE ACTIVATED' : 'GOD MODE DISABLED',
          this.godMode ? '5008 · INVINCIBLE · UNLIMITED STAMINA' : '5008 · MORTAL AGAIN',
          2.4
        );
        this.emitHud(true);
      } else if (this.cheatBuffer.endsWith('hound')) {
        this.cheatBuffer = '';
        for (const z of this.zombies) this.disposeZombieRig(z);
        this.zombies = [];
        this.betweenRoundTimer = 0;
        this.startRound(5);
        this.pushPopup('SKIPPED TO ROUND 5', 'powerup', '#94a3b8');
        this.emitHud(true);
      }
    }

    if (isTypingInField) return;

    if (!e.repeat) {
      if (e.code === 'KeyR') this.triggerReload();
      else if (e.code === 'KeyE') this.pendingInteractAction?.();
      else if (e.code === 'KeyF' || e.code === 'KeyV') this.performKnife();
      else if (e.code === 'KeyG') this.throwGrenade();
      else if (e.code === 'KeyH') this.useMedkit();
      else if (e.code === 'Digit1' && this.inventory.length > 0 && this.activeSlot !== 0) {
        this.activeSlot = 0;
        this.equipViewModel();
        if (this.activeWeapon) this.audio.playWeaponSwitch(this.activeWeapon.defId);
      } else if (e.code === 'Digit2' && this.inventory.length > 1 && this.activeSlot !== 1) {
        this.activeSlot = 1;
        this.equipViewModel();
        if (this.activeWeapon) this.audio.playWeaponSwitch(this.activeWeapon.defId);
      } else if (e.code === 'KeyQ' && this.inventory.length > 1) {
        this.activeSlot = this.activeSlot === 0 ? 1 : 0;
        this.equipViewModel();
        if (this.activeWeapon) this.audio.playWeaponSwitch(this.activeWeapon.defId);
      }
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private onMouseMove = (e: MouseEvent): void => {
    if (this.phase !== 'playing' || !this.pointerLocked) return;

    // Chromium/Windows emits fake cursor-recenter warp deltas right after lock engages
    if (this.ignoreMouseEvents > 0) {
      this.ignoreMouseEvents--;
      return;
    }
    if (performance.now() < this.lockWarmupUntil) return;

    const rawX = e.movementX;
    const rawY = e.movementY;
    if (!Number.isFinite(rawX) || !Number.isFinite(rawY)) return;

    // Drop Chromium/webview pointer-lock warp glitches (sudden ±180px..±2000px jumps in one event)
    if (Math.abs(rawX) > 160 || Math.abs(rawY) > 160) return;

    // Smooth per-event clamp prevents high-polling bursts from snapping camera off-screen
    const dx = Math.max(-85, Math.min(85, rawX));
    const dy = Math.max(-85, Math.min(85, rawY));

    const sens = 0.0022 * this.settings.sensitivity;
    this.yaw -= dx * sens;
    if (this.yaw > Math.PI) this.yaw -= Math.PI * 2;
    else if (this.yaw < -Math.PI) this.yaw += Math.PI * 2;

    const inv = this.settings.invertY ? -1 : 1;
    this.pitch = THREE.MathUtils.clamp(this.pitch - dy * sens * inv, -1.45, 1.45);
    // Per-weapon weighted directional inertia lag sway on camera turn (NZ-008)
    if (!this.settings.reducedMotion) {
      const inert = this.activeWeapon ? WEAPON_HANDLING[this.activeWeapon.defId].inertiaAmt : 1.0;
      this.swayX = THREE.MathUtils.clamp(this.swayX - dx * 0.00062 * inert, -0.055, 0.055);
      this.swayY = THREE.MathUtils.clamp(this.swayY + dy * 0.00042 * inert, -0.036, 0.036);
    }
  };

  private onMouseDown = (e: MouseEvent): void => {
    if (this.phase !== 'playing') return;
    this.audio.unlock();
    if (e.target === this.renderer.domElement && !this.pointerLocked) {
      this.requestPointerLockSafe();
    }
    if (e.button === 0) this.mouseDownLeft = true;
    if (e.button === 2) this.mouseDownRight = true;
  };

  private onMouseUp = (e: MouseEvent): void => {
    if (e.button === 0) this.mouseDownLeft = false;
    if (e.button === 2) this.mouseDownRight = false;
  };

  private onWheel = (): void => {
    if (this.phase === 'playing' && this.inventory.length > 1) {
      this.activeSlot = this.activeSlot === 0 ? 1 : 0;
      this.equipViewModel();
    }
  };

  private onContextMenu = (e: Event): void => {
    if (this.phase === 'playing') e.preventDefault();
  };

  private onPointerLockChange = (): void => {
    const locked = document.pointerLockElement === this.renderer.domElement;
    this.pointerLocked = locked;
    if (locked) {
      // Discard the first 2 events / 60ms warmup where Chromium reports stale cursor-warp deltas
      this.ignoreMouseEvents = 2;
      this.lockWarmupUntil = performance.now() + 60;
    } else {
      this.mouseDownLeft = false;
      this.mouseDownRight = false;
    }
    this.emitHud(true);
  };

  private onVisibilityChange = (): void => {
    const hidden = document.hidden;
    this.tabHidden = hidden;
    this.audio.setTabHidden(hidden);
    if (hidden) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
      this.mouseDownLeft = false;
      this.mouseDownRight = false;
      this.keys.clear();
    } else if (!this.disposed && this.rafId === 0) {
      this.lastTime = performance.now();
      this.needsStaticRender = true;
      this.rafId = requestAnimationFrame(this.loop);
    }
  };

  private resize = (): void => {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.applyGraphicsSettings();
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.pipeline.setSize(w, h);
    this.needsStaticRender = true;
  };

  private bindEvents(): void {
    window.addEventListener('resize', this.resize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('wheel', this.onWheel, { passive: true });
    window.addEventListener('contextmenu', this.onContextMenu);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
  }

  private initGroundFogTexture(): void {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d')!;
    const g = ctx.createRadialGradient(128, 128, 8, 128, 128, 124);
    g.addColorStop(0, 'rgba(200, 220, 240, 0.88)');
    g.addColorStop(0.42, 'rgba(150, 175, 200, 0.48)');
    g.addColorStop(0.75, 'rgba(110, 130, 155, 0.14)');
    g.addColorStop(1, 'rgba(90, 110, 135, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
    const tex = new THREE.CanvasTexture(c);
    this.groundFogTex = tex;
    this.groundFogMat = new THREE.MeshBasicMaterial({
      map: tex,
      color: 0x253242,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
  }

  private rebuildGroundFogSheets(): void {
    let sharedGeo: THREE.BufferGeometry | null = null;
    while (this.groundFogGroup.children.length > 0) {
      const child = this.groundFogGroup.children.pop() as THREE.Mesh;
      if (!sharedGeo) sharedGeo = child.geometry;
    }
    sharedGeo?.dispose();
    this.groundFogSheets = [];
    if (!this.groundFogMat) return;
    // NZ-007D: Evenly spaced non-piling grid on medium cuts stacked transparent overdraw in half
    // while keeping full atmospheric coverage across every zone!
    const count = this.effectiveTier === 'low' ? 6 : this.effectiveTier === 'medium' ? 8 : 20;
    const { minX, maxX, minZ, maxZ } = this.blueprint.bounds;
    const planeSize = this.effectiveTier === 'medium' ? 18 : 15;
    const geo = new THREE.PlaneGeometry(planeSize, planeSize);
    const cols = this.effectiveTier === 'medium' ? 4 : Math.max(2, Math.ceil(Math.sqrt(count)));
    const rows = Math.max(2, Math.ceil(count / cols));
    const spanX = Math.max(4, maxX - minX - 10);
    const spanZ = Math.max(4, maxZ - minZ - 10);
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(geo, this.groundFogMat);
      const baseX =
        this.effectiveTier === 'medium'
          ? minX + 5 + (((i % cols) + 0.5) / cols) * spanX + (Math.random() - 0.5) * 3.0
          : minX + 4 + Math.random() * Math.max(4, maxX - minX - 8);
      const baseZ =
        this.effectiveTier === 'medium'
          ? minZ + 5 + ((Math.floor(i / cols) + 0.5) / rows) * spanZ + (Math.random() - 0.5) * 3.0
          : minZ + 4 + Math.random() * Math.max(4, maxZ - minZ - 8);
      const y = 0.28 + (i % 3) * 0.36;
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(baseX, y, baseZ);
      mesh.scale.setScalar(this.effectiveTier === 'medium' ? 0.92 + Math.random() * 0.22 : 0.85 + Math.random() * 0.65);
      this.groundFogGroup.add(mesh);
      this.groundFogSheets.push({
        mesh,
        baseX,
        baseZ,
        phase: Math.random() * Math.PI * 2,
        speed: 0.14 + Math.random() * 0.18,
        rotSpeed: (Math.random() - 0.5) * 0.08,
      });
    }
    this.groundFogGroup.visible = true;
  }

  private getHorrorCallbacks() {
    return {
      onPowerFail: (isOff: boolean) => {
        this.audio.playPowerFail(isOff);
        this.audio.playMachineryWindDown(isOff);
        if (isOff) this.glitchPulse = Math.max(this.glitchPulse, 0.14);
      },
      onBehindCue: () => this.audio.playBehindCue(this.px, this.pz, this.yaw),
      onMachineryRumble: () => this.audio.playMachineryRumble(),
      onFogSurge: () => this.audio.playDistantDreadEcho(),
      onDeadSilenceEnd: () => this.audio.playDistantDreadEcho(),
      onDoorPressure: () => {
        const sealed = this.builtMap?.doors.find((d) => !d.opened);
        const pos = sealed
          ? { x: sealed.spec.x, y: 1.5, z: sealed.spec.z }
          : { x: this.px + Math.sin(this.yaw) * 4, y: 1.5, z: this.pz + Math.cos(this.yaw) * 4 };
        this.audio.playDoorPressure(pos);
      },
      onFailedIntercom: () => this.audio.playFailedIntercom(),
      onFreightShift: () => this.audio.playFreightShift({ x: 0, y: 1.6, z: -15.2 }),
      onUndercarriageScrape: () => {
        this.audio.playUndercarriageScrape({ x: 0, y: 0.4, z: -15.2 });
        this.audio.playUnderfloorMovement({ x: this.px + Math.sin(this.yaw) * 3.0, y: -0.3, z: this.pz + Math.cos(this.yaw) * 3.0 });
      },
      onChainImpulse: () => {
        this.audio.playBehindCue(this.px, this.pz, this.yaw);
        this.audio.playWallScratch({ x: this.px + Math.cos(this.yaw) * 3.2, y: 1.4, z: this.pz - Math.sin(this.yaw) * 3.2 });
      },
      onQuarantineCurtain: () => this.audio.playDistantDreadEcho(),
      onEnvironmentalChange: () => {
        this.powerDip = Math.max(this.powerDip, 0.55);
        this.audio.playIndependentRelay({ x: this.px - Math.cos(this.yaw) * 4.0, y: 1.5, z: this.pz + Math.sin(this.yaw) * 4.0 });
      },
      // NZ-006: THE WATCHING FACILITY callbacks
      onApparitionVanish: () => {
        const sl = this.apparitionSlots[Math.max(0, this.horrorDirector.state.silhouetteSlot) % this.apparitionSlots.length];
        this.audio.playSoftLatchClick({ x: sl.x, y: 1.5, z: sl.z });
      },
      onMimicStep: (isExtraAfterStop: boolean, stepIdx: number) => {
        this.audio.playMimicFootstep(this.px, this.pz, this.yaw, isExtraAfterStop, stepIdx);
      },
      onFreightImpact: (beat: number) => {
        this.audio.playFreightImpact({ x: 0, y: 1.4, z: -15.2 }, beat);
      },
      onEmergencyAnnouncement: () => {
        this.audio.playEmergencyAnnouncement({ x: this.px, y: 4.5, z: this.pz });
      },
      onObjectDisplace: (zoneId: string) => {
        const curZone = this.getCurrentZoneId();
        const isBoxVis = (box: THREE.Box3) => {
          this.camera.updateMatrixWorld(false);
          this.tmpProjMat.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse);
          this.tmpFrustum.setFromProjectionMatrix(this.tmpProjMat);
          return this.tmpFrustum.intersectsBox(box);
        };
        if (!this.watchingFacility?.displaceZonePropSafe(zoneId, curZone, isBoxVis)) {
          const fallback = this.watchingFacility?.findUnobservedDisplacementZone(curZone, this.visitedZones, isBoxVis);
          if (fallback) {
            this.watchingFacility?.displaceZonePropSafe(fallback, curZone, isBoxVis);
            this.audio.playFurnitureDrag({ x: this.px + 4.5, y: 0.5, z: this.pz - 4.0 });
          }
        } else {
          this.audio.playFurnitureDrag({ x: this.px - 4.5, y: 0.5, z: this.pz - 3.5 });
        }
      },
      onPhantomDoorCreak: (doorId: string) => {
        const entry = this.watchingFacility?.phantomDoors.get(doorId);
        const pos = entry ? { x: entry.def.x, y: 1.2, z: entry.def.z } : { x: this.px + 4, y: 1.2, z: this.pz + 4 };
        this.audio.playPhantomDoorCreak(pos);
      },
      onDistantDistress: () => {
        // Strictly originates from inaccessible sealed rooms/compartments
        const spots = [
          { x: 14.5, y: 1.6, z: 2.0 },    // Locked Admin annex
          { x: 0.0, y: 1.5, z: -18.5 },   // Sealed Boxcar rear bulkhead
          { x: -27.5, y: 1.4, z: -15.0 }, // Cistern dead-end
          { x: 4.0, y: 4.2, z: -9.5 },    // Upper Power catwalk
        ];
        const p = spots[Math.floor(Math.random() * spots.length)];
        this.audio.playDistantDistress(p);
      },
      onSilhouetteRetreat: () => {
        this.audio.playSoftLatchClick({ x: this.peripheralAnchor.x, y: 1.2, z: this.peripheralAnchor.z });
      },
      onDormantAlert: () => {
        this.audio.playDormantExhale({ x: this.dormantPos.x, y: 1.0, z: this.dormantPos.z });
      },
      onStalkerTrail: () => {
        this.watchingFacility?.revealStalkerTrail(this.px, this.pz, this.yaw);
      },
    };
  }

  private isWorldPointVisible(x: number, y: number, z: number): boolean {
    this.camera.updateMatrixWorld(false);
    this.tmpProjMat.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse);
    this.tmpFrustum.setFromProjectionMatrix(this.tmpProjMat);
    this.tmpVisVec.set(x, y, z);
    return this.tmpFrustum.containsPoint(this.tmpVisVec);
  }

  private getCurrentZoneId(): string {
    const zones = this.blueprint?.zones;
    if (zones) {
      for (const z of zones) {
        if (this.px >= z.minX && this.px <= z.maxX && this.pz >= z.minZ && this.pz <= z.maxZ) {
          return z.id;
        }
      }
    }
    return this.pz < -7.5 ? 'yard' : 'bay';
  }

  /**
   * Staged 2.4s power restoration sequence (mechanical switch -> relay -> generator ->
   * emergency circuits -> adjacent rooms -> main illumination -> stabilization).
   */
  private beginPowerSequence(): void {
    if (this.powerOn || this.powerSeqActive) return;
    this.powerSeqActive = true;
    this.powerSeqTimer = 0;
    this.powerSeqStage = 1;
    this.audio.playPowerSequenceStep('switch');
    this.builtMap.powerSwitch.statusMat.color.setHex(0xf59e0b);
    this.builtMap.powerSwitch.light.color.setHex(0xf59e0b);
    this.showBanner('POWER ENGAGING', 'GENERATOR SPINNING UP...', 2.4);
  }

  private updatePowerSequence(dt: number): void {
    if (!this.powerSeqActive) return;
    this.powerSeqTimer += dt;
    const t = this.powerSeqTimer;
    if (this.powerSeqStage === 1 && t >= 0.3) {
      this.powerSeqStage = 2;
      this.audio.playPowerSequenceStep('relay');
    } else if (this.powerSeqStage === 2 && t >= 0.6) {
      this.powerSeqStage = 3;
      this.audio.playPowerSequenceStep('generator');
      this.powerDip = 0.65;
    } else if (this.powerSeqStage === 3 && t >= 1.0) {
      this.powerSeqStage = 4;
      this.audio.playPowerSequenceStep('lights');
      this.powerDip = 0.38;
    } else if (this.powerSeqStage === 4 && t >= 1.45) {
      this.powerSeqStage = 5;
      this.powerOn = true;
      this.builtMap.powerSwitch.statusMat.color.setHex(0x22c55e);
      this.builtMap.powerSwitch.light.color.setHex(0x22c55e);
      this.audio.playPowerOn();
      this.audio.setEnvironment(this.getSurfaceAt(this.px, this.pz).isIndoor, true);
    } else if (this.powerSeqStage === 5 && t >= 2.4) {
      this.powerSeqStage = 6;
      this.powerSeqActive = false;
      this.powerDip = 0;
      this.audio.playPowerSequenceStep('stabilize');
      this.showBanner('POWER RESTORED', 'PERK MACHINES & FORGE ONLINE', 2.4);
      this.pushPopup('POWER RESTORED', 'powerup', '#22c55e');
    }
  }

  public dispose(): void {
    this.disposed = true;
    if (this.roundFlashTimer !== null) {
      window.clearTimeout(this.roundFlashTimer);
      this.roundFlashTimer = null;
    }
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.resize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('wheel', this.onWheel);
    window.removeEventListener('contextmenu', this.onContextMenu);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onWebGLContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.onWebGLContextRestored);
    this.contextLostEl?.remove();
    this.contextLostEl = null;
    this.clearDynamicEntities();
    if (this.apparitionRig) {
      this.scene.remove(this.apparitionRig.root);
      this.apparitionRig.mixer?.stopAllAction();
      this.apparitionRig.root.traverse((obj) => {
        if (obj instanceof THREE.Mesh && obj.material instanceof THREE.Material) {
          obj.material.dispose();
        }
      });
      this.apparitionRig = null;
    }
    this.builtMap?.dispose();
    this.lightning?.dispose();
    let fogGeo: THREE.BufferGeometry | null = null;
    while (this.groundFogGroup.children.length > 0) {
      const child = this.groundFogGroup.children.pop() as THREE.Mesh;
      if (!fogGeo) fogGeo = child.geometry;
    }
    fogGeo?.dispose();
    this.groundFogTex?.dispose();
    this.groundFogMat?.dispose();
    disposeGrenadeAssets();
    this.powerUpCoreGeo.dispose();
    this.powerUpRingGeo.dispose();
    this.powerUpMats.forEach((pm) => { pm.core.dispose(); pm.ring.dispose(); });
    this.powerUpMats.clear();
    for (const av of this.remoteAvatars.values()) this.disposeRemoteAvatar(av);
    this.remoteAvatars.clear();
    this.coop?.disconnect();
    this.physics?.dispose();
    this.particles?.dispose();
    this.pipeline?.dispose();
    this.touchControls?.dispose();
    this.texFactory.dispose();
    this.audio.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
