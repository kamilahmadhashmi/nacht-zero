export type GamePhase = 'menu' | 'playing' | 'paused' | 'reviving' | 'gameover';

export type DifficultyId = 'recruit' | 'soldier' | 'nightmare';

export type MapId = 'depot';

export type GraphicsQuality = 'auto' | 'low' | 'medium' | 'high' | 'cinematic';

export type HorrorIntensity = 'full' | 'moderate' | 'reduced';

export type FrameCap = '30' | '60' | 'uncapped';

export type VisualStyle = 'ps2' | 'modern';

export type WeaponId =
  | 'ironhand'
  | 'stahl'
  | 'trencher'
  | 'viper'
  | 'valkyrie'
  | 'buzzsaw'
  | 'wraith'
  | 'solaris'
  | 'volt';

export type PerkId = 'juggernog' | 'speedcola' | 'doubletap' | 'quickrevive' | 'staminup';

export type PowerUpType = 'max_ammo' | 'insta_kill' | 'double_points' | 'nuke' | 'carpenter';

export type ZombieArchetype = 'walker' | 'runner' | 'crawler' | 'brute' | 'bloated' | 'hound';

export interface WeaponDef {
  id: WeaponId;
  name: string;
  papName: string;
  category: 'pistol' | 'rifle' | 'shotgun' | 'smg' | 'ar' | 'lmg' | 'wonder';
  magSize: number;
  maxReserve: number;
  damage: number;
  papDamage: number;
  headshotMult: number;
  fireRate: number; // shots per second
  papFireRateMult: number;
  reloadTime: number; // seconds
  automatic: boolean;
  pellets: number;
  papPellets?: number;
  spread: number; // radians hipfire
  adsSpread: number;
  recoilPitch: number;
  recoilYaw: number;
  range: number;
  wallCost?: number;
  ammoCost?: number;
  papAmmoCost?: number;
  boxWeight: number;
  moveSpeedMult: number;
  adsFov: number;
  tracerColor: number;
  papTracerColor: number;
  muzzleColor: number;
  explosiveRadius?: number;
  papExplosiveRadius?: number;
  chainCount?: number;
  papChainCount?: number;
  bodyColor: number;
  accentColor: number;
}

export interface WeaponInstance {
  defId: WeaponId;
  mag: number;
  reserve: number;
  upgraded: boolean;
}

export interface PerkDef {
  id: PerkId;
  name: string;
  shortName: string;
  cost: number;
  color: number;
  hex: string;
  description: string;
}

export interface DifficultyConfig {
  id: DifficultyId;
  label: string;
  subtitle: string;
  healthMult: number;
  speedMult: number;
  damagePerHit: number;
  pointsMult: number;
  spawnCapBonus: number;
}

export interface GameSettings {
  sensitivity: number;
  fov: number;
  invertY: boolean;
  masterVolume: number;
  sfxVolume: number;
  creatureVolume?: number;
  ambienceVolume: number;
  uiVolume: number;
  musicVolume: number;
  muted: boolean;
  audioReducedIntensity?: boolean;
  directionalCaptions?: boolean;
  graphics: GraphicsQuality;
  frameCap?: FrameCap;
  horrorIntensity?: HorrorIntensity;
  visualStyle: VisualStyle;
  showCrosshair: boolean;
  reducedMotion: boolean;
  reducedFlashing?: boolean;
  brightness?: number;
  touchSensitivity?: number;
  difficulty: DifficultyId;
  mapId: MapId;
}

export interface LeaderboardEntry {
  id: string;
  mapId: MapId;
  difficulty: DifficultyId;
  round: number;
  kills: number;
  headshots: number;
  score: number;
  date: string;
}

export interface InteractPrompt {
  id: string;
  label: string;
  sublabel?: string;
  cost?: number;
  canAfford: boolean;
  key: string;
  progress?: number;
}

export interface HudPopup {
  id: number;
  text: string;
  kind: 'points' | 'powerup' | 'round' | 'warning' | 'kill';
  color: string;
  life: number;
}

export interface GameHudState {
  phase: GamePhase;
  round: number;
  roundFlash: boolean;
  isHoundRound: boolean;
  zombiesRemaining: number;
  points: number;
  totalScore: number;
  kills: number;
  headshots: number;
  shotsFired: number;
  shotsHit: number;
  health: number;
  maxHealth: number;
  stamina: number;
  grenades: number;
  medkits: number;
  revivesLeft: number;
  powerOn: boolean;
  activeWeapon: WeaponInstance | null;
  secondaryWeapon: WeaponInstance | null;
  isReloading: boolean;
  reloadProgress: number;
  isAds: boolean;
  isSprinting: boolean;
  spreadFactor: number;
  hitmarkerKind: 'none' | 'normal' | 'headshot' | 'kill';
  hitmarkerAlpha: number;
  damageAlpha: number;
  damageHitAngle?: number;
  lowHpVignette?: number;
  healPulse: number;
  nukeFlash: number;
  perks: PerkId[];
  activePowerUps: Record<PowerUpType, number>;
  interactPrompt: InteractPrompt | null;
  popups: HudPopup[];
  bannerText: string | null;
  bannerSubtext: string | null;
  bannerAlpha: number;
  fps: number;
  zoneName: string;
  pointerLocked: boolean;
  isNewHighScore: boolean;
  coopCount?: number;
  isDowned?: boolean;
  bleedoutTimer?: number;
}

export interface AABB {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

export interface DoorSpec {
  id: string;
  label: string;
  cost: number;
  x: number;
  z: number;
  width: number;
  depth: number;
  height: number;
  axis: 'x' | 'z';
  kind: 'blast' | 'debris';
}

export interface WindowSpec {
  id: string;
  x: number;
  z: number;
  dirX: number; // unit vector pointing INTO playable interior
  dirZ: number;
  spawnX: number;
  spawnZ: number;
  entryX: number;
  entryZ: number;
  width: number;
}

export interface WallBuySpec {
  id: string;
  weaponId: WeaponId;
  x: number;
  y: number;
  z: number;
  rotY: number;
}

export interface PerkStationSpec {
  id: string;
  perkId: PerkId;
  x: number;
  z: number;
  rotY: number;
}

export interface TrapSpec {
  id: string;
  label: string;
  cost: number;
  switchX: number;
  switchZ: number;
  rotY: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface ZoneDef {
  id: string;
  name: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}
