import type {
  DoorSpec,
  MapId,
  PerkStationSpec,
  TrapSpec,
  WallBuySpec,
  WindowSpec,
  ZoneDef,
} from '../game/types';

import { EXPANSION_LIGHTS, EXPANSION_SIGNS, EXPANSION_ZONES, resolveExpansionSurface } from './WorldExpansion';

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
 * ASHEN DEPOT — QUARANTINE TRANSFER FACILITY 04
 * Late-1980s Eastern European railway quarantine complex with 6 interconnected zones:
 * 01. Loading Bay 04 (evacuation processing terminal & inspection checkpoint)
 * 02. Administrative / Dispatch Block (institutional cream, radio desk, wired glass)
 * 03. Quarantine Ward (surgical-green isolation area, hospital bed, wheelchair, medkits)
 * 04. Generator & Power Hall (diesel generator, disconnect cabinet, armored conduits)
 * 05. Ashen Switchyard (ballast tracks, signal gantry, flanking Maintenance Tunnel)
 * 06. Containment Boxcar (walk-through hollow freight carriage with twin open cargo doors!)
 * 08. Central Containment Chamber (Pack-a-Punch vault framed on the north rail axis)
 */
export const ASHEN_DEPOT: MapBlueprint = {
  id: 'depot',
  name: 'ASHEN DEPOT',
  subtitle: 'Quarantine Transfer Facility 04',
  fogColor: 0x161b20,
  fogDensity: 0.022,
  ambientColor: 0x4b5560,
  ambientIntensity: 1.35,
  hemiSky: 0x76899e,
  hemiGround: 0x26292c,
  hemiIntensity: 1.2,
  bounds: { minX: -32, maxX: 36, minZ: -38, maxZ: 20 },
  spawn: { x: 0, z: 6.2, yaw: 0 },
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

    // 03. QUARANTINE WARD low partition wall (wired-glass frame rendered above y=1.1!)
    // Leaves 2.7m open doorway at x: -7.1..-4.4 straight into Ward & West Rail Gate
    { x: -9.05, y: 0.55, z: -1.1, w: 3.9, h: 1.1, d: 0.36, mat: 'concrete', castShadow: true },

    // 02. ADMIN / DISPATCH BLOCK low partition wall (wired-glass window above y=1.1!)
    // Leaves 2.7m open doorway at x: 4.4..7.1 straight into Dispatch & East Freight Gate
    { x: 9.05, y: 0.55, z: -1.1, w: 3.9, h: 1.1, d: 0.36, mat: 'concrete', castShadow: true },

    // North depot divider (two doors at x=-5 and x=5)
    { x: -9.2, y: 2.7, z: -7, w: 4.2, h: 5.4, d: 0.7, mat: 'concrete', castShadow: true },
    { x: 0, y: 2.7, z: -7, w: 5.8, h: 5.4, d: 0.7, mat: 'concrete', castShadow: true },
    { x: 9.2, y: 2.7, z: -7, w: 4.2, h: 5.4, d: 0.7, mat: 'concrete', castShadow: true },
    { x: -5, y: 4.3, z: -7, w: 4.2, h: 2.2, d: 0.7, mat: 'concrete' },
    { x: 5, y: 4.3, z: -7, w: 4.2, h: 2.2, d: 0.7, mat: 'concrete' },

    // Central depot steel columns (flanking evacuation checkpoint lane!)
    { x: -4.8, y: 2.7, z: 2.2, w: 1.5, h: 5.4, d: 1.5, mat: 'steel', castShadow: true },
    { x: 4.8, y: 2.7, z: 2.2, w: 1.5, h: 5.4, d: 1.5, mat: 'steel', castShadow: true },

    // Switchyard outer perimeter (x:-17..17, z:-23..-7)
    // West wall split cleanly around 4.0m Sewer Portal W (z: -21..-17, clear height 3.1m)
    { x: -17, y: 2.0, z: -11.8, w: 0.8, h: 4.0, d: 10.4, mat: 'brick', castShadow: true },
    { x: -17, y: 2.0, z: -22.2, w: 0.8, h: 4.0, d: 2.4, mat: 'brick', castShadow: true },
    { x: -17, y: 3.55, z: -19.0, w: 0.85, h: 0.9, d: 4.2, mat: 'brick', castShadow: true },
    // East wall split cleanly around 4.0m Bio-Containment Portal E (z: -21..-17, clear height 3.1m)
    { x: 17, y: 2.0, z: -11.8, w: 0.8, h: 4.0, d: 10.4, mat: 'brick', castShadow: true },
    { x: 17, y: 2.0, z: -22.2, w: 0.8, h: 4.0, d: 2.4, mat: 'brick', castShadow: true },
    { x: 17, y: 3.55, z: -19.0, w: 0.85, h: 0.9, d: 4.2, mat: 'brick', castShadow: true },
    { x: -14, y: 2.0, z: -7, w: 6.4, h: 4.0, d: 0.7, mat: 'brick' },
    { x: 14, y: 2.0, z: -7, w: 6.4, h: 4.0, d: 0.7, mat: 'brick' },

    // North railyard wall (breaches at x=-9 and x=9)
    { x: -14.2, y: 2.0, z: -23, w: 6.4, h: 4.0, d: 0.8, mat: 'brick', castShadow: true },
    { x: 0, y: 2.0, z: -23, w: 13.8, h: 4.0, d: 0.8, mat: 'brick', castShadow: true },
    { x: 14.2, y: 2.0, z: -23, w: 6.4, h: 4.0, d: 0.8, mat: 'brick', castShadow: true },
    { x: -9, y: 0.5, z: -23, w: 4.4, h: 1.0, d: 0.9, mat: 'sandbag' },
    { x: 9, y: 0.5, z: -23, w: 4.4, h: 1.0, d: 0.9, mat: 'sandbag' },

    // 06. WALK-THROUGH CONTAINMENT BOXCAR (hollow shell w/ wide 2.8m open sliding cargo doors!)
    { x: -3.85, y: 1.5, z: -15.2, w: 0.3, h: 3.0, d: 2.9, mat: 'steel', collides: true, castShadow: true },
    { x: 3.85, y: 1.5, z: -15.2, w: 0.3, h: 3.0, d: 2.9, mat: 'steel', collides: true, castShadow: true },
    { x: -2.6, y: 1.5, z: -13.85, w: 2.3, h: 3.0, d: 0.28, mat: 'steel', collides: true },
    { x: 2.6, y: 1.5, z: -13.85, w: 2.3, h: 3.0, d: 0.28, mat: 'steel', collides: true },
    { x: -2.6, y: 1.5, z: -16.55, w: 2.3, h: 3.0, d: 0.28, mat: 'steel', collides: true },
    { x: 2.6, y: 1.5, z: -16.55, w: 2.3, h: 3.0, d: 0.28, mat: 'steel', collides: true },

    // 07. MAINTENANCE TUNNEL concrete retaining divider (creates confined high-risk east flank!)
    { x: 12.6, y: 1.7, z: -14.8, w: 0.46, h: 3.4, d: 6.4, mat: 'concrete', castShadow: true },

    // 08. CENTRAL CONTAINMENT CHAMBER brutalist baffle wing walls framing Pack-a-Punch vault
    { x: -2.55, y: 1.75, z: -21.2, w: 0.46, h: 3.5, d: 2.2, mat: 'concrete', castShadow: true },
    { x: 2.55, y: 1.75, z: -21.2, w: 0.46, h: 3.5, d: 2.2, mat: 'concrete', castShadow: true },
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
    // Anchored cleanly to solid steel flanking the open Containment Boxcar doorway!
    { id: 'dwb_solaris', weaponId: 'solaris', x: -2.6, y: 1.75, z: -13.66, rotY: 0 },
    { id: 'dwb_volt', weaponId: 'volt', x: -6.0, y: 1.85, z: -22.52, rotY: 0 },
  ],
  // Placed INSIDE Quarantine Ward right beside hospital bed & wheelchair!
  medkitWallBuy: { x: -10.55, y: 1.85, z: -4.2, rotY: Math.PI / 2 },
  grenadeWallBuy: { x: -10.55, y: 1.85, z: -2.4, rotY: Math.PI / 2 },
  perks: [
    { id: 'dpk_revive', perkId: 'quickrevive', x: -9.4, z: 9.4, rotY: Math.PI * 0.25 },
    { id: 'dpk_dtap', perkId: 'doubletap', x: 9.4, z: 9.4, rotY: -Math.PI * 0.25 },
    { id: 'dpk_jug', perkId: 'juggernog', x: -15.4, z: -10.5, rotY: Math.PI / 2 },
    { id: 'dpk_speed', perkId: 'speedcola', x: 15.4, z: -10.5, rotY: -Math.PI / 2 },
    { id: 'dpk_stamin', perkId: 'staminup', x: -4.1, z: -21.2, rotY: 0 },
  ],
  mysteryBox: { x: 10.6, z: -19.5, rotY: 0 },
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
    // 01. Loading Bay 04 warm dirty sodium overhead
    { x: 0, y: 4.55, z: 4.2, color: 0xe6b67c, powerColor: 0xffe4be, intensity: 40, distance: 24, flicker: true },
    // 03. Quarantine Ward sickly faded surgical-green fluorescent
    { x: -7.4, y: 4.55, z: -3.6, color: 0x86c8a8, powerColor: 0xd0f5e0, intensity: 28, distance: 14, flicker: true, requiresPower: true },
    // 02. Admin / Dispatch Block dirty institutional cream lamp
    { x: 7.4, y: 4.55, z: -3.6, color: 0xdccaa4, powerColor: 0xfff0d4, intensity: 26, distance: 14, requiresPower: true },
    // South entry cold moonlight spillover
    { x: 0, y: 4.75, z: 8.8, color: 0x7aa4cf, powerColor: 0xb6d6f5, intensity: 16, distance: 16 },
    // 05. Ashen Switchyard cold sodium-slate yard mast glow
    { x: 0, y: 8.2, z: -15, color: 0x7098c8, powerColor: 0xb8d8fa, intensity: 64, distance: 42 },
    ...EXPANSION_LIGHTS,
  ],
  signs: [
    { text: 'ASHEN DEPOT', subtext: 'LOADING BAY 04', x: 0, y: 4.1, z: 10.55, rotY: Math.PI, w: 3.8, h: 1.0, accent: '#a86432' },
    { text: 'RAIL YARD', subtext: '375 PTS', x: -5, y: 3.9, z: -6.55, rotY: 0, w: 2.8, h: 0.85, accent: '#b47a2c' },
    { text: 'FREIGHT', subtext: '500 PTS', x: 5, y: 3.9, z: -6.55, rotY: 0, w: 2.8, h: 0.85, accent: '#b47a2c' },
    ...EXPANSION_SIGNS,
  ],
  zones: [
    ...EXPANSION_ZONES,
    { id: 'ward', name: 'QUARANTINE WARD', minX: -11.5, maxX: -4.2, minZ: -7.2, maxZ: -1.1 },
    { id: 'admin', name: 'DISPATCH OFFICE', minX: 4.2, maxX: 11.5, minZ: -7.2, maxZ: -1.1 },
    { id: 'power', name: 'GENERATOR HALL', minX: -4.2, maxX: 4.2, minZ: -7.2, maxZ: -1.8 },
    { id: 'bay', name: 'LOADING BAY 04', minX: -11.5, maxX: 11.5, minZ: -1.8, maxZ: 11.5 },
    { id: 'boxcar', name: 'CONTAINMENT BOXCAR', minX: -3.9, maxX: 3.9, minZ: -16.6, maxZ: -13.8 },
    { id: 'tunnel', name: 'MAINTENANCE TUNNEL', minX: 12.6, maxX: 17.5, minZ: -20.5, maxZ: -9.0 },
    { id: 'vault', name: 'CONTAINMENT CHAMBER', minX: -2.6, maxX: 2.6, minZ: -23.5, maxZ: -19.8 },
    { id: 'yard', name: 'ASHEN SWITCHYARD', minX: -17.5, maxX: 17.5, minZ: -23.5, maxZ: -7.2 },
  ],
  menuCamera: { centerX: 0, centerZ: -0.6, radiusX: 3.4, radiusZ: 3.0, height: 2.35, lookY: 1.55 },
};

export const MAPS: Record<MapId, MapBlueprint> = {
  depot: ASHEN_DEPOT,
};

/**
 * Resolves floor footstep/shell surface and indoor reverb classification.
 * Checks the hollow walk-through Containment Boxcar zone first so it reports
 * enclosed steel rather than inheriting the exterior switchyard dirt rectangle.
 */
export function resolveSurfaceAt(
  blueprint: MapBlueprint,
  x: number,
  z: number
): { surface: 'concrete' | 'dirt' | 'metal' | 'wood'; isIndoor: boolean } {
  for (const zone of blueprint.zones) {
    if (
      zone.id === 'boxcar' &&
      x >= zone.minX &&
      x <= zone.maxX &&
      z >= zone.minZ &&
      z <= zone.maxZ
    ) {
      return { surface: 'metal', isIndoor: true };
    }
  }
  const expSurface = resolveExpansionSurface(x, z);
  if (expSurface) return expSurface;
  for (const f of blueprint.floors) {
    if (Math.abs(x - f.x) <= f.w * 0.5 && Math.abs(z - f.z) <= f.d * 0.5) {
      return {
        surface: f.mat === 'trench' ? 'dirt' : 'concrete',
        isIndoor: Boolean(f.hasCeiling),
      };
    }
  }
  return { surface: 'dirt', isIndoor: false };
}
