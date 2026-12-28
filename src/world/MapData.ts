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
  grenadeWallBuy: { x: number; y: number; z: number; rotY: number };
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
 * ASHEN DEPOT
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
      cost: 375,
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
      cost: 500,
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
    { id: 'dwb_trencher', weaponId: 'trencher', x: 0.65, y: 1.85, z: -6.58, rotY: 0 },
    { id: 'dwb_buzzsaw', weaponId: 'buzzsaw', x: 5.5, y: 1.85, z: 10.58, rotY: Math.PI },
    // Ashen Switchyard (high-tier + Wonder Weapons!)
    { id: 'dwb_valkyrie', weaponId: 'valkyrie', x: 16.5, y: 1.85, z: -14.5, rotY: -Math.PI / 2 },
    { id: 'dwb_wraith', weaponId: 'wraith', x: -16.5, y: 1.85, z: -15.0, rotY: Math.PI / 2 },
    { id: 'dwb_solaris', weaponId: 'solaris', x: 0, y: 1.75, z: -13.84, rotY: 0 },
    { id: 'dwb_volt', weaponId: 'volt', x: -5.4, y: 1.85, z: -22.52, rotY: 0 },
  ],
  medkitWallBuy: { x: -10.55, y: 1.85, z: -4.2, rotY: Math.PI / 2 },
  grenadeWallBuy: { x: -10.55, y: 1.85, z: -2.4, rotY: Math.PI / 2 },
  perks: [
    { id: 'dpk_revive', perkId: 'quickrevive', x: -9.4, z: 9.4, rotY: Math.PI * 0.25 },
    { id: 'dpk_dtap', perkId: 'doubletap', x: 9.4, z: 9.4, rotY: -Math.PI * 0.25 },
    { id: 'dpk_jug', perkId: 'juggernog', x: -15.4, z: -10.5, rotY: Math.PI / 2 },
    { id: 'dpk_speed', perkId: 'speedcola', x: 15.4, z: -10.5, rotY: -Math.PI / 2 },
    { id: 'dpk_stamin', perkId: 'staminup', x: -3.2, z: -21.2, rotY: 0 },
  ],
  mysteryBox: { x: 10.8, z: -19.5, rotY: 0 },
  packAPunch: { x: 0, z: -21.4, rotY: 0 },
  powerSwitch: { x: -1.45, z: -7.52, rotY: Math.PI },
  trap: {
    id: 'trap_rail',
    label: 'BOILER ARC GATE',
    cost: 500,
    switchX: 8.2,
    switchZ: -7.58,
    rotY: Math.PI,
    minX: 2.9,
    maxX: 7.1,
    minZ: -7.35,
    maxZ: -6.65,
  },
  lights: [
    { x: 0, y: 4.55, z: 3.5, color: 0xffa04a, powerColor: 0xffe4be, intensity: 46, distance: 26, flicker: true },
    { x: -6.5, y: 4.55, z: -3.2, color: 0xef4444, powerColor: 0xfff0d4, intensity: 30, distance: 18, flicker: true, requiresPower: true },
    { x: 6.5, y: 4.55, z: -3.2, color: 0xef4444, powerColor: 0xfff0d4, intensity: 30, distance: 18, requiresPower: true },
    { x: 0, y: 4.75, z: 8.6, color: 0x8bb6e8, powerColor: 0xc2e2ff, intensity: 18, distance: 18 },
    { x: 0, y: 8.2, z: -15, color: 0x7ba8da, powerColor: 0xc2e2ff, intensity: 68, distance: 40 },
  ],
  signs: [
    { text: 'ASHEN DEPOT', subtext: 'LOADING BAY 04', x: 0, y: 4.1, z: 10.55, rotY: Math.PI, w: 3.8, h: 1.0, accent: '#ea580c' },
    { text: 'RAIL YARD', subtext: '375 PTS', x: -5, y: 3.9, z: -6.55, rotY: 0, w: 2.8, h: 0.85, accent: '#f59e0b' },
    { text: 'FREIGHT', subtext: '500 PTS', x: 5, y: 3.9, z: -6.55, rotY: 0, w: 2.8, h: 0.85, accent: '#f59e0b' },
  ],
  zones: [
    { id: 'bay', name: 'LOADING BAY 04', minX: -11.5, maxX: 11.5, minZ: -7.2, maxZ: 11.5 },
    { id: 'yard', name: 'ASHEN SWITCHYARD', minX: -17.5, maxX: 17.5, minZ: -23.5, maxZ: -7.2 },
  ],
  menuCamera: { centerX: 0, centerZ: -0.6, radiusX: 3.4, radiusZ: 3.0, height: 2.35, lookY: 1.55 },
};

export const MAPS: Record<MapId, MapBlueprint> = {
  depot: ASHEN_DEPOT,
};
