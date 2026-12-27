import type {
  DoorSpec,
  MapId,
  PerkStationSpec,
  TrapSpec,
  WallBuySpec,
  WindowSpec,
  ZoneDef,
} from '../game/types';

export interface WallSegment {
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  mat: 'concrete' | 'dark' | 'brick' | 'steel' | 'sandbag' | 'wood';
  collides?: boolean;
  castShadow?: boolean;
}

export interface FloorPatch {
  x: number;
  z: number;
  w: number;
  d: number;
  y?: number;
  mat: 'concrete' | 'trench';
  hasCeiling?: boolean;
  ceilingY?: number;
}

export interface LightFixture {
  x: number;
  y: number;
  z: number;
  color: number;
  powerColor?: number;
  intensity: number;
  distance: number;
  flicker?: boolean;
  requiresPower?: boolean;
}

export interface SignSpec {
  text: string;
  subtext?: string;
  x: number;
  y: number;
  z: number;
  rotY: number;
  w?: number;
  h?: number;
  accent?: string;
}

export interface MapBlueprint {
  id: MapId;
  name: string;
  subtitle: string;
  fogColor: number;
  fogDensity: number;
  ambientColor: number;
  ambientIntensity: number;
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  spawn: { x: number; z: number; yaw: number };
  floors: FloorPatch[];
  walls: WallSegment[];
  doors: DoorSpec[];
  windows: WindowSpec[];
  wallBuys: WallBuySpec[];
  medkitWallBuy: { x: number; y: number; z: number; rotY: number };
  perks: PerkStationSpec[];
  mysteryBox: { x: number; z: number; rotY: number };
  packAPunch: { x: number; z: number; rotY: number };
  powerSwitch: { x: number; z: number; rotY: number };
  trap: TrapSpec;
  lights: LightFixture[];
  signs: SignSpec[];
  zones: ZoneDef[];
  menuCamera: {
    centerX: number;
    centerZ: number;
    radiusX: number;
    radiusZ: number;
    height: number;
    lookY: number;
  };
}

/**
 * MAP 1 — OUTPOST KALTEN
 * A tight, atmospheric WW2 concrete bunker inspired by classic survival holdouts.
 * Three interconnected zones forming a high-skill circular training loop:
 *   1) Hold Room (center-south): 4 barricaded windows, Quick Revive, Stahl K98 & Viper MP-40
 *   2) Armory / Generator Wing (east): Steel Blast Door (750), Mystery Box, Power Switch, Trencher, Speed Cola, Double Tap
 *   3) Courtyard Trench (north): Debris Barricade (1000), moonlit ruin, Pack-a-Punch Forge, Juggernog, Stamin-Up, Electric Arc Trap!
 */
export const OUTPOST_KALTEN: MapBlueprint = {
  id: 'kalten',
  name: 'OUTPOST KALTEN',
  subtitle: 'Concrete Flak Bunker · 3 Sectors · Night Fog',
  fogColor: 0x101722,
  fogDensity: 0.025,
  ambientColor: 0x45536b,
  ambientIntensity: 1.35,
  hemiSky: 0x708ab0,
  hemiGround: 0x352c22,
  hemiIntensity: 1.25,
  bounds: { minX: -20, maxX: 28, minZ: -28, maxZ: 18 },
  spawn: { x: 0, z: 3.5, yaw: 0 },
  floors: [
    // Hold Room
    { x: 0, z: 0, w: 16, d: 16, mat: 'concrete', hasCeiling: true, ceilingY: 4.6 },
    // Armory / Generator Wing
    { x: 15, z: -2, w: 14, d: 20, mat: 'concrete', hasCeiling: true, ceilingY: 4.8 },
    // Moonlit Courtyard Trench
    { x: 4, z: -18, w: 32, d: 16, mat: 'trench', hasCeiling: false },
    // Exterior zombie spawn grounds around Hold Room windows
    { x: -12, z: 0, w: 8, d: 16, mat: 'trench', hasCeiling: false },
    { x: 0, z: 12, w: 16, d: 8, mat: 'trench', hasCeiling: false },
    { x: 25, z: -2, w: 8, d: 20, mat: 'trench', hasCeiling: false },
  ],
  walls: [
    // === HOLD ROOM BOUNDARIES (x: -8..8, z: -8..8) ===
    // South wall (split for window at x=0)
    { x: -5, y: 2.3, z: 8, w: 6, h: 4.6, d: 0.6, mat: 'concrete', castShadow: true },
    { x: 5, y: 2.3, z: 8, w: 6, h: 4.6, d: 0.6, mat: 'concrete', castShadow: true },
    { x: 0, y: 3.7, z: 8, w: 4, h: 1.8, d: 0.6, mat: 'concrete' }, // lintel
    { x: 0, y: 0.5, z: 8, w: 4, h: 1.0, d: 0.7, mat: 'sandbag' }, // sill

    // West wall (split for two windows at z=-3 and z=4)
    { x: -8, y: 2.3, z: -6.5, w: 0.6, h: 4.6, d: 3.2, mat: 'concrete', castShadow: true },
    { x: -8, y: 2.3, z: 0.5, w: 0.6, h: 4.6, d: 3.4, mat: 'concrete', castShadow: true },
    { x: -8, y: 2.3, z: 6.7, w: 0.6, h: 4.6, d: 2.8, mat: 'concrete', castShadow: true },
    { x: -8, y: 3.7, z: -3, w: 0.6, h: 1.8, d: 4, mat: 'concrete' },
    { x: -8, y: 0.5, z: -3, w: 0.7, h: 1.0, d: 4, mat: 'sandbag' },
    { x: -8, y: 3.7, z: 4, w: 0.6, h: 1.8, d: 3.4, mat: 'concrete' },
    { x: -8, y: 0.5, z: 4, w: 0.7, h: 1.0, d: 3.4, mat: 'sandbag' },

    // North wall of Hold Room (door opening x: -2..2 to Courtyard Trench)
    { x: -5.2, y: 2.3, z: -8, w: 6.4, h: 4.6, d: 0.6, mat: 'concrete', castShadow: true },
    { x: 5.2, y: 2.3, z: -8, w: 6.4, h: 4.6, d: 0.6, mat: 'concrete', castShadow: true },
    { x: 0, y: 3.9, z: -8, w: 4, h: 1.4, d: 0.6, mat: 'concrete' },

    // East wall of Hold Room / West wall of Armory (door opening z: -1..3)
    { x: 8, y: 2.3, z: -4.8, w: 0.6, h: 4.6, d: 7.0, mat: 'concrete', castShadow: true },
    { x: 8, y: 2.3, z: 5.8, w: 0.6, h: 4.6, d: 5.0, mat: 'concrete', castShadow: true },
    { x: 8, y: 3.9, z: 1, w: 0.6, h: 1.4, d: 4.2, mat: 'concrete' },

    // Hold Room interior cover pillar
    { x: -2.2, y: 2.3, z: -1.8, w: 1.4, h: 4.6, d: 1.4, mat: 'dark', castShadow: true },

    // === ARMORY / GENERATOR WING (x: 8..22, z: -12..8) ===
    // East wall (windows at z=-6 and z=4)
    { x: 22, y: 2.4, z: -10.5, w: 0.6, h: 4.8, d: 3.6, mat: 'brick', castShadow: true },
    { x: 22, y: 2.4, z: -1, w: 0.6, h: 4.8, d: 6.0, mat: 'brick', castShadow: true },
    { x: 22, y: 2.4, z: 7.1, w: 0.6, h: 4.8, d: 2.4, mat: 'brick', castShadow: true },
    { x: 22, y: 3.8, z: -6, w: 0.6, h: 2.0, d: 4.0, mat: 'brick' },
    { x: 22, y: 0.5, z: -6, w: 0.7, h: 1.0, d: 4.0, mat: 'sandbag' },
    { x: 22, y: 3.8, z: 4, w: 0.6, h: 2.0, d: 4.0, mat: 'brick' },
    { x: 22, y: 0.5, z: 4, w: 0.7, h: 1.0, d: 4.0, mat: 'sandbag' },

    // South wall of Armory
    { x: 15, y: 2.4, z: 8, w: 14.6, h: 4.8, d: 0.6, mat: 'concrete', castShadow: true },
    // North wall of Armory (open passage x: 13..17 to Courtyard Trench!)
    { x: 10.2, y: 2.4, z: -10, w: 4.8, h: 4.8, d: 0.6, mat: 'concrete', castShadow: true },
    { x: 19.6, y: 2.4, z: -10, w: 5.2, h: 4.8, d: 0.6, mat: 'concrete', castShadow: true },
    { x: 15, y: 4.0, z: -10, w: 4.4, h: 1.6, d: 0.6, mat: 'concrete' },
    // Armory generator pillar
    { x: 15.2, y: 2.4, z: -2.0, w: 1.8, h: 4.8, d: 2.6, mat: 'steel', castShadow: true },

    // === COURTYARD TRENCH (x: -12..20, z: -26..-10) ===
    // North perimeter wall (window breaches at x=-5 and x=8)
    { x: -9.8, y: 1.9, z: -26, w: 5.0, h: 3.8, d: 0.8, mat: 'brick', castShadow: true },
    { x: 1.5, y: 1.9, z: -26, w: 9.0, h: 3.8, d: 0.8, mat: 'brick', castShadow: true },
    { x: 15.2, y: 1.9, z: -26, w: 10.4, h: 3.8, d: 0.8, mat: 'brick', castShadow: true },
    { x: -5, y: 0.5, z: -26, w: 4.2, h: 1.0, d: 0.9, mat: 'sandbag' },
    { x: 8, y: 0.5, z: -26, w: 4.2, h: 1.0, d: 0.9, mat: 'sandbag' },

    // Courtyard west & east walls
    { x: -12, y: 1.9, z: -18, w: 0.8, h: 3.8, d: 16.8, mat: 'brick', castShadow: true },
    { x: 20, y: 1.9, z: -18, w: 0.8, h: 3.8, d: 16.8, mat: 'brick', castShadow: true },
    // Connect Hold Room north-west corner to Courtyard west
    { x: -10, y: 1.9, z: -10, w: 4.6, h: 3.8, d: 0.6, mat: 'concrete' },
    // Central courtyard ruined sandbag bunker island for high-round kiting!
    { x: 2.5, y: 0.85, z: -18.5, w: 4.6, h: 1.7, d: 1.2, mat: 'sandbag', castShadow: true },
    { x: 2.5, y: 0.85, z: -16.1, w: 1.2, h: 1.7, d: 3.8, mat: 'dark', castShadow: true },
    // Watchtower base corner prop
    { x: -8.8, y: 3.2, z: -22.5, w: 2.4, h: 6.4, d: 2.4, mat: 'dark', castShadow: true },
    // Side walls framing Hold Room east/west outside spawn alleys (invisible fence / low wall)
    { x: -15.5, y: 1.4, z: 0, w: 0.6, h: 2.8, d: 16, mat: 'brick', collides: false },
    { x: 28, y: 1.4, z: -2, w: 0.6, h: 2.8, d: 20, mat: 'brick', collides: false },
  ],
  doors: [
    {
      id: 'door_armory',
      label: 'ARMORY BLAST DOOR',
      cost: 750,
      x: 8,
      z: 1,
      width: 0.55,
      depth: 4.8,
      height: 3.3,
      axis: 'z',
      kind: 'blast',
    },
    {
      id: 'door_courtyard',
      label: 'TRENCH DEBRIS',
      cost: 1000,
      x: 0,
      z: -8,
      width: 4.4,
      depth: 0.8,
      height: 3.2,
      axis: 'x',
      kind: 'debris',
    },
    {
      id: 'door_flank',
      label: 'GENERATOR GATE',
      cost: 1250,
      x: 15,
      z: -10,
      width: 4.8,
      depth: 0.55,
      height: 3.3,
      axis: 'x',
      kind: 'blast',
    },
  ],
  windows: [
    { id: 'win_south', x: 0, z: 8, dirX: 0, dirZ: -1, spawnX: 0, spawnZ: 13.5, entryX: 0, entryZ: 5.8, width: 3.2 },
    { id: 'win_west1', x: -8, z: -3, dirX: 1, dirZ: 0, spawnX: -13.5, spawnZ: -3, entryX: -5.8, entryZ: -3, width: 3.2 },
    { id: 'win_west2', x: -8, z: 4, dirX: 1, dirZ: 0, spawnX: -13.5, spawnZ: 4, entryX: -5.8, entryZ: 4, width: 3.0 },
    { id: 'win_armory1', x: 22, z: -6, dirX: -1, dirZ: 0, spawnX: 26.2, spawnZ: -6, entryX: 19.6, entryZ: -6, width: 3.2 },
    { id: 'win_armory2', x: 22, z: 4, dirX: -1, dirZ: 0, spawnX: 26.2, spawnZ: 4, entryX: 19.6, entryZ: 4, width: 3.2 },
    { id: 'win_trench1', x: -5, z: -26, dirX: 0, dirZ: 1, spawnX: -5, spawnZ: -27.2, entryX: -5, entryZ: -23.5, width: 3.4 },
    { id: 'win_trench2', x: 8, z: -26, dirX: 0, dirZ: 1, spawnX: 8, spawnZ: -27.2, entryX: 8, entryZ: -23.5, width: 3.4 },
  ],
  wallBuys: [
    // Command Bunker (start room)
    { id: 'wb_ironhand', weaponId: 'ironhand', x: -4.4, y: 1.85, z: 7.62, rotY: Math.PI },
    { id: 'wb_stahl', weaponId: 'stahl', x: 4.5, y: 1.85, z: -7.62, rotY: 0 },
    { id: 'wb_viper', weaponId: 'viper', x: 7.62, y: 1.85, z: -4.6, rotY: -Math.PI / 2 },
    // Generator Armory
    { id: 'wb_trencher', weaponId: 'trencher', x: 15.2, y: 1.85, z: 7.62, rotY: Math.PI },
    { id: 'wb_buzzsaw', weaponId: 'buzzsaw', x: 21.62, y: 1.85, z: -1.0, rotY: -Math.PI / 2 },
    { id: 'wb_wraith', weaponId: 'wraith', x: 8.38, y: 1.85, z: 5.0, rotY: Math.PI / 2 },
    // Courtyard Trench (high-tier + Wonder Weapons!)
    { id: 'wb_valkyrie', weaponId: 'valkyrie', x: 12.2, y: 1.85, z: -10.42, rotY: Math.PI },
    { id: 'wb_solaris', weaponId: 'solaris', x: -11.52, y: 1.85, z: -19.5, rotY: Math.PI / 2 },
    { id: 'wb_volt', weaponId: 'volt', x: 19.52, y: 1.85, z: -18.0, rotY: -Math.PI / 2 },
  ],
  medkitWallBuy: { x: 4.5, y: 1.85, z: 7.62, rotY: Math.PI },
  perks: [
    { id: 'pk_revive', perkId: 'quickrevive', x: -6.7, z: -6.7, rotY: Math.PI / 4 },
    { id: 'pk_speed', perkId: 'speedcola', x: 19.6, z: -8.6, rotY: -Math.PI / 4 },
    { id: 'pk_dtap', perkId: 'doubletap', x: 10.0, z: 6.4, rotY: Math.PI * 0.78 },
    { id: 'pk_jug', perkId: 'juggernog', x: -10.2, z: -13.2, rotY: Math.PI / 2 },
    { id: 'pk_stamin', perkId: 'staminup', x: 18.2, z: -24.2, rotY: 0 },
  ],
  mysteryBox: { x: 18.4, z: -0.6, rotY: -Math.PI / 2 },
  packAPunch: { x: 2.5, z: -24.2, rotY: 0 },
  powerSwitch: { x: 15.2, z: -0.6, rotY: 0 },
  trap: {
    id: 'trap_trench',
    label: 'ARC COIL TRAP',
    cost: 1000,
    switchX: 3.2,
    switchZ: -8.52,
    rotY: Math.PI,
    minX: -2.0,
    maxX: 2.0,
    minZ: -8.3,
    maxZ: -7.7,
  },
  lights: [
    // Hold Room — warm amber bunker bulbs (tuned for Three.js physical decay)
    { x: 0, y: 4.15, z: 0, color: 0xffb366, powerColor: 0xffe6c4, intensity: 46, distance: 22, flicker: true },
    { x: -4.4, y: 3.9, z: -4.4, color: 0xff9248, powerColor: 0xffe8cc, intensity: 28, distance: 16 },
    { x: 4.8, y: 3.85, z: 3.8, color: 0xff9d52, powerColor: 0xfff0d8, intensity: 26, distance: 15 },
    // Armory — emergency crimson until power flips!
    { x: 14.8, y: 4.3, z: 1.5, color: 0xff453a, powerColor: 0xd9f2ff, intensity: 42, distance: 22, requiresPower: true },
    { x: 18.4, y: 4.0, z: -5.0, color: 0xff9f43, powerColor: 0xe6f7ff, intensity: 34, distance: 18, flicker: true, requiresPower: true },
    // Courtyard Trench — cold moonlight blue + warm forge glow
    { x: 2.5, y: 7.5, z: -18, color: 0x7cb4ff, intensity: 68, distance: 38 },
    { x: 2.5, y: 2.8, z: -23.5, color: 0xf59e0b, powerColor: 0x38bdf8, intensity: 32, distance: 15, requiresPower: true },
  ],
  signs: [
    { text: 'SECTOR 07', subtext: 'OUTPOST KALTEN', x: 0, y: 3.55, z: 7.64, rotY: Math.PI, w: 3.4, h: 1.0, accent: '#dc2626' },
    { text: 'ARMORY', subtext: '750 PTS', x: 7.62, y: 3.65, z: 1.0, rotY: -Math.PI / 2, w: 2.8, h: 0.85, accent: '#d97706' },
    { text: 'TRENCH', subtext: '1000 PTS', x: 0, y: 3.65, z: -7.62, rotY: 0, w: 2.8, h: 0.85, accent: '#d97706' },
    { text: 'STROM', subtext: 'MAIN BREAKER', x: 15.2, y: 3.6, z: -0.62, rotY: 0, w: 2.2, h: 0.7, accent: '#38bdf8' },
  ],
  zones: [
    { id: 'hold', name: 'COMMAND BUNKER', minX: -8.5, maxX: 8.2, minZ: -8.2, maxZ: 8.5 },
    { id: 'armory', name: 'GENERATOR ARMORY', minX: 8.2, maxX: 22.5, minZ: -10.2, maxZ: 8.5 },
    { id: 'trench', name: 'COURTYARD TRENCH', minX: -12.5, maxX: 20.5, minZ: -26.5, maxZ: -8.2 },
  ],
  // Stay cleanly INSIDE the lit Command Bunker overlooking the open room (clear of the (-2.2, -1.8) pillar!)
  menuCamera: { centerX: 1.8, centerZ: 1.2, radiusX: 3.4, radiusZ: 3.2, height: 2.2, lookY: 1.55 },
};

/**
 * MAP 2 — ASHEN DEPOT
 * Wide industrial freight warehouse & open rail yard built for aggressive kiting
 * and high-round horde trains.
 */
export const ASHEN_DEPOT: MapBlueprint = {
  id: 'depot',
  name: 'ASHEN DEPOT',
  subtitle: 'Industrial Rail Vault · High-Round Arena',
  fogColor: 0x1b130f,
  fogDensity: 0.022,
  ambientColor: 0x5c4234,
  ambientIntensity: 1.35,
  hemiSky: 0x9b6e59,
  hemiGround: 0x332920,
  hemiIntensity: 1.2,
  bounds: { minX: -24, maxX: 26, minZ: -26, maxZ: 20 },
  spawn: { x: 0, z: 5.5, yaw: 0 },
  floors: [
    { x: 0, z: 2, w: 22, d: 18, mat: 'concrete', hasCeiling: true, ceilingY: 5.4 },
    { x: 0, z: -15, w: 34, d: 16, mat: 'trench', hasCeiling: false },
    { x: -16, z: 2, w: 10, d: 18, mat: 'trench', hasCeiling: false },
    { x: 16, z: 2, w: 10, d: 18, mat: 'trench', hasCeiling: false },
    { x: 0, z: 15, w: 22, d: 8, mat: 'trench', hasCeiling: false },
  ],
  walls: [
    // South wall (wide window x: 0)
    { x: -6.6, y: 2.7, z: 11, w: 9.2, h: 5.4, d: 0.7, mat: 'brick', castShadow: true },
    { x: 6.6, y: 2.7, z: 11, w: 9.2, h: 5.4, d: 0.7, mat: 'brick', castShadow: true },
    { x: 0, y: 4.4, z: 11, w: 4.4, h: 2.0, d: 0.7, mat: 'brick' },
    { x: 0, y: 0.5, z: 11, w: 4.4, h: 1.0, d: 0.8, mat: 'sandbag' },

    // West depot wall (window z=2)
    { x: -11, y: 2.7, z: -3.2, w: 0.7, h: 5.4, d: 7.6, mat: 'brick', castShadow: true },
    { x: -11, y: 2.7, z: 7.2, w: 0.7, h: 5.4, d: 7.6, mat: 'brick', castShadow: true },
    { x: -11, y: 4.4, z: 2, w: 0.7, h: 2.0, d: 4.0, mat: 'brick' },
    { x: -11, y: 0.5, z: 2, w: 0.8, h: 1.0, d: 4.0, mat: 'sandbag' },

    // East depot wall (window z=2)
    { x: 11, y: 2.7, z: -3.2, w: 0.7, h: 5.4, d: 7.6, mat: 'brick', castShadow: true },
    { x: 11, y: 2.7, z: 7.2, w: 0.7, h: 5.4, d: 7.6, mat: 'brick', castShadow: true },
    { x: 11, y: 4.4, z: 2, w: 0.7, h: 2.0, d: 4.0, mat: 'brick' },
    { x: 11, y: 0.5, z: 2, w: 0.8, h: 1.0, d: 4.0, mat: 'sandbag' },

    // North depot divider (two doors at x=-5 and x=5)
    { x: -9.2, y: 2.7, z: -7, w: 4.2, h: 5.4, d: 0.7, mat: 'concrete', castShadow: true },
    { x: 0, y: 2.7, z: -7, w: 5.8, h: 5.4, d: 0.7, mat: 'concrete', castShadow: true },
    { x: 9.2, y: 2.7, z: -7, w: 4.2, h: 5.4, d: 0.7, mat: 'concrete', castShadow: true },
    { x: -5, y: 4.3, z: -7, w: 4.2, h: 2.2, d: 0.7, mat: 'concrete' },
    { x: 5, y: 4.3, z: -7, w: 4.2, h: 2.2, d: 0.7, mat: 'concrete' },

    // Central depot steel columns (super clean figure-8 kiting!)
    { x: -4.8, y: 2.7, z: 2.2, w: 1.5, h: 5.4, d: 1.5, mat: 'steel', castShadow: true },
    { x: 4.8, y: 2.7, z: 2.2, w: 1.5, h: 5.4, d: 1.5, mat: 'steel', castShadow: true },

    // Switchyard outer perimeter (x:-17..17, z:-23..-7)
    { x: -17, y: 2.0, z: -15, w: 0.8, h: 4.0, d: 16.8, mat: 'brick', castShadow: true },
    { x: 17, y: 2.0, z: -15, w: 0.8, h: 4.0, d: 16.8, mat: 'brick', castShadow: true },
    { x: -14, y: 2.0, z: -7, w: 6.4, h: 4.0, d: 0.7, mat: 'brick' },
    { x: 14, y: 2.0, z: -7, w: 6.4, h: 4.0, d: 0.7, mat: 'brick' },

    // North railyard wall (breaches at x=-9 and x=9)
    { x: -14.2, y: 2.0, z: -23, w: 6.4, h: 4.0, d: 0.8, mat: 'brick', castShadow: true },
    { x: 0, y: 2.0, z: -23, w: 13.8, h: 4.0, d: 0.8, mat: 'brick', castShadow: true },
    { x: 14.2, y: 2.0, z: -23, w: 6.4, h: 4.0, d: 0.8, mat: 'brick', castShadow: true },
    { x: -9, y: 0.5, z: -23, w: 4.4, h: 1.0, d: 0.9, mat: 'sandbag' },
    { x: 9, y: 0.5, z: -23, w: 4.4, h: 1.0, d: 0.9, mat: 'sandbag' },

    // Armored freight boxcar obstacle in center of railyard
    { x: 0, y: 1.5, z: -15.2, w: 7.4, h: 3.0, d: 2.6, mat: 'steel', castShadow: true },
  ],
  doors: [
    {
      id: 'depot_west_gate',
      label: 'WEST RAIL GATE',
      cost: 750,
      x: -5,
      z: -7,
      width: 4.8,
      depth: 0.6,
      height: 3.3,
      axis: 'x',
      kind: 'blast',
    },
    {
      id: 'depot_east_gate',
      label: 'EAST FREIGHT DEBRIS',
      cost: 1000,
      x: 5,
      z: -7,
      width: 4.8,
      depth: 0.85,
      height: 3.2,
      axis: 'x',
      kind: 'debris',
    },
  ],
  windows: [
    { id: 'dw_south', x: 0, z: 11, dirX: 0, dirZ: -1, spawnX: 0, spawnZ: 16.5, entryX: 0, entryZ: 8.6, width: 3.6 },
    { id: 'dw_west', x: -11, z: 2, dirX: 1, dirZ: 0, spawnX: -16.8, spawnZ: 2, entryX: -8.6, entryZ: 2, width: 3.6 },
    { id: 'dw_east', x: 11, z: 2, dirX: -1, dirZ: 0, spawnX: 16.8, spawnZ: 2, entryX: 8.6, entryZ: 2, width: 3.6 },
    { id: 'dw_north_w', x: -9, z: -23, dirX: 0, dirZ: 1, spawnX: -9, spawnZ: -25, entryX: -9, entryZ: -20.2, width: 3.8 },
    { id: 'dw_north_e', x: 9, z: -23, dirX: 0, dirZ: 1, spawnX: 9, spawnZ: -25, entryX: 9, entryZ: -20.2, width: 3.8 },
  ],
  wallBuys: [
    // Loading Bay 04 (start room)
    { id: 'dwb_ironhand', weaponId: 'ironhand', x: -5.5, y: 1.85, z: 10.58, rotY: Math.PI },
    { id: 'dwb_stahl', weaponId: 'stahl', x: -10.55, y: 1.85, z: 7.4, rotY: Math.PI / 2 },
    { id: 'dwb_viper', weaponId: 'viper', x: 10.55, y: 1.85, z: 7.4, rotY: -Math.PI / 2 },
    { id: 'dwb_trencher', weaponId: 'trencher', x: 0, y: 1.85, z: -6.58, rotY: 0 },
    { id: 'dwb_buzzsaw', weaponId: 'buzzsaw', x: 5.5, y: 1.85, z: 10.58, rotY: Math.PI },
    // Ashen Switchyard (high-tier + Wonder Weapons!)
    { id: 'dwb_valkyrie', weaponId: 'valkyrie', x: 16.5, y: 1.85, z: -14.5, rotY: -Math.PI / 2 },
    { id: 'dwb_wraith', weaponId: 'wraith', x: -16.5, y: 1.85, z: -15.0, rotY: Math.PI / 2 },
    { id: 'dwb_solaris', weaponId: 'solaris', x: 0, y: 1.75, z: -13.84, rotY: 0 },
    { id: 'dwb_volt', weaponId: 'volt', x: -5.4, y: 1.85, z: -22.52, rotY: 0 },
  ],
  medkitWallBuy: { x: -10.55, y: 1.85, z: -4.2, rotY: Math.PI / 2 },
  perks: [
    { id: 'dpk_revive', perkId: 'quickrevive', x: -9.4, z: 9.4, rotY: Math.PI * 0.25 },
    { id: 'dpk_dtap', perkId: 'doubletap', x: 9.4, z: 9.4, rotY: -Math.PI * 0.25 },
    { id: 'dpk_jug', perkId: 'juggernog', x: -15.4, z: -10.5, rotY: Math.PI / 2 },
    { id: 'dpk_speed', perkId: 'speedcola', x: 15.4, z: -10.5, rotY: -Math.PI / 2 },
    { id: 'dpk_stamin', perkId: 'staminup', x: -3.2, z: -21.2, rotY: 0 },
  ],
  mysteryBox: { x: 10.8, z: -19.5, rotY: 0 },
  packAPunch: { x: 0, z: -21.4, rotY: 0 },
  powerSwitch: { x: 0, z: -7.52, rotY: Math.PI },
  trap: {
    id: 'trap_rail',
    label: 'BOILER ARC GATE',
    cost: 1000,
    switchX: 8.2,
    switchZ: -7.58,
    rotY: Math.PI,
    minX: 2.9,
    maxX: 7.1,
    minZ: -7.35,
    maxZ: -6.65,
  },
  lights: [
    { x: 0, y: 4.8, z: 3.5, color: 0xffa64d, powerColor: 0xffe8c8, intensity: 54, distance: 26, flicker: true },
    { x: -6.5, y: 4.7, z: -3.2, color: 0xff4f42, powerColor: 0xfff0d4, intensity: 34, distance: 20, requiresPower: true },
    { x: 6.5, y: 4.7, z: -3.2, color: 0xff4f42, powerColor: 0xfff0d4, intensity: 34, distance: 20, requiresPower: true },
    { x: 0, y: 8.2, z: -15, color: 0xff9461, powerColor: 0xc2e2ff, intensity: 72, distance: 38 },
  ],
  signs: [
    { text: 'ASHEN DEPOT', subtext: 'LOADING BAY 04', x: 0, y: 4.1, z: 10.55, rotY: Math.PI, w: 3.8, h: 1.0, accent: '#ea580c' },
    { text: 'RAIL YARD', subtext: '750 PTS', x: -5, y: 3.9, z: -6.55, rotY: 0, w: 2.8, h: 0.85, accent: '#f59e0b' },
    { text: 'FREIGHT', subtext: '1000 PTS', x: 5, y: 3.9, z: -6.55, rotY: 0, w: 2.8, h: 0.85, accent: '#f59e0b' },
  ],
  zones: [
    { id: 'bay', name: 'LOADING BAY 04', minX: -11.5, maxX: 11.5, minZ: -7.2, maxZ: 11.5 },
    { id: 'yard', name: 'ASHEN SWITCHYARD', minX: -17.5, maxX: 17.5, minZ: -23.5, maxZ: -7.2 },
  ],
  menuCamera: { centerX: 0, centerZ: -0.6, radiusX: 3.4, radiusZ: 3.0, height: 2.35, lookY: 1.55 },
};

export const MAPS: Record<MapId, MapBlueprint> = {
  kalten: OUTPOST_KALTEN,
  depot: ASHEN_DEPOT,
};
