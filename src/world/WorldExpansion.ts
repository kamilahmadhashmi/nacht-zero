import * as THREE from 'three';
import { MeshoptDecoder } from 'meshoptimizer';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { bindHeightFogToObject } from '../render/HeightFogShader';
import { assetLibrary } from '../game/AssetLibrary';
import type { AABB, ZoneDef } from '../game/types';
import type { LightFixture, SignSpec, WallSegment } from './MapData';
import type { TextureFactory } from './TextureFactory';

/**
 * SEAMLESS UNDERGROUND EXPANSION FOR ASHEN DEPOT
 * Integrates two verified CC0 1.0 modular environment packs WITHOUT deleting or replacing
 * any existing area of Ashen Depot:
 *  - West & North Sewers: Stormglass Drainworks (Carve, CC0 1.0 — 13 modular 4m GLBs)
 *  - East Bio-Containment Sector: Quaternius Ultimate Modular Sci-Fi Pack (CC0 1.0 — 22 modular GLBs)
 *
 * Forms a 100% interconnected 360° horror loop off the Switchyard:
 *   Portal W (-17, -19) -> West Sewers -> North Cross-Tunnel (z=-31)
 *     -> Transition Airlock (x=3) -> Bio-Containment Chamber (27, -27) -> Portal E (+17, -19)
 *
 * All structural collision AABBs, bullet shell boxes, zones, signs, and lights are baked
 * synchronously on frame 1 so player collision and FlowFieldPathfinder work instantly while
 * the compressed meshopt GLBs lazy-load asynchronously with zero startup stall.
 */

export const EXPANSION_ZONES: ZoneDef[] = [
  { id: 'cistern', name: 'CISTERN BASIN', minX: -29.2, maxX: -24.8, minZ: -17.0, maxZ: -12.8 },
  { id: 'sewers', name: 'DRAINAGE SEWERS', minX: -29.2, maxX: -17.0, minZ: -33.2, maxZ: -17.0 },
  { id: 'sump', name: 'NORTH SUMP', minX: -13.2, maxX: -8.8, minZ: -37.2, maxZ: -33.0 },
  { id: 'crosstunnel', name: 'SUB-LEVEL TUNNEL', minX: -25.2, maxX: 21.0, minZ: -33.2, maxZ: -28.8 },
  { id: 'containment', name: 'BIO-CONTAINMENT 04', minX: 21.0, maxX: 33.2, minZ: -33.2, maxZ: -21.0 },
  { id: 'airlock', name: 'SECTOR B CORRIDOR', minX: 17.0, maxX: 29.2, minZ: -21.0, maxZ: -16.8 },
];

/**
 * Helper to create a thin wall segment whose collision & bullet raycasts match the
 * exact visual faces of the imported modular GLBs. Meshes are kept invisible because the
 * instanced GLB modules supply the real high-detail geometry.
 */
function shellWall(x: number, z: number, w: number, d: number, h = 3.8): WallSegment {
  return { x, y: h * 0.5, z, w, h, d, mat: 'dark', collides: true, castShadow: false };
}

/** Exact collision & bullet shells aligned to the 4.0 m modular grid. */
export const EXPANSION_COLLIDER_SHELLS: WallSegment[] = [
  // ---- PORTAL LINTELS (visible transition headers matching Switchyard brick walls) ----
  // Handled visibly in MapData.ts as real brick walls; below are hidden expansion shells.

  // ---- WEST SEWERS (4m grid centers: (-19,-19), (-23,-19), (-27,-19), (-27,-15), (-27,-23), (-27,-27), (-27,-31)) ----
  // Entry corridor (-19,-19) and (-23,-19): north & south walls
  shellWall(-21.0, -21.05, 8.2, 0.42),
  shellWall(-21.0, -16.95, 8.2, 0.42),
  // Tee junction (-27,-19): west wall closed
  shellWall(-29.05, -19.0, 0.42, 4.4),
  // Dead-end cistern (-27,-15): west, south, east closed
  shellWall(-29.05, -15.0, 0.42, 4.4),
  shellWall(-24.95, -15.0, 0.42, 4.4),
  shellWall(-27.0, -12.95, 4.4, 0.42),
  // North-south sewer spine (-27,-23) and (-27,-27): west & east closed
  shellWall(-29.05, -25.0, 0.42, 8.4),
  shellWall(-24.95, -25.0, 0.42, 8.4),
  // Corner (-27,-31): west & north closed
  shellWall(-29.05, -31.0, 0.42, 4.4),
  shellWall(-27.0, -33.05, 4.4, 0.42),

  // ---- NORTH SUB-LEVEL CROSS-TUNNEL (z = -31, walls at z = -33.05 & z = -28.95) ----
  // South wall continuous from x = -25 to x = +21 (leaves 6m clear behind north spawn windows at z=-25!)
  shellWall(-2.0, -28.95, 46.4, 0.42),
  // North wall west of North Sump (-25..-13)
  shellWall(-19.0, -33.05, 12.2, 0.42),
  // North Sump alcove (-11,-35)
  shellWall(-13.05, -35.0, 0.42, 4.2),
  shellWall(-8.95, -35.0, 0.42, 4.2),
  shellWall(-11.0, -37.05, 4.4, 0.42),
  // North wall east of North Sump (-9..+21)
  shellWall(6.0, -33.05, 30.2, 0.42),

  // ---- EAST ENTRY CORRIDOR (z = -19, x = +17..+29) ----
  // South wall continuous x = +17..+29
  shellWall(23.0, -16.95, 12.4, 0.46),
  // North wall x = +17..+25 (open x = 25..29 straight into Bio-Containment Chamber!)
  shellWall(21.0, -20.95, 8.2, 0.46),
  // East end cap of entry vestibule (+29,-19)
  shellWall(29.05, -19.0, 0.46, 4.4),

  // ---- GRAND BIO-CONTAINMENT CHAMBER (x = 21..33, z = -33..-21, center = (27, -27)) ----
  // North wall (x = 21..33)
  shellWall(27.0, -33.05, 12.4, 0.46, 4.4),
  // East wall (z = -33..-21)
  shellWall(33.05, -27.0, 0.46, 12.4, 4.4),
  // West wall (z = -29..-21; open z = -33..-29 into North Cross-Tunnel!)
  shellWall(20.95, -25.0, 0.46, 8.2, 4.4),
  // South wall west & east of centered doorway (x = 21..25 and x = 29..33)
  shellWall(23.0, -20.95, 4.2, 0.46, 4.4),
  shellWall(31.0, -20.95, 4.2, 0.46, 4.4),

  // Central cryo/specimen containment pod pedestal collider (smooth kiting island!)
  shellWall(27.0, -27.0, 2.05, 2.05, 3.6),
  // Corner structural vessel racks (kept wide of kiting lanes)
  shellWall(31.6, -31.6, 1.35, 1.35, 2.4),
  shellWall(31.6, -22.4, 1.35, 1.35, 2.4),
  shellWall(22.4, -22.4, 1.35, 1.35, 2.4),
];

export const EXPANSION_LIGHTS: LightFixture[] = [
  // 8 balanced wide-radius horror lights (cuts forward PointLight shader cost in HALF vs 16!)
  // 1. West sewer entry -> mid-corridor warm sodium
  { x: -21.2, y: 2.35, z: -19.0, color: 0xd49a5a, powerColor: 0xf0b670, intensity: 40, distance: 20, flicker: true },
  // 2. West sewer T-junction + cistern mouth
  { x: -27.0, y: 2.55, z: -18.5, color: 0xd19455, powerColor: 0xecb06a, intensity: 48, distance: 22, flicker: true },
  // 3. Dead-end cistern crimson emergency warning
  { x: -27.0, y: 2.25, z: -14.8, color: 0xc9302a, powerColor: 0xe8423c, intensity: 28, distance: 14, flicker: true },
  // 4. NW sewer spine & corner
  { x: -27.0, y: 2.45, z: -28.0, color: 0xc49058, powerColor: 0xe4ad6e, intensity: 44, distance: 22 },
  // 5. North cross-tunnel sewer mid + sump glow
  { x: -13.0, y: 2.4, z: -31.5, color: 0xba8852, powerColor: 0xdfa666, intensity: 46, distance: 24, flicker: true },
  // 6. Transition airlock & sci-fi north corridor (warm -> cold teal shift!)
  { x: 6.0, y: 3.2, z: -31.0, color: 0x5cb8b8, powerColor: 0x86e4dc, intensity: 48, distance: 26, flicker: true },
  // 7. East entry corridor & vestibule leading into Bio-Containment Chamber
  { x: 24.0, y: 3.35, z: -19.0, color: 0x66acc6, powerColor: 0x94d8f0, intensity: 52, distance: 22, flicker: true },
  // 8. Main Bio-Containment Chamber cryo-pod centerpiece & north wall fill
  { x: 27.0, y: 2.9, z: -27.5, color: 0x2dd4bf, powerColor: 0x5eead4, intensity: 64, distance: 28, flicker: true },
];

export const EXPANSION_SIGNS: SignSpec[] = [
  { text: 'SEWER B-2', subtext: 'DRAINAGE ACCESS', x: -16.52, y: 3.55, z: -19.0, rotY: Math.PI / 2, w: 2.4, h: 0.68, accent: '#9c6834' },
  { text: 'SECTOR B-04', subtext: 'BIO-CONTAINMENT', x: 16.52, y: 3.55, z: -19.0, rotY: -Math.PI / 2, w: 2.4, h: 0.68, accent: '#2f8a82' },
  { text: 'SWITCHYARD', subtext: 'EXIT EAST →', x: -20.5, y: 2.8, z: -17.32, rotY: 0, w: 1.9, h: 0.52, accent: '#a86432' },
  { text: 'BIO-LAB', subtext: 'CONTAMINATION ZONE', x: 3.0, y: 3.35, z: -29.22, rotY: 0, w: 2.2, h: 0.58, accent: '#3b8c86' },
  { text: 'SPECIMEN 07', subtext: 'DO NOT BREACH', x: 27.0, y: 3.45, z: -21.25, rotY: Math.PI, w: 2.4, h: 0.62, accent: '#9e2e2e' },
];

/**
 * Converts quantized integer BufferAttributes (created by `meshopt` + `KHR_mesh_quantization`)
 * to clean IEEE-754 Float32Array attributes BEFORE calling `applyMatrix4()` so Three.js never
 * truncates transformed vertex positions, normals, or UVs.
 */
function ensureFloatAttribute(geo: THREE.BufferGeometry, name: string): void {
  const attr = geo.attributes[name];
  if (!attr || attr.array instanceof Float32Array) return;
  const count = attr.count;
  const itemSize = attr.itemSize;
  const out = new Float32Array(count * itemSize);
  for (let i = 0; i < count; i++) {
    out[i * itemSize] = attr.getX(i);
    if (itemSize > 1) out[i * itemSize + 1] = attr.getY(i);
    if (itemSize > 2) out[i * itemSize + 2] = attr.getZ(i);
    if (itemSize > 3) out[i * itemSize + 3] = attr.getW(i);
  }
  geo.setAttribute(name, new THREE.BufferAttribute(out, itemSize, false));
}

/**
 * Generates seamless real-world-meter cubic/box UVs on geometries that lack `uv`
 * (such as Stormglass Drainworks vertex-colored GLBs) so PBR brick/concrete/rust
 * normal & roughness maps render crisp and unstretched.
 */
export function ensureWorldBoxUVs(geo: THREE.BufferGeometry, tileMeters = 2.2): void {
  ensureFloatAttribute(geo, 'position');
  const pos = geo.attributes.position;
  if (!pos) return;
  ensureFloatAttribute(geo, 'normal');
  if (!geo.attributes.normal) {
    geo.computeVertexNormals();
  }
  const norm = geo.attributes.normal;
  const uvs = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const nx = Math.abs(norm.getX(i));
    const ny = Math.abs(norm.getY(i));
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    if (nx >= ny && nx >= Math.abs(norm.getZ(i))) {
      uvs[i * 2] = z / tileMeters;
      uvs[i * 2 + 1] = y / tileMeters;
    } else if (ny >= nx && ny >= Math.abs(norm.getZ(i))) {
      uvs[i * 2] = x / tileMeters;
      uvs[i * 2 + 1] = z / tileMeters;
    } else {
      uvs[i * 2] = x / tileMeters;
      uvs[i * 2 + 1] = y / tileMeters;
    }
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
}

export interface ExpansionDiagnostics {
  loaded: boolean;
  failed: string[];
  instanceBatches: number;
  totalInstances: number;
  sewerCount: number;
  scifiCount: number;
}

export interface ExpansionHandle {
  group: THREE.Group;
  getDiagnostics: () => ExpansionDiagnostics;
  getWingVisibility: () => { sewerVisible: boolean; scifiVisible: boolean };
  update: (
    worldTime: number,
    powerOn: boolean,
    blackout: number,
    px?: number,
    pz?: number,
    westDoorOpen?: boolean,
    eastDoorOpen?: boolean
  ) => void;
  dispose: () => void;
}

interface Placement {
  x: number;
  y: number;
  z: number;
  rotY: number;
  sx?: number;
  sy?: number;
  sz?: number;
}

/**
 * Resolves realistic horror surface audio/footstep classification inside expansion zones.
 */
export function resolveExpansionSurface(x: number, z: number): { surface: 'concrete' | 'dirt' | 'metal' | 'wood'; isIndoor: boolean } | null {
  if (x >= 21.0 && x <= 33.2 && z >= -33.2 && z <= -21.0) return { surface: 'metal', isIndoor: true };
  if (x >= 17.0 && x <= 29.2 && z >= -21.0 && z <= -16.8) return { surface: 'metal', isIndoor: true };
  if (x >= 3.0 && x <= 21.0 && z >= -33.2 && z <= -28.8) return { surface: 'metal', isIndoor: true };
  if (x >= -29.2 && x <= 3.0 && z >= -33.2 && z <= -28.8) return { surface: 'concrete', isIndoor: true };
  if (x >= -13.2 && x <= -8.8 && z >= -37.2 && z <= -33.0) return { surface: 'concrete', isIndoor: true };
  if (x >= -29.2 && x <= -17.0 && z >= -33.2 && z <= -12.8) return { surface: 'concrete', isIndoor: true };
  return null;
}

/**
 * Builds the lazy-loaded, GPU-instanced, PBR-upgraded Underground Sewer & Bio-Containment
 * expansion and attaches it directly to `root` without blocking initial frame render.
 */
export function buildWorldExpansion(
  root: THREE.Group,
  tex: TextureFactory,
  staticColliders: AABB[],
  bulletMeshes: THREE.Object3D[],
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  trackMat: <T extends THREE.Material>(m: T) => T,
  trackTex: <T extends THREE.Texture>(t: T) => T
): ExpansionHandle {
  const group = new THREE.Group();
  group.name = 'nz_map_expansion';
  root.add(group);

  // Separate wing groups allow cheap portal-occluded visibility culling (zero pop, huge draw-call win!)
  const sewerGroup = new THREE.Group();
  sewerGroup.name = 'nz_exp_sewers';
  const scifiGroup = new THREE.Group();
  scifiGroup.name = 'nz_exp_scifi';
  group.add(sewerGroup, scifiGroup);

  let disposed = false;
  let loaded = false;
  const failed: string[] = [];
  let instanceBatches = 0;
  let totalInstances = 0;
  let sewerCount = 0;
  let scifiCount = 0;

  // 1) Synchronously add invisible bullet/collision shell boxes & dark safety floor slab so
  // players & zombies navigate seamlessly on frame 1 even before lazy GLBs finish downloading!
  const shellInvisibleMat = trackMat(new THREE.MeshBasicMaterial({ visible: false }));
  for (const s of EXPANSION_COLLIDER_SHELLS) {
    const geo = trackGeo(new THREE.BoxGeometry(s.w, s.h, s.d));
    const m = new THREE.Mesh(geo, shellInvisibleMat);
    m.visible = false;
    m.position.set(s.x, s.y, s.z);
    m.userData.nzNoBatch = true;
    group.add(m);
    bulletMeshes.push(m);
    if (s.collides !== false) {
      staticColliders.push({
        minX: s.x - s.w * 0.5,
        maxX: s.x + s.w * 0.5,
        minY: s.y - s.h * 0.5,
        maxY: s.y + s.h * 0.5,
        minZ: s.z - s.d * 0.5,
        maxZ: s.z + s.d * 0.5,
      });
    }
  }

  // Flat dark masonry cap roofs over sewer tee/corner bays & transition collar to prevent sky leaks
  const capMat = trackMat(tex.darkConcreteWall.clone());
  capMat.color.setHex(0x282b2e);
  capMat.roughness = 0.88;
  const caps: [number, number, number, number, number][] = [
    [-27.0, 3.62, -19.0, 4.35, 4.35], // West sewer T-junction vault cap
    [-27.0, 3.62, -31.0, 4.35, 4.35], // NW sewer corner vault cap
    [-11.0, 3.62, -31.0, 4.35, 4.35], // North sump T-junction vault cap
    [-27.0, 1.8, -12.95, 4.35, 0.35], // Cistern south seal
    [-11.0, 1.8, -37.05, 4.35, 0.35], // Sump north seal
    [20.0, 4.44, -31.0, 2.25, 4.35],  // 2m transition roof collar into Chamber
    [20.0, -0.04, -31.0, 2.25, 4.35], // 2m transition floor collar into Chamber
  ];
  for (const [cx, cy, cz, cw, cd] of caps) {
    const isFloor = cy < 0.2;
    const h = isFloor ? 0.08 : 0.28;
    const m = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(cw, h, cd)), capMat);
    m.position.set(cx, cy, cz);
    m.receiveShadow = true;
    m.userData.nzNoBatch = true;
    group.add(m);
  }

  // Portal jamb trim sealing the exact 4m cut in the brick Switchyard outer walls (eliminates brick edge gaps!)
  const jambMat = trackMat(tex.rustyMetal.clone());
  jambMat.color.setHex(0x4b423c);
  jambMat.roughness = 0.68;
  jambMat.metalness = 0.62;
  const portalFrames: [number, number][] = [
    [-17.0, -19.0],
    [17.0, -19.0],
  ];
  for (const [px, pz] of portalFrames) {
    for (const dz of [-2.02, 2.02]) {
      const post = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.96, 3.6, 0.24)), jambMat);
      post.position.set(px, 1.8, pz + dz);
      post.userData.nzNoBatch = true;
      group.add(post);
    }
    const header = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.96, 0.26, 4.28)), jambMat);
    header.position.set(px, 3.12, pz);
    header.userData.nzNoBatch = true;
    group.add(header);
  }

  // 2) Horror storytelling floor decals (blood drag trails, dark bio-spill & grime pooling)
  const makeDecalTex = (inner: string, mid: string, streak: boolean): THREE.CanvasTexture => {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 256;
    const ctx = c.getContext('2d')!;
    if (streak) {
      for (let i = 0; i < 6; i++) {
        const y = 32 + i * 32 + Math.sin(i * 1.9) * 14;
        const g = ctx.createLinearGradient(0, y, 256, y);
        g.addColorStop(0, 'rgba(0,0,0,0)');
        g.addColorStop(0.25, inner);
        g.addColorStop(0.7, mid);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, y - (10 + (i % 3) * 6), 256, 20 + (i % 3) * 10);
      }
    } else {
      const g = ctx.createRadialGradient(128, 128, 10, 128, 128, 118);
      g.addColorStop(0, inner);
      g.addColorStop(0.55, mid);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 256, 256);
    }
    const t = trackTex(new THREE.CanvasTexture(c));
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  const bloodPoolMat = trackMat(new THREE.MeshStandardMaterial({
    map: makeDecalTex('rgba(52, 8, 8, 0.88)', 'rgba(30, 5, 5, 0.52)', false),
    transparent: true, roughness: 0.14, metalness: 0.15, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2,
  }));
  const bloodDragMat = trackMat(new THREE.MeshStandardMaterial({
    map: makeDecalTex('rgba(58, 10, 10, 0.8)', 'rgba(28, 4, 4, 0.42)', true),
    transparent: true, roughness: 0.18, metalness: 0.1, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2,
  }));
  const bioPoolMat = trackMat(new THREE.MeshStandardMaterial({
    map: makeDecalTex('rgba(20, 68, 58, 0.78)', 'rgba(10, 32, 28, 0.42)', false),
    transparent: true, roughness: 0.08, metalness: 0.25, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2,
  }));

  const addDecal = (mat: THREE.Material, x: number, z: number, w: number, d: number, rotY = 0) => {
    const m = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(w, d)), mat);
    m.rotation.x = -Math.PI / 2;
    m.rotation.z = rotY;
    m.position.set(x, 0.022, z);
    m.userData.nzNoBatch = true;
    group.add(m);
  };
  addDecal(bloodDragMat, -18.2, -19.0, 3.6, 1.5, 0.05);
  addDecal(bloodPoolMat, -27.0, -14.8, 2.4, 2.2, 0.4);
  addDecal(bloodDragMat, -27.0, -16.8, 3.0, 1.2, Math.PI / 2 + 0.1);
  addDecal(bloodPoolMat, -11.0, -35.0, 2.3, 2.0, -0.3);
  addDecal(bioPoolMat, 27.0, -24.4, 3.2, 2.8, 0.2);
  addDecal(bloodDragMat, 24.4, -19.0, 3.8, 1.4, -0.06);
  addDecal(bioPoolMat, 27.0, -29.6, 2.6, 2.2, 1.1);

  // 3) Animated dark murky drainage water surface running down every sewer channel (y = -0.32)
  const sewerWaterMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0x16241f,
    emissive: 0x091410,
    emissiveIntensity: 0.45,
    roughness: 0.08,
    metalness: 0.35,
    transparent: true,
    opacity: 0.9,
  }));
  const waterStrips: [number, number, number, number][] = [
    [-22.0, -19.0, 10.6, 1.52],  // West entry sewer
    [-27.0, -23.0, 1.52, 16.4],  // N-S sewer spine (cistern -> NW corner)
    [-12.0, -31.0, 30.6, 1.52],  // North cross-tunnel sewer channel
    [-11.0, -33.6, 1.52, 4.6],   // North sump branch
  ];
  for (const [wx, wz, ww, wd] of waterStrips) {
    const wm = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(ww, wd)), sewerWaterMat);
    wm.rotation.x = -Math.PI / 2;
    wm.position.set(wx, -0.31, wz);
    wm.userData.nzNoBatch = true;
    group.add(wm);
  }

  // Murky contaminated bio-cyan cryo core silhouette inside the containment pod
  const podCoreMat = trackMat(new THREE.MeshBasicMaterial({
    color: 0x1e8f86,
    transparent: true,
    opacity: 0.21,
    depthWrite: false,
  }));
  const podCore = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.54, 0.54, 2.3, 14)), podCoreMat);
  podCore.position.set(27.0, 1.82, -27.0);
  podCore.userData.nzNoBatch = true;
  group.add(podCore);

  // NZ-004C: Disturbing sculpted hunched spine/ribcage/tendril horror silhouette inside the breached pod
  const specimenMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0x2a0f10,
    roughness: 0.28,
    metalness: 0.14,
    emissive: 0x1c0506,
    emissiveIntensity: 0.65,
  }));
  const ribBoneMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0x6c594b,
    roughness: 0.42,
    metalness: 0.08,
    emissive: 0x140d08,
    emissiveIntensity: 0.35,
  }));
  const specGroup = new THREE.Group();
  specGroup.position.set(27.0, 1.72, -27.0);
  specGroup.userData.nzNoBatch = true;
  // Curved hunched spine (7 tapered vertebrae discs forming an unnatural S-curve)
  const spineGeo = trackGeo(new THREE.CylinderGeometry(0.055, 0.072, 0.14, 8));
  for (let i = 0; i < 7; i++) {
    const seg = new THREE.Mesh(spineGeo, specimenMat);
    const t = i / 6;
    seg.position.set(Math.sin(t * 2.4) * 0.04, -0.45 + t * 1.05, Math.sin(t * Math.PI) * 0.14);
    seg.rotation.x = 0.35 - t * 0.58;
    specGroup.add(seg);
  }
  // Flared asymmetric ribcage arches wrapping the upper torso
  const ribGeo = trackGeo(new THREE.TorusGeometry(0.22, 0.022, 6, 12, Math.PI * 1.45));
  for (let r = 0; r < 5; r++) {
    const rib = new THREE.Mesh(ribGeo, ribBoneMat);
    const s = 0.85 + Math.sin(r * 0.72) * 0.28;
    rib.scale.set(s, s * 0.82, 1);
    rib.position.set(0, -0.02 + r * 0.125, 0.08 + r * 0.015);
    rib.rotation.set(Math.PI / 2 + 0.24, 0, Math.PI * 0.77 + (r % 2 === 0 ? 0.06 : -0.06));
    specGroup.add(rib);
  }
  // Elongated skewed cranial mass + mandible spike
  const specHead = new THREE.Mesh(trackGeo(new THREE.IcosahedronGeometry(0.145, 1)), ribBoneMat);
  specHead.position.set(0.04, 0.68, 0.16);
  specHead.scale.set(0.76, 1.32, 1.08);
  specHead.rotation.set(0.32, 0.18, -0.22);
  specGroup.add(specHead);
  // Elongated twisted multi-jointed limbs & fused lower tendrils plunging into pedestal
  const limbGeo = trackGeo(new THREE.CylinderGeometry(0.036, 0.02, 0.68, 6));
  for (const side of [-1, 1]) {
    const upper = new THREE.Mesh(limbGeo, specimenMat);
    upper.position.set(side * 0.25, 0.22, 0.14);
    upper.rotation.set(0.55, side * 0.18, side * 0.36);
    specGroup.add(upper);
    const fore = new THREE.Mesh(limbGeo, specimenMat);
    fore.position.set(side * 0.34, -0.32, 0.24);
    fore.rotation.set(-0.28, 0, side * 0.12);
    specGroup.add(fore);
    const leg = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.048, 0.028, 0.86, 6)), specimenMat);
    leg.position.set(side * 0.12, -0.68, -0.04);
    leg.rotation.set(0.14, 0, side * 0.14);
    specGroup.add(leg);
  }
  group.add(specGroup);

  // 4) Prepare upgraded PBR horror material sets (reuses shared TextureFactory textures -> zero extra VRAM!)
  const buildHorrorMaterial = (
    base: THREE.MeshStandardMaterial,
    tintHex: number,
    roughMult: number,
    metalness: number,
    normScale: number,
    emissiveHex = 0x000000,
    emissiveIntensity = 0
  ): THREE.MeshStandardMaterial => {
    const m = trackMat(base.clone()) as THREE.MeshStandardMaterial;
    m.color.setHex(tintHex);
    m.roughness = roughMult;
    m.metalness = metalness;
    m.normalScale.set(normScale, normScale);
    m.envMapIntensity = 0.68;
    if (emissiveHex) {
      m.emissive.setHex(emissiveHex);
      m.emissiveIntensity = emissiveIntensity;
    }
    m.needsUpdate = true;
    return m;
  };

  // Sync upgraded PBR maps lazily once TextureFactory finishes loading its real Poly Haven JPEGs!
  const sewerMasonryMat = buildHorrorMaterial(tex.brickWall, 0x767268, 0.74, 0.08, 1.75);
  sewerMasonryMat.side = THREE.DoubleSide;
  const sewerFloorMat = buildHorrorMaterial(tex.darkConcreteWall, 0x565951, 0.58, 0.14, 1.65);
  sewerFloorMat.side = THREE.DoubleSide;
  const sewerVaultMat = buildHorrorMaterial(tex.brickWall, 0x665e56, 0.80, 0.06, 1.85);
  sewerVaultMat.side = THREE.DoubleSide;
  const sewerIronMat = buildHorrorMaterial(tex.rustyMetal, 0x6c5c52, 0.50, 0.76, 1.45);
  sewerIronMat.side = THREE.DoubleSide;
  const sewerLampEmissive = trackMat(new THREE.MeshBasicMaterial({ color: 0xf2b262 }));

  const sciMainMat = buildHorrorMaterial(tex.darkConcreteWall, 0x6c747a, 0.64, 0.36, 1.35);
  sciMainMat.side = THREE.DoubleSide;
  const sciDarkMat = buildHorrorMaterial(tex.steelPlate, 0x484f55, 0.52, 0.68, 1.4);
  sciDarkMat.side = THREE.DoubleSide;
  const sciAccentMat = buildHorrorMaterial(tex.rustyMetal, 0x8b6146, 0.62, 0.55, 1.5);
  sciAccentMat.side = THREE.DoubleSide;
  const sciLightMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x5ec6bc }));
  const sciGlassMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0x2a7a74,
    emissive: 0x0c3834,
    emissiveIntensity: 0.45,
    roughness: 0.10,
    metalness: 0.12,
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
    side: THREE.DoubleSide,
  }));

  // Copy real photoscanned maps once TextureFactory completes async JPEG load
  const syncMaps = () => {
    const pairs: [THREE.MeshStandardMaterial, THREE.MeshStandardMaterial][] = [
      [sewerMasonryMat, tex.brickWall],
      [sewerVaultMat, tex.brickWall],
      [sewerFloorMat, tex.darkConcreteWall],
      [sewerIronMat, tex.rustyMetal],
      [sciMainMat, tex.darkConcreteWall],
      [sciDarkMat, tex.steelPlate],
      [sciAccentMat, tex.rustyMetal],
    ];
    for (const [dst, src] of pairs) {
      if (src.map && dst.map !== src.map) { dst.map = src.map; dst.needsUpdate = true; }
      if (src.normalMap && dst.normalMap !== src.normalMap) { dst.normalMap = src.normalMap; dst.needsUpdate = true; }
      if (src.roughnessMap && dst.roughnessMap !== src.roughnessMap) { dst.roughnessMap = src.roughnessMap; dst.needsUpdate = true; }
    }
  };
  let lastSyncTime = -10;

  const mapSewerMat = (origMat: THREE.Material, role: 'floor' | 'wall' | 'vault' | 'iron' | 'lamp' | 'water'): THREE.Material => {
    void origMat;
    // Render caged lamp chassis as dark rusted iron (compact inner emissive bulbs are added explicitly!)
    if (role === 'lamp') return sewerIronMat;
    if (role === 'water') return sewerWaterMat;
    if (role === 'iron') return sewerIronMat;
    if (role === 'vault') return sewerVaultMat;
    if (role === 'wall') return sewerMasonryMat;
    return sewerFloorMat;
  };

  const mapSciFiMat = (origMat: THREE.Material, meshName = '', key = ''): THREE.Material => {
    const name = `${origMat?.name || ''} ${meshName}`.toLowerCase();
    const isTransparent = Boolean(origMat && (origMat.transparent || (origMat.opacity !== undefined && origMat.opacity < 0.92)));
    if (name.includes('glass') || isTransparent) return sciGlassMat;
    if (name.includes('light')) return sciLightMat;
    if (name.includes('accent') && !name.includes('dark')) return sciAccentMat;
    if (name.includes('black') || name.includes('dark') || name.includes('pipe')) return sciDarkMat;
    void key;
    return sciMainMat;
  };

  // 5) Helper: GPU-instanced placement of every submesh in a loaded GLB!
  const dummy = new THREE.Object3D();
  const spawnInstanced = (
    targetGroup: THREE.Group,
    sceneObj: THREE.Object3D,
    placements: Placement[],
    matResolver: (orig: THREE.Material, meshName: string) => THREE.Material,
    ensureUVTileMeters: number | null,
    receiveShadow = true
  ) => {
    if (placements.length === 0) return;
    sceneObj.updateMatrixWorld(true);
    const meshes: THREE.Mesh[] = [];
    sceneObj.traverse((o) => {
      if (o instanceof THREE.Mesh && o.geometry?.attributes?.position) {
        meshes.push(o);
      }
    });
    for (const srcMesh of meshes) {
      const geo = srcMesh.geometry.clone();
      // CRITICAL: meshopt + KHR_mesh_quantization stores POSITION/NORMAL as Int16Array.
      // Dequantize to Float32 BEFORE baking srcMesh.matrixWorld so walls, vaults & bridges never warp!
      ensureFloatAttribute(geo, 'position');
      ensureFloatAttribute(geo, 'normal');
      if (geo.attributes.uv) ensureFloatAttribute(geo, 'uv');
      geo.applyMatrix4(srcMesh.matrixWorld);
      if (ensureUVTileMeters !== null) {
        ensureWorldBoxUVs(geo, ensureUVTileMeters);
      } else if (!geo.attributes.uv) {
        ensureWorldBoxUVs(geo, 2.4);
      }
      geo.computeBoundingBox();
      geo.computeBoundingSphere();
      trackGeo(geo);
      const srcMat = Array.isArray(srcMesh.material) ? srcMesh.material[0] : srcMesh.material;
      const mat = matResolver(srcMat, srcMesh.name);
      const inst = new THREE.InstancedMesh(geo, mat, placements.length);
      inst.name = `exp:${srcMesh.name || 'mod'}`;
      inst.castShadow = false;
      inst.receiveShadow = receiveShadow;
      inst.userData.nzNoBatch = true;
      for (let i = 0; i < placements.length; i++) {
        const p = placements[i];
        dummy.position.set(p.x, p.y, p.z);
        dummy.rotation.set(0, p.rotY, 0);
        dummy.scale.set(p.sx ?? 1, p.sy ?? 1, p.sz ?? 1);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      }
      inst.instanceMatrix.needsUpdate = true;
      inst.computeBoundingSphere();
      inst.frustumCulled = true;
      bindHeightFogToObject(inst);
      targetGroup.add(inst);
      instanceBatches++;
      totalInstances += placements.length;
    }
  };

  // 6) Exact placement tables for both CC0 packs!
  // --- STORMGLASS DRAINWORKS SEWERS (4m grid, floors shifted -0.55 so banks sit at exact y=0.000!) ---
  const SEWER_FLOOR_Y = -0.55;
  const SEWER_WALL_Y = -0.40; // spans -0.40..+1.605 meeting vault springline at exact +1.60!
  const SEWER_VAULT_Y = -0.55; // springline 1.60, crown 3.765

  const sewerLayouts: Record<string, { url: string; role: 'floor' | 'wall' | 'vault' | 'iron' | 'lamp'; list: Placement[] }> = {
    floor_straight: {
      url: './models/expansion/sewers/sewer_floor_straight.glb',
      role: 'floor',
      list: [
        // West entry E-W
        { x: -19, y: SEWER_FLOOR_Y, z: -19, rotY: Math.PI / 2 },
        { x: -23, y: SEWER_FLOOR_Y, z: -19, rotY: Math.PI / 2 },
        // West spine N-S
        { x: -27, y: SEWER_FLOOR_Y, z: -23, rotY: 0 },
        { x: -27, y: SEWER_FLOOR_Y, z: -27, rotY: 0 },
        // North cross-tunnel E-W
        { x: -23, y: SEWER_FLOOR_Y, z: -31, rotY: Math.PI / 2 },
        { x: -19, y: SEWER_FLOOR_Y, z: -31, rotY: Math.PI / 2 },
        { x: -15, y: SEWER_FLOOR_Y, z: -31, rotY: Math.PI / 2 },
        { x: -7, y: SEWER_FLOOR_Y, z: -31, rotY: Math.PI / 2 },
        { x: -3, y: SEWER_FLOOR_Y, z: -31, rotY: Math.PI / 2 },
        { x: 1, y: SEWER_FLOOR_Y, z: -31, rotY: Math.PI / 2 },
      ],
    },
    floor_tee: {
      url: './models/expansion/sewers/sewer_floor_tee.glb',
      role: 'floor',
      list: [
        // West junction (open N, E, S; closed W)
        { x: -27, y: SEWER_FLOOR_Y, z: -19, rotY: 0 },
        // North sump junction (open W, N, E; closed S)
        { x: -11, y: SEWER_FLOOR_Y, z: -31, rotY: Math.PI / 2 },
      ],
    },
    floor_corner: {
      url: './models/expansion/sewers/sewer_floor_corner.glb',
      role: 'floor',
      list: [
        // NW turn (open E & S; closed W & N)
        { x: -27, y: SEWER_FLOOR_Y, z: -31, rotY: -Math.PI / 2 },
      ],
    },
    floor_end: {
      url: './models/expansion/sewers/sewer_floor_end.glb',
      role: 'floor',
      list: [
        // South cistern basin (open N)
        { x: -27, y: SEWER_FLOOR_Y, z: -15, rotY: 0 },
        // North sump basin (open S)
        { x: -11, y: SEWER_FLOOR_Y, z: -35, rotY: Math.PI },
      ],
    },
    wall_brick: {
      url: './models/expansion/sewers/sewer_wall_brick.glb',
      role: 'wall',
      list: [
        // West entry N & S
        { x: -19, y: SEWER_WALL_Y, z: -21, rotY: 0 },
        { x: -23, y: SEWER_WALL_Y, z: -21, rotY: 0 },
        { x: -19, y: SEWER_WALL_Y, z: -17, rotY: Math.PI },
        { x: -23, y: SEWER_WALL_Y, z: -17, rotY: Math.PI },
        // T-junction west closed wall
        { x: -29, y: SEWER_WALL_Y, z: -19, rotY: Math.PI / 2 },
        // Dead-end cistern (-27, -15) W, E, S
        { x: -29, y: SEWER_WALL_Y, z: -15, rotY: Math.PI / 2 },
        { x: -25, y: SEWER_WALL_Y, z: -15, rotY: -Math.PI / 2 },
        { x: -27, y: SEWER_WALL_Y, z: -13, rotY: Math.PI },
        // Spine (-27, -23..-27) W & E
        { x: -29, y: SEWER_WALL_Y, z: -23, rotY: Math.PI / 2 },
        { x: -25, y: SEWER_WALL_Y, z: -23, rotY: -Math.PI / 2 },
        { x: -29, y: SEWER_WALL_Y, z: -27, rotY: Math.PI / 2 },
        { x: -25, y: SEWER_WALL_Y, z: -27, rotY: -Math.PI / 2 },
        // NW corner (-27, -31) W & N
        { x: -29, y: SEWER_WALL_Y, z: -31, rotY: Math.PI / 2 },
        { x: -27, y: SEWER_WALL_Y, z: -33, rotY: 0 },
        // North cross-tunnel south wall (-23..+1)
        { x: -23, y: SEWER_WALL_Y, z: -29, rotY: Math.PI },
        { x: -19, y: SEWER_WALL_Y, z: -29, rotY: Math.PI },
        { x: -15, y: SEWER_WALL_Y, z: -29, rotY: Math.PI },
        { x: -11, y: SEWER_WALL_Y, z: -29, rotY: Math.PI },
        { x: -7, y: SEWER_WALL_Y, z: -29, rotY: Math.PI },
        { x: -3, y: SEWER_WALL_Y, z: -29, rotY: Math.PI },
        { x: 1, y: SEWER_WALL_Y, z: -29, rotY: Math.PI },
        // North cross-tunnel north wall (split around North Sump at x=-11!)
        { x: -23, y: SEWER_WALL_Y, z: -33, rotY: 0 },
        { x: -19, y: SEWER_WALL_Y, z: -33, rotY: 0 },
        { x: -15, y: SEWER_WALL_Y, z: -33, rotY: 0 },
        { x: -7, y: SEWER_WALL_Y, z: -33, rotY: 0 },
        { x: -3, y: SEWER_WALL_Y, z: -33, rotY: 0 },
        { x: 1, y: SEWER_WALL_Y, z: -33, rotY: 0 },
        // North sump alcove (-11, -35) W, E, N
        { x: -13, y: SEWER_WALL_Y, z: -35, rotY: Math.PI / 2 },
        { x: -9, y: SEWER_WALL_Y, z: -35, rotY: -Math.PI / 2 },
        { x: -11, y: SEWER_WALL_Y, z: -37, rotY: 0 },
        // Upper masonry course (y=1.60..3.60) sealing closed tee/corner/end bays against void!
        { x: -29, y: 1.6, z: -19, rotY: Math.PI / 2 },
        { x: -29, y: 1.6, z: -15, rotY: Math.PI / 2 },
        { x: -25, y: 1.6, z: -15, rotY: -Math.PI / 2 },
        { x: -27, y: 1.6, z: -13, rotY: Math.PI },
        { x: -29, y: 1.6, z: -31, rotY: Math.PI / 2 },
        { x: -27, y: 1.6, z: -33, rotY: 0 },
        { x: -13, y: 1.6, z: -35, rotY: Math.PI / 2 },
        { x: -9, y: 1.6, z: -35, rotY: -Math.PI / 2 },
        { x: -11, y: 1.6, z: -37, rotY: 0 },
      ],
    },
    vault_ceiling: {
      url: './models/expansion/sewers/sewer_vault_ceiling.glb',
      role: 'vault',
      list: [
        // West entry E-W
        { x: -19, y: SEWER_VAULT_Y, z: -19, rotY: Math.PI / 2 },
        { x: -23, y: SEWER_VAULT_Y, z: -19, rotY: Math.PI / 2 },
        // Cistern & spine N-S
        { x: -27, y: SEWER_VAULT_Y, z: -15, rotY: 0 },
        { x: -27, y: SEWER_VAULT_Y, z: -23, rotY: 0 },
        { x: -27, y: SEWER_VAULT_Y, z: -27, rotY: 0 },
        // North cross-tunnel E-W
        { x: -23, y: SEWER_VAULT_Y, z: -31, rotY: Math.PI / 2 },
        { x: -19, y: SEWER_VAULT_Y, z: -31, rotY: Math.PI / 2 },
        { x: -15, y: SEWER_VAULT_Y, z: -31, rotY: Math.PI / 2 },
        { x: -7, y: SEWER_VAULT_Y, z: -31, rotY: Math.PI / 2 },
        { x: -3, y: SEWER_VAULT_Y, z: -31, rotY: Math.PI / 2 },
        { x: 1, y: SEWER_VAULT_Y, z: -31, rotY: Math.PI / 2 },
        // North sump N-S
        { x: -11, y: SEWER_VAULT_Y, z: -35, rotY: 0 },
      ],
    },
    grate_bridge: {
      url: './models/expansion/sewers/sewer_grate_bridge.glb',
      role: 'iron',
      list: [
        // Walkable grated crossings over every recessed channel & portal entry!
        { x: -18.2, y: 0.0, z: -19.0, rotY: Math.PI / 2, sx: 1.0, sy: 1.0, sz: 1.85 },
        { x: -22.2, y: 0.0, z: -19.0, rotY: Math.PI / 2, sx: 1.0, sy: 1.0, sz: 1.45 },
        { x: -27.0, y: 0.0, z: -19.0, rotY: 0, sx: 1.0, sy: 1.0, sz: 1.25 },
        { x: -27.0, y: 0.0, z: -25.0, rotY: 0, sx: 1.0, sy: 1.0, sz: 1.4 },
        { x: -23.0, y: 0.0, z: -31.0, rotY: Math.PI / 2, sx: 1.0, sy: 1.0, sz: 1.4 },
        { x: -15.0, y: 0.0, z: -31.0, rotY: Math.PI / 2, sx: 1.0, sy: 1.0, sz: 1.4 },
        { x: -7.0, y: 0.0, z: -31.0, rotY: Math.PI / 2, sx: 1.0, sy: 1.0, sz: 1.4 },
        { x: 1.0, y: 0.0, z: -31.0, rotY: Math.PI / 2, sx: 1.0, sy: 1.0, sz: 1.4 },
      ],
    },
    wall_pipe: {
      url: './models/expansion/sewers/sewer_wall_pipe.glb',
      role: 'iron',
      list: [
        { x: -23.0, y: 0.65, z: -20.82, rotY: 0 },
        { x: -27.0, y: 0.65, z: -13.18, rotY: Math.PI },
        { x: -28.82, y: 0.65, z: -25.0, rotY: Math.PI / 2 },
        { x: -15.0, y: 0.65, z: -32.82, rotY: 0 },
        { x: -11.0, y: 0.65, z: -36.82, rotY: 0 },
      ],
    },
    ladder: {
      url: './models/expansion/sewers/sewer_ladder.glb',
      role: 'iron',
      list: [
        { x: -28.72, y: -0.35, z: -19.8, rotY: Math.PI / 2 },
        { x: -9.28, y: -0.35, z: -34.2, rotY: -Math.PI / 2 },
      ],
    },
    caged_lamp: {
      url: './models/expansion/sewers/sewer_caged_lamp.glb',
      role: 'lamp',
      list: [
        { x: -20.2, y: 2.1, z: -17.22, rotY: Math.PI },
        { x: -28.72, y: 2.25, z: -18.5, rotY: Math.PI / 2 },
        { x: -27.0, y: 2.15, z: -13.28, rotY: Math.PI },
        { x: -28.72, y: 2.15, z: -27.0, rotY: Math.PI / 2 },
        { x: -15.0, y: 2.15, z: -32.72, rotY: 0 },
        { x: -11.0, y: 2.15, z: -36.72, rotY: 0 },
        { x: -3.0, y: 2.15, z: -32.72, rotY: 0 },
      ],
    },
  };

  // --- QUATERNIUS ULTIMATE MODULAR SCI-FI PACK (4m walls/doors, 2m floors/roofs!) ---
  const scifiFloorTiles: Placement[] = [];
  const scifiRoofTiles: Placement[] = [];
  const addQuadTiles = (cx: number, cz: number, roofY = 4.38) => {
    for (const dx of [-1, 1]) {
      for (const dz of [-1, 1]) {
        scifiFloorTiles.push({ x: cx + dx, y: -0.093, z: cz + dz, rotY: ((dx + dz) === 0 ? 0 : Math.PI / 2) });
        scifiRoofTiles.push({ x: cx + dx, y: roofY, z: cz + dz, rotY: ((dx - dz) === 0 ? 0 : Math.PI) });
      }
    }
  };
  // North Sci-Fi Corridor (+5, +9, +13, +17 at z = -31)
  for (const cx of [5, 9, 13, 17]) addQuadTiles(cx, -31);
  // East Entry Corridor (+19, +23, +27 at z = -19)
  for (const cx of [19, 23, 27]) addQuadTiles(cx, -19);
  // Bio-Containment Chamber (3x3 of 4m bays: 23,27,31 x -23,-27,-31)
  for (const cx of [23, 27, 31]) {
    for (const cz of [-23, -27, -31]) {
      addQuadTiles(cx, cz);
    }
  }

  const scifiLayouts: Record<string, { url: string; list: Placement[] }> = {
    floor_basic: { url: './models/expansion/scifi/sci_floortile_basic2.glb', list: scifiFloorTiles },
    roof_vents: { url: './models/expansion/scifi/sci_rooftile_vents.glb', list: scifiRoofTiles.filter((_, i) => i % 2 === 0) },
    roof_pipes: { url: './models/expansion/scifi/sci_rooftile_pipes1.glb', list: scifiRoofTiles.filter((_, i) => i % 2 === 1) },
    wall_1: {
      url: './models/expansion/scifi/sci_wall_1.glb',
      list: [
        // North corridor N & S walls
        { x: 5, y: 0, z: -33.0, rotY: 0 },
        { x: 13, y: 0, z: -33.0, rotY: 0 },
        { x: 9, y: 0, z: -29.0, rotY: Math.PI },
        { x: 17, y: 0, z: -29.0, rotY: Math.PI },
        // East entry corridor
        { x: 19, y: 0, z: -21.0, rotY: 0 },
        { x: 23, y: 0, z: -17.0, rotY: Math.PI },
        // Chamber walls
        { x: 23, y: 0, z: -33.0, rotY: 0 },
        { x: 31, y: 0, z: -33.0, rotY: 0 },
        { x: 33.0, y: 0, z: -27.0, rotY: -Math.PI / 2 },
        { x: 21.0, y: 0, z: -23.0, rotY: Math.PI / 2 },
        { x: 31.0, y: 0, z: -21.0, rotY: Math.PI },
      ],
    },
    wall_2: {
      url: './models/expansion/scifi/sci_wall_2.glb',
      list: [
        { x: 9, y: 0, z: -33.0, rotY: 0 },
        { x: 5, y: 0, z: -29.0, rotY: Math.PI },
        { x: 19, y: 0, z: -17.0, rotY: Math.PI },
        { x: 27, y: 0, z: -33.0, rotY: 0 },
        { x: 33.0, y: 0, z: -31.0, rotY: -Math.PI / 2 },
        { x: 21.0, y: 0, z: -27.0, rotY: Math.PI / 2 },
        { x: 23.0, y: 0, z: -21.0, rotY: Math.PI },
      ],
    },
    wall_3: {
      url: './models/expansion/scifi/sci_wall_3.glb',
      list: [
        { x: 17, y: 0, z: -33.0, rotY: 0 },
        { x: 13, y: 0, z: -29.0, rotY: Math.PI },
        { x: 23, y: 0, z: -21.0, rotY: 0 },
        { x: 27, y: 0, z: -17.0, rotY: Math.PI },
        { x: 29.0, y: 0, z: -19.0, rotY: -Math.PI / 2 },
        { x: 33.0, y: 0, z: -23.0, rotY: -Math.PI / 2 },
      ],
    },
    door_wall_a: {
      url: './models/expansion/scifi/sci_doordouble_wall_sidea.glb',
      list: [
        // Transition Airlock (x=3.0, z=-31.0 — connects Brick Sewer to Bio-Containment Sector!)
        { x: 3.0, y: 0, z: -31.0, rotY: Math.PI / 2 },
        // Portal E bulkhead inside East Entry Corridor (x=17.4, z=-19.0)
        { x: 17.45, y: 0, z: -19.0, rotY: Math.PI / 2 },
        // Grand Bio-Containment Chamber doorway (x=27.0, z=-21.0)
        { x: 27.0, y: 0, z: -21.0, rotY: Math.PI },
      ],
    },
    door_double_open: {
      // Positioned raised/retracted slightly overhead so doorway reads as an open heavy blast door!
      url: './models/expansion/scifi/sci_door_double.glb',
      list: [
        { x: 3.0, y: 2.65, z: -31.0, rotY: Math.PI / 2, sy: 0.62 },
        { x: 27.0, y: 2.65, z: -21.0, rotY: Math.PI, sy: 0.62 },
      ],
    },
    columns: {
      url: './models/expansion/scifi/sci_column_2.glb',
      list: [
        // Hide every corner seam across Chamber, Airlock & Corridor!
        { x: 21.0, y: 0, z: -21.0, rotY: 0 },
        { x: 33.0, y: 0, z: -21.0, rotY: 0 },
        { x: 21.0, y: 0, z: -33.0, rotY: 0 },
        { x: 33.0, y: 0, z: -33.0, rotY: 0 },
        { x: 21.0, y: 0, z: -29.0, rotY: 0 },
        { x: 25.0, y: 0, z: -21.0, rotY: 0 },
        { x: 29.0, y: 0, z: -21.0, rotY: 0 },
        { x: 3.0, y: 0, z: -29.0, rotY: 0 },
        { x: 3.0, y: 0, z: -33.0, rotY: 0 },
        { x: 19.0, y: 0, z: -33.0, rotY: 0 },
        { x: 19.0, y: 0, z: -29.0, rotY: 0 },
      ],
    },
    pipes_long: {
      url: './models/expansion/scifi/sci_details_pipes_long.glb',
      list: [
        { x: 7.0, y: 2.3, z: -32.72, rotY: 0 },
        { x: 15.0, y: 2.3, z: -29.28, rotY: Math.PI },
        { x: 21.0, y: 2.3, z: -17.28, rotY: Math.PI },
        { x: 32.72, y: 2.3, z: -27.0, rotY: -Math.PI / 2 },
      ],
    },
    props_pod: {
      url: './models/expansion/scifi/sci_props_pod.glb',
      list: [{ x: 27.0, y: 0, z: -27.0, rotY: 0, sx: 1.08, sy: 1.08, sz: 1.08 }],
    },
    props_capsule: {
      url: './models/expansion/scifi/sci_props_capsule.glb',
      list: [
        { x: 31.6, y: 0, z: -31.6, rotY: -Math.PI * 0.75 },
        { x: 31.6, y: 0, z: -22.4, rotY: -Math.PI * 0.25 },
      ],
    },
    props_vessel_tall: {
      url: './models/expansion/scifi/sci_props_vessel_tall.glb',
      list: [
        { x: 25.4, y: 0, z: -27.9, rotY: 0 },
        { x: 28.6, y: 0, z: -26.1, rotY: 1.2 },
        { x: 22.3, y: 0, z: -22.2, rotY: 0.4 },
      ],
    },
    props_computer: {
      url: './models/expansion/scifi/sci_props_computer.glb',
      list: [
        { x: 13.0, y: 0, z: -32.45, rotY: 0 },
        { x: 28.45, y: 0, z: -17.7, rotY: Math.PI },
        { x: 22.0, y: 0, z: -24.5, rotY: Math.PI / 2 },
      ],
    },
    props_container: {
      url: './models/expansion/scifi/sci_props_containerfull.glb',
      list: [
        { x: 22.4, y: 0, z: -22.4, rotY: Math.PI * 0.25 },
        { x: 23.6, y: 0, z: -32.0, rotY: 0.08 },
      ],
    },
    props_crate: {
      url: './models/expansion/scifi/sci_props_crate.glb',
      list: [
        { x: 31.9, y: 0, z: -28.0, rotY: 0.3 },
        { x: 31.9, y: 0.8, z: -28.0, rotY: -0.2 },
        { x: 21.8, y: 0, z: -21.8, rotY: 0.5 },
      ],
    },
  };

  // 7) P2-deferred bounded-concurrency (4) GLB streaming — keeps initial playable transfer small!
  // Structural collision shells, decals, water, and pathfinding are already active on frame 1.
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);

  // Compact warm-amber bulbs tucked cleanly inside every caged sewer lamp (replaces solid amber cube!)
  const bulbGeo = trackGeo(new THREE.SphereGeometry(0.085, 8, 6));
  const lampList = sewerLayouts.caged_lamp.list;
  const bulbInst = new THREE.InstancedMesh(bulbGeo, sewerLampEmissive, lampList.length);
  bulbInst.userData.nzNoBatch = true;
  for (let i = 0; i < lampList.length; i++) {
    const lp = lampList[i];
    dummy.position.set(
      lp.x + Math.sin(lp.rotY) * 0.22,
      lp.y - 0.04,
      lp.z + Math.cos(lp.rotY) * 0.22
    );
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    bulbInst.setMatrixAt(i, dummy.matrix);
  }
  bulbInst.instanceMatrix.needsUpdate = true;
  bulbInst.computeBoundingSphere();
  bulbInst.frustumCulled = true;
  sewerGroup.add(bulbInst);

  const taskFactories: (() => Promise<void>)[] = [];
  for (const [key, entry] of Object.entries(sewerLayouts)) {
    taskFactories.push(
      () =>
        new Promise<void>((resolve) => {
          if (disposed) { resolve(); return; }
          loader.load(
            entry.url,
            (gltf) => {
              if (disposed) { resolve(); return; }
              spawnInstanced(
                sewerGroup,
                gltf.scene,
                entry.list,
                (orig) => mapSewerMat(orig, entry.role),
                2.2,
                true
              );
              sewerCount += entry.list.length;
              resolve();
            },
            undefined,
            () => {
              failed.push(`${key}:${entry.url}`);
              resolve();
            }
          );
        })
    );
  }

  for (const [key, entry] of Object.entries(scifiLayouts)) {
    taskFactories.push(
      () =>
        new Promise<void>((resolve) => {
          if (disposed) { resolve(); return; }
          loader.load(
            entry.url,
            (gltf) => {
              if (disposed) { resolve(); return; }
              spawnInstanced(
                scifiGroup,
                gltf.scene,
                entry.list,
                (orig, meshName) => mapSciFiMat(orig, meshName, key),
                2.6,
                true
              );
              scifiCount += entry.list.length;
              resolve();
            },
            undefined,
            () => {
              failed.push(`${key}:${entry.url}`);
              resolve();
            }
          );
        })
    );
  }

  void assetLibrary.waitForP0().then(async () => {
    if (disposed) return;
    let idx = 0;
    const workers = Array.from({ length: Math.min(4, taskFactories.length) }, async () => {
      while (idx < taskFactories.length) {
        if (disposed) return;
        const fn = taskFactories[idx++];
        await fn();
      }
    });
    await Promise.all(workers);
    if (disposed) return;
    syncMaps();
    loaded = true;
  });

  // Exact conservative 2D portal sightline test from inside Loading Bay 04 (pz > -6.6)
  // through an open blast door (z = -7, x in [dx1, dx2]) onto a Switchyard portal (x = portalX, z in [pz1, pz2]).
  const bayCanSeePortal = (
    px: number,
    pz: number,
    dx1: number,
    dx2: number,
    portalX: number,
    pz1: number,
    pz2: number
  ): boolean => {
    const dz = -7.0 - pz;
    if (dz >= -0.05) return true; // right on doorway threshold: keep visible
    const tx = portalX - px;
    let zMin = Infinity;
    let zMax = -Infinity;
    for (const dx of [dx1, dx2]) {
      const denom = dx - px;
      if (Math.abs(denom) < 1e-4) continue;
      // Only rays going outward toward portalX's side matter
      if ((tx < 0 && denom >= 0) || (tx > 0 && denom <= 0)) continue;
      const t = tx / denom;
      if (t <= 1.0) continue;
      const zHit = pz + dz * t;
      if (zHit < zMin) zMin = zHit;
      if (zHit > zMax) zMax = zHit;
    }
    if (zMin === Infinity) return false;
    return zMax >= pz1 && zMin <= pz2;
  };

  // Subtle living horror update + zero-pop portal visibility culling between Bay 04 & opposite wings
  const update = (
    worldTime: number,
    powerOn: boolean,
    blackout: number,
    px?: number,
    pz?: number,
    westDoorOpen = true,
    eastDoorOpen = true
  ) => {
    if (worldTime - lastSyncTime > 1.2) {
      lastSyncTime = worldTime;
      syncMaps();
    }
    if (px !== undefined && pz !== undefined) {
      let hideSewer = false;
      let hideScifi = false;
      if (pz > -6.6) {
        // Inside Loading Bay 04: both expansion wings are 100% occluded unless an open blast door
        // yields a valid diagonal sightline onto Portal W (-17, -21..-17) or Portal E (+17, -21..-17).
        const seesWest =
          (westDoorOpen && bayCanSeePortal(px, pz, -7.4, -2.6, -17.0, -20.9, -17.1)) ||
          (eastDoorOpen && bayCanSeePortal(px, pz, 2.6, 7.4, -17.0, -20.9, -17.1));
        const seesEast =
          (westDoorOpen && bayCanSeePortal(px, pz, -7.4, -2.6, 17.0, -20.9, -17.1)) ||
          (eastDoorOpen && bayCanSeePortal(px, pz, 2.6, 7.4, 17.0, -20.9, -17.1));
        hideSewer = !seesWest;
        hideScifi = !seesEast;
      } else {
        // Deep inside west sewers: Sci-Fi east wing is 100% behind Switchyard & Boxcar
        hideScifi = px < -18.5 && pz > -27.2;
        // Deep inside east sector: West sewer wing is 100% behind Switchyard & Boxcar
        hideSewer = px > 18.5 && pz > -27.2;
      }
      scifiGroup.visible = !hideScifi;
      sewerGroup.visible = !hideSewer;
      podCore.visible = !hideScifi;
      specGroup.visible = !hideScifi;
    }
    const powerScale = blackout > 0.2 ? 0.18 : powerOn ? 1.0 : 0.45;
    const pulse = 0.34 + 0.14 * Math.sin(worldTime * 2.1);
    podCoreMat.opacity = pulse * (0.55 + 0.45 * powerScale);
    const bioFlicker = Math.sin(worldTime * 19.3) * Math.sin(worldTime * 7.1) > 0.92 ? 0.25 : 1.0;
    if (blackout > 0.2) {
      sciLightMat.color.setHex(0x6b1818).multiplyScalar(bioFlicker);
    } else if (powerOn) {
      sciLightMat.color.setHex(0x5ec6bc).multiplyScalar(bioFlicker);
    } else {
      sciLightMat.color.setHex(0x3b6e6a).multiplyScalar(bioFlicker);
    }
    sewerLampEmissive.color.setHex(0xe8a458).multiplyScalar(0.75 + 0.25 * Math.sin(worldTime * 4.3));
    sewerWaterMat.emissiveIntensity = 0.28 + 0.14 * Math.sin(worldTime * 1.4);
    specGroup.position.y = 1.75 + Math.sin(worldTime * 0.9) * 0.08;
    specGroup.rotation.y = worldTime * 0.16;
  };

  return {
    group,
    getDiagnostics: () => ({
      loaded,
      failed: [...failed],
      instanceBatches,
      totalInstances,
      sewerCount,
      scifiCount,
    }),
    getWingVisibility: () => ({
      sewerVisible: sewerGroup.visible,
      scifiVisible: scifiGroup.visible,
    }),
    update,
    dispose: () => {
      disposed = true;
    },
  };
}
