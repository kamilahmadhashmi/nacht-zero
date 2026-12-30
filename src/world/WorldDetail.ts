import * as THREE from 'three';
import { MeshoptDecoder } from 'meshoptimizer';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { bindHeightFogToObject } from '../render/HeightFogShader';
import { assetLibrary } from '../game/AssetLibrary';
import type { AABB } from '../game/types';
import type { MapBlueprint } from './MapData';
import type { TextureFactory } from './TextureFactory';

/**
 * Re-computes Box-Projected UVs in real-world meters on any `BoxGeometry`
 * so shared PBR materials tile uniformly across wide walls, narrow lintels,
 * floors, and pillars without stretching or pixelation.
 */
export function applyWorldBoxUVs(
  geo: THREE.BoxGeometry,
  w: number,
  h: number,
  d: number,
  tileMeters = 3.0
): THREE.BoxGeometry {
  const uv = geo.attributes.uv;
  const norm = geo.attributes.normal;
  const pos = geo.attributes.position;
  if (!uv || !norm || !pos) return geo;

  for (let i = 0; i < pos.count; i++) {
    const nx = Math.abs(norm.getX(i));
    const ny = Math.abs(norm.getY(i));
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);

    if (nx > 0.5) {
      uv.setXY(i, (z + d * 0.5) / tileMeters, (y + h * 0.5) / tileMeters);
    } else if (ny > 0.5) {
      uv.setXY(i, (x + w * 0.5) / tileMeters, (z + d * 0.5) / tileMeters);
    } else {
      uv.setXY(i, (x + w * 0.5) / tileMeters, (y + h * 0.5) / tileMeters);
    }
  }
  uv.needsUpdate = true;
  return geo;
}

/**
 * Re-computes world-scaled UVs on a flat `PlaneGeometry` rotated onto XZ floor/ceiling.
 */
export function applyWorldPlaneUVs(
  geo: THREE.PlaneGeometry,
  w: number,
  d: number,
  tileMeters = 3.4
): THREE.PlaneGeometry {
  const uv = geo.attributes.uv;
  if (!uv) return geo;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, (uv.getX(i) * w) / tileMeters, (uv.getY(i) * d) / tileMeters);
  }
  uv.needsUpdate = true;
  return geo;
}

export interface LivingWorldParticles {
  burstMuzzleSmoke(pos: THREE.Vector3): void;
  burstSparks(pos: THREE.Vector3, normal: THREE.Vector3, color?: number, count?: number): void;
}

export interface WorldDetailHandles {
  update: (
    dt: number,
    worldTime: number,
    powerOn: boolean,
    fogBlend: number,
    powerDip: number,
    particles: LivingWorldParticles | null,
    enableFx: boolean,
    blackout?: number,
    chainImpulse?: number,
    curtainGust?: number,
    playerX?: number,
    playerZ?: number,
    anyYardDoorOpen?: boolean
  ) => void;
  dispose: () => void;
}

interface PropPlacement {
  url: string;
  targetHeight: number;
  x: number;
  y: number;
  z: number;
  rotY: number;
  rotX?: number;
  rotZ?: number;
  scale?: number;
  castShadow?: boolean;
  /** Optional collision box added strictly only for floor props outside kiting lanes */
  solidRadius?: number;
  solidHeight?: number;
}

/**
 * Builds rich, integrated-GPU-friendly architectural storytelling on top of Ashen Depot:
 * - Instanced concrete baseboards, lower grime curbing & corner steel guards
 * - Riveted industrial H-beam columns with concrete plinths, hazard wraps & cross-braces
 * - Overhead steel trusses, galvanized HVAC ducting, conduit pipes & sagging power cables
 * - Caged fluorescent tubes + downward volumetric light washes
 * - Detailed steel door jambs, lintels & pulsing crimson emergency bulkhead beacons
 * - Weathered green-rusted rail freight boxcar on twin steel rails & timber sleepers
 * - Distant abandoned industrial skyline silhouettes against the moonlit fog
 * - Glossy wet rainwater puddles, blood drag trails, oil stains & wall water-leak streaks
 * - Async-loaded CC0 Poly Haven photoscanned industrial GLB props (meshopt + 512px WebP)
 */
export function buildWorldDetail(
  root: THREE.Group,
  blueprint: MapBlueprint,
  tex: TextureFactory,
  enableHighDetail: boolean,
  staticColliders: AABB[],
  bulletMeshes: THREE.Object3D[],
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  trackMat: <T extends THREE.Material>(m: T) => T,
  trackTex: <T extends THREE.Texture>(t: T) => T
): WorldDetailHandles {
  let disposed = false;
  const dummy = new THREE.Object3D();

  // Shared industrial detail materials (reused across all instanced trim)
  const darkIronMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x26292d,
      roughness: 0.56,
      metalness: 0.78,
      envMapIntensity: 0.65,
    })
  );
  const grimePlinthMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1e2022,
      roughness: 0.94,
      metalness: 0.06,
    })
  );
  const ductMetalMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x4c545b,
      roughness: 0.48,
      metalness: 0.72,
      envMapIntensity: 0.62,
    })
  );
  const beaconRedMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xef4444,
    })
  );
  const beaconAmberMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
    })
  );
  const fluorMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xcbe4f5,
    })
  );
  const aviationRedMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xff2b2b,
      fog: false,
    })
  );

  // Track animated environmental objects for living-world `update()` (zero per-frame heap allocs!)
  const swayingCables: { mesh: THREE.Object3D; phase: number }[] = [];
  const swayingChains: { mesh: THREE.Object3D; phase: number }[] = [];
  const curtainMeshes: { mesh: THREE.Object3D; baseRotZ: number; baseRotX: number; phase: number }[] = [];
  const fluorWashMats: THREE.MeshBasicMaterial[] = [];
  const aviationBeacons: THREE.Mesh[] = [];
  const dropData: { x: number; z: number; y: number; speed: number; topY: number }[] = [];
  let dropInst: THREE.InstancedMesh | null = null;
  let nextSteamAt = 2.6;
  let nextSparkAt = 4.2;
  const _fxPos = new THREE.Vector3();
  const _fxNorm = new THREE.Vector3(0, 0, 1);

  let crtLight: THREE.PointLight | null = null;
  let crtScreenMat: THREE.MeshBasicMaterial | null = null;
  let emergencyBeaconPivot: THREE.Group | null = null;
  let emergencyBeaconLight: THREE.PointLight | null = null;
  let emergencyConeMat: THREE.MeshBasicMaterial | null = null;
  let emergencyGlowMat: THREE.MeshBasicMaterial | null = null;
  const smokePlumes: { mesh: THREE.Mesh; baseY: number; phase: number }[] = [];

  // 1) CONCRETE BASEBOARD CURBING & WALL PILASTER RIBS (1 draw call each!)
  const trimEntries: { x: number; y: number; z: number; sx: number; sy: number; sz: number }[] = [];
  for (const w of blueprint.walls) {
    if (w.h < 2.2 || (w.w < 2.2 && w.d < 2.2)) continue;
    // Skip central freight boxcar — it gets full custom railcar geometry below
    if (Math.abs(w.z + 15.2) < 0.2 && w.w > 6) continue;
    const alongX = w.w >= w.d;
    const len = alongX ? w.w : w.d;
    const thick = (alongX ? w.d : w.w) + 0.14;
    trimEntries.push({
      x: w.x,
      y: 0.16,
      z: w.z,
      sx: alongX ? len : thick,
      sy: 0.32,
      sz: alongX ? thick : len,
    });
    // Mid-wall industrial dado rail / steel rub bar inside Loading Bay 04
    if (w.z > -7.5 && w.h > 4.5) {
      trimEntries.push({
        x: w.x,
        y: 1.18,
        z: w.z,
        sx: alongX ? len : thick - 0.04,
        sy: 0.07,
        sz: alongX ? thick - 0.04 : len,
      });
    }
  }
  if (trimEntries.length > 0) {
    const unitBox = trackGeo(new THREE.BoxGeometry(1, 1, 1));
    const trimInst = new THREE.InstancedMesh(unitBox, grimePlinthMat, trimEntries.length);
    trimInst.receiveShadow = true;
    trimEntries.forEach((e, i) => {
      dummy.position.set(e.x, e.y, e.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(e.sx, e.sy, e.sz);
      dummy.updateMatrix();
      trimInst.setMatrixAt(i, dummy.matrix);
    });
    trimInst.instanceMatrix.needsUpdate = true;
    root.add(trimInst);
  }

  // 2) HEAVY RIVETED INDUSTRIAL H-BEAM COLUMNS (replaces bare square steel pillars!)
  const columnCoords = [
    { x: -4.8, z: 2.2 },
    { x: 4.8, z: 2.2 },
  ];
  const plinthGeo = trackGeo(applyWorldBoxUVs(new THREE.BoxGeometry(1.78, 0.42, 1.78), 1.78, 0.42, 1.78, 2.2));
  const collarGeo = trackGeo(new THREE.BoxGeometry(1.62, 0.36, 1.62));
  const flangeGeo = trackGeo(new THREE.BoxGeometry(1.6, 5.4, 0.16));
  const cornerGeo = trackGeo(new THREE.BoxGeometry(0.14, 5.4, 0.14));
  const braceGeo = trackGeo(new THREE.BoxGeometry(0.14, 0.14, 2.2));
  const capGeo = trackGeo(new THREE.BoxGeometry(1.78, 0.24, 1.78));
  const pipeVertGeo = trackGeo(new THREE.CylinderGeometry(0.055, 0.055, 5.2, 8));

  for (const col of columnCoords) {
    const cg = new THREE.Group();
    cg.position.set(col.x, 0, col.z);

    const plinth = new THREE.Mesh(plinthGeo, tex.darkConcreteWall);
    plinth.position.y = 0.21;
    plinth.receiveShadow = true;
    cg.add(plinth);

    const hazardWrap = new THREE.Mesh(collarGeo, tex.hazardMat);
    hazardWrap.position.y = 0.62;
    cg.add(hazardWrap);

    const cap = new THREE.Mesh(capGeo, darkIronMat);
    cap.position.y = 5.22;
    cg.add(cap);

    // Thick I-beam flanges & bolted corner angle-iron guards
    for (const sz of [-0.76, 0.76]) {
      const f = new THREE.Mesh(flangeGeo, darkIronMat);
      f.position.set(0, 2.7, sz);
      cg.add(f);
    }
    for (const sx of [-0.74, 0.74]) {
      for (const sz of [-0.74, 0.74]) {
        const angle = new THREE.Mesh(cornerGeo, tex.rustyMetal);
        angle.position.set(sx, 2.7, sz);
        cg.add(angle);
      }
    }
    // Overhead steel gusset knee-braces tying columns cleanly into ceiling beams
    for (const dir of [-1, 1]) {
      const b = new THREE.Mesh(braceGeo, darkIronMat);
      b.position.set(0, 4.72, dir * 1.12);
      b.rotation.x = dir * 0.62;
      cg.add(b);
    }
    // Vertical rusted conduit pipe running down inner face toward floor
    const side = col.x < 0 ? 0.84 : -0.84;
    const conduit = new THREE.Mesh(pipeVertGeo, tex.rustyMetal);
    conduit.position.set(side, 2.6, 0.24);
    cg.add(conduit);

    root.add(cg);
  }

  // 3) HEAVY STEEL DOOR SURROUNDS, WARNING BEACONS & WINDOW FRAMES
  const jambGeo = trackGeo(new THREE.BoxGeometry(0.28, 3.6, 0.92));
  const lintelGeo = trackGeo(new THREE.BoxGeometry(5.2, 0.34, 0.98));
  const beaconBoxGeo = trackGeo(new THREE.BoxGeometry(0.28, 0.18, 0.22));
  for (const d of blueprint.doors) {
    const dg = new THREE.Group();
    dg.position.set(d.x, 0, d.z);
    for (const side of [-1, 1]) {
      const jamb = new THREE.Mesh(jambGeo, darkIronMat);
      jamb.position.set(side * (d.width / 2 - 0.08), d.height / 2 + 0.05, 0);
      dg.add(jamb);
    }
    const lintel = new THREE.Mesh(lintelGeo, darkIronMat);
    lintel.position.set(0, d.height + 0.08, 0);
    dg.add(lintel);

    // Subtle red emergency bulkhead warning lamp above locked sector gates
    const bHousing = new THREE.Mesh(beaconBoxGeo, darkIronMat);
    bHousing.position.set(d.width / 2 - 0.35, d.height + 0.32, 0.44);
    dg.add(bHousing);
    const bGlow = new THREE.Mesh(beaconBoxGeo, d.kind === 'blast' ? beaconRedMat : beaconAmberMat);
    bGlow.scale.set(0.75, 0.65, 0.5);
    bGlow.position.set(d.width / 2 - 0.35, d.height + 0.32, 0.52);
    dg.add(bGlow);
    root.add(dg);
  }

  // Industrial steel window frames, concrete sills & rusted vertical security mullions
  for (const win of blueprint.windows) {
    const wg = new THREE.Group();
    const rotY = Math.atan2(win.dirX, win.dirZ);
    wg.position.set(win.x, 0, win.z);
    wg.rotation.y = rotY;

    const sill = new THREE.Mesh(
      trackGeo(applyWorldBoxUVs(new THREE.BoxGeometry(win.width + 0.55, 0.16, 0.96), win.width + 0.55, 0.16, 0.96, 2.5)),
      tex.darkConcreteWall
    );
    sill.position.set(0, 1.02, 0);
    wg.add(sill);

    const head = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(win.width + 0.55, 0.2, 0.94)), darkIronMat);
    head.position.set(0, 3.05, 0);
    wg.add(head);

    const sideFrameGeo = trackGeo(new THREE.BoxGeometry(0.18, 2.15, 0.92));
    for (const s of [-1, 1]) {
      const sf = new THREE.Mesh(sideFrameGeo, darkIronMat);
      sf.position.set(s * (win.width / 2 + 0.08), 2.02, 0);
      wg.add(sf);
    }
    // Thin vertical iron security bars recessed slightly behind wood planks
    const barGeo = trackGeo(new THREE.CylinderGeometry(0.025, 0.025, 2.05, 6));
    for (let b = -1; b <= 1; b++) {
      const bar = new THREE.Mesh(barGeo, tex.rustyMetal);
      bar.position.set(b * (win.width * 0.27), 2.02, -0.26);
      wg.add(bar);
    }
    root.add(wg);
  }

  // 4) INDUSTRIAL OVERHEAD CEILING STRUCTURE (Loading Bay 04 — kills pitch-black void!)
  const bayFloor = blueprint.floors[0];
  if (bayFloor && bayFloor.hasCeiling) {
    const cy = bayFloor.ceilingY ?? 5.4;
    const cg = new THREE.Group();

    // Longitudinal I-beams connecting columns and walls
    const longBeamGeo = trackGeo(new THREE.BoxGeometry(0.28, 0.34, bayFloor.d));
    for (const lx of [-4.8, 4.8]) {
      const lb = new THREE.Mesh(longBeamGeo, darkIronMat);
      lb.position.set(lx, cy - 0.18, bayFloor.z);
      cg.add(lb);
    }

    // Center galvanized HVAC ventilation duct + vent register grates
    const hvacGeo = trackGeo(new THREE.BoxGeometry(1.1, 0.56, bayFloor.d - 1.2));
    const hvac = new THREE.Mesh(hvacGeo, ductMetalMat);
    hvac.position.set(0, cy - 0.34, bayFloor.z);
    cg.add(hvac);

    const strapGeo = trackGeo(new THREE.BoxGeometry(1.22, 0.62, 0.09));
    for (let sz = -5.5; sz <= 9.5; sz += 3.0) {
      const st = new THREE.Mesh(strapGeo, darkIronMat);
      st.position.set(0, cy - 0.34, sz);
      cg.add(st);
    }

    // Twin overhead conduit pipe runs flanking the central aisle
    const pipeRunGeo = trackGeo(new THREE.CylinderGeometry(0.06, 0.06, bayFloor.d - 0.6, 8));
    for (const px of [-8.2, -7.85, 7.85, 8.2]) {
      const pipe = new THREE.Mesh(pipeRunGeo, tex.rustyMetal);
      pipe.rotation.x = Math.PI / 2;
      pipe.position.set(px, cy - 0.58, bayFloor.z);
      cg.add(pipe);
    }

    // Caged industrial fluorescent trough fixtures suspended by drop rods (no floating white sticks!)
    const tubeGeo = trackGeo(new THREE.BoxGeometry(0.11, 0.045, 1.48));
    const housingGeo = trackGeo(new THREE.BoxGeometry(0.42, 0.14, 1.68));
    const endCapGeo = trackGeo(new THREE.BoxGeometry(0.44, 0.18, 0.06));
    const dropRodGeo = trackGeo(new THREE.CylinderGeometry(0.018, 0.018, 0.42, 6));
    const washGrad = document.createElement('canvas');
    washGrad.width = 128;
    washGrad.height = 128;
    const wgCtx = washGrad.getContext('2d')!;
    const wgImg = wgCtx.createImageData(128, 128);
    for (let y = 0; y < 128; y++) {
      const v = y / 127;
      const vFade = Math.pow(1 - v, 1.85);
      for (let x = 0; x < 128; x++) {
        const u = Math.abs((x / 127) * 2 - 1);
        const hFade = Math.max(0, 1 - u * u);
        const a = Math.round(vFade * hFade * hFade * 155);
        const idx = (y * 128 + x) * 4;
        wgImg.data[idx] = 185;
        wgImg.data[idx + 1] = 220;
        wgImg.data[idx + 2] = 250;
        wgImg.data[idx + 3] = a;
      }
    }
    wgCtx.putImageData(wgImg, 0, 0);
    const washTex = trackTex(new THREE.CanvasTexture(washGrad));
    washTex.colorSpace = THREE.SRGBColorSpace;
    const washGeo = trackGeo(new THREE.PlaneGeometry(1.9, 3.8));

    // Steel truss diagonals bridging across the ceiling bay so roof reads as real heavy ironwork
    const chordGeo = trackGeo(new THREE.BoxGeometry(22.0, 0.14, 0.16));
    const strutGeo = trackGeo(new THREE.BoxGeometry(0.09, 0.92, 0.09));
    for (const tz of [-2.2, 2.2, 6.6]) {
      const chord = new THREE.Mesh(chordGeo, tex.rustyMetal);
      chord.position.set(0, cy - 0.84, tz);
      cg.add(chord);
      for (let sx = -9.0; sx <= 9.0; sx += 3.0) {
        const st = new THREE.Mesh(strutGeo, darkIronMat);
        st.position.set(sx, cy - 0.44, tz);
        st.rotation.z = sx % 6 === 0 ? 0.52 : -0.52;
        cg.add(st);
      }
    }

    const fluorSpots = [
      { x: -4.8, z: 6.2 },
      { x: 4.8, z: 6.2 },
      { x: -4.8, z: -2.6 },
      { x: 4.8, z: -2.6 },
    ];
    const sharedWashMat = enableHighDetail
      ? trackMat(
          new THREE.MeshBasicMaterial({
            map: washTex,
            color: 0xaad4f5,
            transparent: true,
            opacity: 0.06,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
            side: THREE.DoubleSide,
          })
        )
      : null;
    if (sharedWashMat) fluorWashMats.push(sharedWashMat);
    for (const fs of fluorSpots) {
      const h = new THREE.Mesh(housingGeo, darkIronMat);
      h.position.set(fs.x, cy - 0.42, fs.z);
      cg.add(h);
      for (const ez of [-0.84, 0.84]) {
        const cap = new THREE.Mesh(endCapGeo, tex.rustyMetal);
        cap.position.set(fs.x, cy - 0.42, fs.z + ez);
        cg.add(cap);
        const dr = new THREE.Mesh(dropRodGeo, darkIronMat);
        dr.position.set(fs.x, cy - 0.19, fs.z + ez * 0.72);
        cg.add(dr);
      }
      const t = new THREE.Mesh(tubeGeo, fluorMat);
      t.position.set(fs.x, cy - 0.5, fs.z);
      cg.add(t);
      if (sharedWashMat) {
        for (const ry of [0, Math.PI / 2]) {
          const wp = new THREE.Mesh(washGeo, sharedWashMat);
          wp.position.set(fs.x, cy - 2.35, fs.z);
          wp.rotation.y = ry;
          cg.add(wp);
        }
      }
    }

    // Sagging catenary power cables sweeping between pillars and walls (subtly sway in draft!)
    if (enableHighDetail) {
      const cableCurves = [
        [new THREE.Vector3(-10.8, 4.35, -2.5), new THREE.Vector3(-7.6, 3.65, -0.2), new THREE.Vector3(-4.8, 4.28, 2.2)],
        [new THREE.Vector3(10.8, 4.35, -2.5), new THREE.Vector3(7.6, 3.72, -0.1), new THREE.Vector3(4.8, 4.28, 2.2)],
        [new THREE.Vector3(-4.8, 4.5, 2.2), new THREE.Vector3(0, 4.05, 4.4), new THREE.Vector3(4.8, 4.5, 2.2)],
        [new THREE.Vector3(-4.8, 4.35, 2.2), new THREE.Vector3(-4.8, 3.75, -2.4), new THREE.Vector3(-4.8, 4.25, -6.7)],
        [new THREE.Vector3(4.8, 4.35, 2.2), new THREE.Vector3(4.8, 3.7, -2.4), new THREE.Vector3(4.8, 4.25, -6.7)],
      ];
      cableCurves.forEach((pts, idx) => {
        const curve = new THREE.QuadraticBezierCurve3(pts[0], pts[1], pts[2]);
        const cGeo = trackGeo(new THREE.TubeGeometry(curve, 12, 0.024, 5, false));
        const cable = new THREE.Mesh(cGeo, darkIronMat);
        cable.userData.nzNoBatch = true;
        cg.add(cable);
        swayingCables.push({ mesh: cable, phase: idx * 1.4 });
      });
    }

    // Instanced rainwater ceiling drips landing on Loading Bay puddles (1 draw call!)
    if (enableHighDetail) {
      const dropSpots = [
        { x: -2.7, z: 0.8 },
        { x: 6.9, z: 1.8 },
        { x: -2.9, z: -3.9 },
      ];
      const dropGeo = trackGeo(new THREE.BoxGeometry(0.0045, 0.15, 0.0045));
      const dropMat = trackMat(
        new THREE.MeshBasicMaterial({
          color: 0x8ea9bf,
          transparent: true,
          opacity: 0.2,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      const count = 16;
      dropInst = new THREE.InstancedMesh(dropGeo, dropMat, count);
      dropInst.frustumCulled = false;
      for (let i = 0; i < count; i++) {
        const s = dropSpots[i % dropSpots.length];
        dropData.push({
          x: s.x + ((i * 37) % 10 - 5) * 0.16,
          z: s.z + ((i * 53) % 10 - 5) * 0.14,
          y: 0.5 + (i / count) * (cy - 0.8),
          speed: 6.2 + (i % 4) * 0.9,
          topY: cy - 0.4,
        });
      }
      root.add(dropInst);
    }

    root.add(cg);
  }

  // 4b) QUARANTINE / WAYFINDING FLOOR & WALL STENCILS (zero external downloads!)
  buildIndustrialStencils(root, trackGeo, trackMat, trackTex);

  // 4c) SWITCHYARD FLOODLIGHT MASTS & OVERHEAD BOXCAR GANTRY CRANE
  buildSwitchyardStructure(root, tex, darkIronMat, fluorMat, trackGeo);

  // 5) DETAILED DERAILED FREIGHT BOXCAR & RAILWAY TRACKS (Ashen Switchyard centerpiece!)
  buildFreightBoxcar(root, tex, darkIronMat, beaconRedMat, trackGeo, trackMat);

  // 6) DISTANT INDUSTRIAL SKYLINE SILHOUETTES + BLINKING AVIATION WARNING BEACONS
  const silhouetteMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x05080d,
    })
  );
  const skylineSpecs = [
    // Pushed cleanly outside the expanded underground perimeter (bounds x:-32..36, z:-38..20)
    // so zero silhouette boxes ever intersect the Sewers, Cistern, North Sump, or Bio-Containment Sector!
    { x: -34, z: -48, w: 14, h: 16, d: 6 },
    { x: -10, z: -50, w: 18, h: 12, d: 8 },
    { x: 14, z: -48, w: 14, h: 19, d: 7 },
    { x: 34, z: -46, w: 12, h: 14, d: 6 },
    { x: -42, z: -14, w: 6, h: 14, d: 22 },
    { x: 44, z: -16, w: 6, h: 12, d: 24 },
  ];
  for (const s of skylineSpecs) {
    const b = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(s.w, s.h, s.d)), silhouetteMat);
    b.position.set(s.x, s.h / 2 - 0.2, s.z);
    root.add(b);
  }
  // Broken industrial smokestacks + haunting red obstruction beacons visible in night fog
  const avBeaconGeo = trackGeo(new THREE.SphereGeometry(0.42, 8, 8));
  for (const st of [{ x: -16, z: -48, h: 24 }, { x: 18, z: -47, h: 27 }]) {
    const stack = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.1, 1.8, st.h, 8)), silhouetteMat);
    stack.position.set(st.x, st.h / 2 - 0.2, st.z);
    root.add(stack);
    const beacon = new THREE.Mesh(avBeaconGeo, aviationRedMat);
    beacon.userData.nzNoBatch = true;
    beacon.position.set(st.x, st.h + 0.1, st.z);
    root.add(beacon);
    aviationBeacons.push(beacon);
  }

  // 7) WET RAINWATER PUDDLES, BLOOD TRAILS, OIL SPILLS & WALL LEAK STREAKS
  buildDecalsAndPuddles(root, trackGeo, trackMat, trackTex);

  // 7b) PROJECT NIGHT TERROR: Quarantine graffiti, tally marks & dried blood smears
  buildHorrorGraffiti(root, trackGeo, trackMat, trackTex);

  // 7c) Damaged CRT security monitor desk casting cold phosphor light onto wet brick
  const crtHandles = buildSecurityTerminal(root, darkIronMat, trackGeo, trackMat, trackTex);
  crtLight = crtHandles.light;
  crtScreenMat = crtHandles.screenMat;

  // 7d) Compact riveted industrial emergency bulkhead strobe (activates in blackout & Round 5!)
  const beaconHandles = buildEmergencyLockdownBeacon(root, darkIronMat, trackGeo, trackMat);
  emergencyBeaconPivot = beaconHandles.pivot;
  emergencyBeaconPivot.userData.nzNoBatch = true;
  emergencyBeaconLight = beaconHandles.light;
  emergencyConeMat = beaconHandles.coneMat;
  emergencyGlowMat = beaconHandles.glowMat;

  // 7e) Swaying hanging steel chains (InstancedMesh!) + distant perimeter fence & smoke columns
  buildHangingChains(root, darkIronMat, swayingChains, trackGeo);
  buildOuterHorrorHorizon(root, darkIronMat, smokePlumes, trackGeo, trackMat, trackTex);

  // 7f) OPERATION BLACK VEIL: Quarantine Ward, Admin/Dispatch Block, Evacuation Checkpoint,
  //     Maintenance Tunnel pipes & Central Containment Chamber lintel!
  buildBlackVeilZones(root, tex, darkIronMat, fluorMat, trackGeo, trackMat, trackTex);

  // 8) ASYNC CC0 POLY HAVEN INDUSTRIAL HORROR PROPS (room-split, InstancedMesh batched, P0-gated!)
  const bayPropsGroup = new THREE.Group();
  bayPropsGroup.name = 'nz_bay_props';
  bayPropsGroup.userData.nzNoBatch = true;
  const yardPropsGroup = new THREE.Group();
  yardPropsGroup.name = 'nz_yard_props';
  yardPropsGroup.userData.nzNoBatch = true;
  root.add(bayPropsGroup, yardPropsGroup);

  if (enableHighDetail) {
    loadAndPlaceProps(bayPropsGroup, yardPropsGroup, staticColliders, bulletMeshes, () => disposed, curtainMeshes);
  }

  return {
    update: (
      dt,
      worldTime,
      powerOn,
      fogBlend,
      powerDip,
      particles,
      enableFx,
      blackout = 0,
      chainImpulse = 0,
      curtainGust = 0,
      playerX,
      playerZ,
      anyYardDoorOpen = false
    ) => {
      if (disposed) return;

      // Conservative zero-pop portal visibility culling for async props:
      // - Solid brick North Divider separates Bay 04 (z > -6.6) from Switchyard (z < -7.2) with zero windows.
      // - Expansion wings (Sewers, North Tunnel, Bio-Chamber) have zero sightline back into Bay 04 interiors.
      if (playerX !== undefined && playerZ !== undefined) {
        const hideBay = (playerX < -17.6 && playerZ > -27.2) || playerZ < -27.8 || playerX > 17.6;
        const hideYard = playerZ > -6.6 && !anyYardDoorOpen;
        bayPropsGroup.visible = !hideBay;
        yardPropsGroup.visible = !hideYard;
      }

      const blk = Math.max(0, Math.min(1, blackout));
      const chImp = Math.max(0, Math.min(1, chainImpulse));
      const cGust = Math.max(0, Math.min(1, curtainGust));

      // 1) Subtle draft sway on overhead catenary cables, hanging chains & Quarantine Ward curtains
      for (let i = 0; i < swayingCables.length; i++) {
        const c = swayingCables[i];
        c.mesh.position.y = Math.sin(worldTime * 0.9 + c.phase) * (0.025 + chImp * 0.03);
        c.mesh.rotation.z = Math.sin(worldTime * 0.72 + c.phase) * (0.004 + chImp * 0.012);
      }
      for (let i = 0; i < swayingChains.length; i++) {
        const ch = swayingChains[i];
        const ampZ = 0.065 + chImp * 0.24;
        const ampX = 0.04 + chImp * 0.14;
        const freq = 1.15 + chImp * 1.65;
        ch.mesh.rotation.z = Math.sin(worldTime * freq + ch.phase) * ampZ;
        ch.mesh.rotation.x = Math.cos(worldTime * (freq * 0.74) + ch.phase) * ampX;
      }
      for (let i = 0; i < curtainMeshes.length; i++) {
        const cm = curtainMeshes[i];
        const gustAmp = 0.008 + cGust * 0.09;
        const gustFreq = 0.8 + cGust * 3.1;
        cm.mesh.rotation.x = cm.baseRotX + Math.sin(worldTime * gustFreq + cm.phase) * gustAmp;
        cm.mesh.rotation.z = cm.baseRotZ + Math.cos(worldTime * (gustFreq * 0.78) + cm.phase) * (gustAmp * 0.45);
      }

      // 2) Authentic failing-ballast fluorescent tube flicker & volumetric wash pulse (drops dead in blackout!)
      const dip = Math.max(0, Math.min(1, powerDip));
      const flickerWave =
        Math.sin(worldTime * 23) * Math.sin(worldTime * 7.3) > 0.72 ? 0.28 : 1.0;
      const baseTube = powerOn ? (dip > 0.05 ? 1 - dip * flickerWave * 0.85 : 1.0) : 0.42 + flickerWave * 0.48;
      const tubeBright = Math.max(0.03, baseTube * (1 - fogBlend * 0.42) * (1 - blk * 0.94));
      fluorMat.color.setRGB(0.66 * tubeBright, 0.8 * tubeBright, 0.92 * tubeBright);
      const washOp = Math.max(0.004, (powerOn ? 0.08 : 0.048) * tubeBright);
      for (let i = 0; i < fluorWashMats.length; i++) {
        fluorWashMats[i].opacity = washOp;
      }

      // 2b) Flickering CRT security monitor glow (drops slightly during power failure)
      if (crtLight && crtScreenMat) {
        const crtF = Math.sin(worldTime * 17.3) * Math.sin(worldTime * 5.9) > 0.78 ? 0.35 : 1.0;
        const crtStr = (0.72 + 0.28 * Math.sin(worldTime * 3.1)) * crtF * (1 - blk * 0.55);
        crtLight.intensity = 3.2 * crtStr;
        crtScreenMat.color.setRGB(0.28 * crtStr, 0.88 * crtStr, 0.78 * crtStr);
      }

      // 2c) Rotating crimson emergency lockdown beacon (Alien: Isolation / Dead Space dread!)
      if (emergencyBeaconPivot && emergencyBeaconLight && emergencyConeMat && emergencyGlowMat) {
        const emergencyLevel = Math.max(blk, fogBlend * 0.82);
        const speed = 1.4 + emergencyLevel * 2.8;
        emergencyBeaconPivot.rotation.y += dt * speed;
        const pulse = 0.55 + 0.45 * Math.sin(worldTime * (2.6 + emergencyLevel * 4.2));
        const activeAmt = (0.14 + emergencyLevel * 0.86) * pulse;
        emergencyBeaconLight.intensity = activeAmt * 18.0;
        emergencyConeMat.opacity = Math.min(0.22, activeAmt * 0.16);
        emergencyGlowMat.color.setRGB(0.95 * (0.28 + activeAmt * 0.72), 0.06 * activeAmt, 0.05 * activeAmt);
      }

      // 2d) Slowly rising dark distant smoke columns beyond Switchyard
      for (let i = 0; i < smokePlumes.length; i++) {
        const sp = smokePlumes[i];
        const drift = Math.sin(worldTime * 0.35 + sp.phase);
        sp.mesh.position.y = sp.baseY + drift * 0.9;
        sp.mesh.rotation.z = worldTime * 0.04 + sp.phase;
      }

      // 2e) Rigged horror apparition is managed inside GameEngine.ts (isolated cloned materials!)

      // 3) Pulsing emergency door beacons + distant smokestack aviation lights
      const redPulse = 0.55 + 0.45 * Math.sin(worldTime * 2.8);
      beaconRedMat.color.setRGB(0.95 * redPulse + 0.12, 0.14 * redPulse, 0.12 * redPulse);
      for (let i = 0; i < aviationBeacons.length; i++) {
        const blink = Math.sin(worldTime * 1.35 + i * 2.1) > 0.55;
        aviationBeacons[i].visible = blink;
      }

      // 4) Instanced falling rainwater ceiling drips (zero GC allocations!)
      if (dropInst && enableFx) {
        for (let i = 0; i < dropData.length; i++) {
          const d = dropData[i];
          d.y -= d.speed * dt;
          if (d.y < 0.05) d.y = d.topY;
          dummy.position.set(d.x, d.y, d.z);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          dropInst.setMatrixAt(i, dummy.matrix);
        }
        dropInst.instanceMatrix.needsUpdate = true;
      }

      // 5) Rare ambient steam puffs from overhead pipes & sparks from broken breaker box
      if (particles && enableFx) {
        if (worldTime >= nextSteamAt) {
          nextSteamAt = worldTime + 3.4 + Math.random() * 2.8;
          const side = Math.random() > 0.5 ? 7.9 : -7.9;
          _fxPos.set(side, 4.65, -2.5 + Math.random() * 8.0);
          particles.burstMuzzleSmoke(_fxPos);
        }
        if (worldTime >= nextSparkAt) {
          nextSparkAt = worldTime + 4.8 + Math.random() * 4.5;
          _fxPos.set(2.38, 1.48, -6.48);
          particles.burstSparks(_fxPos, _fxNorm, 0xffd27a, 4);
        }
      }
    },
    dispose: () => {
      disposed = true;
    },
  };
}

function buildIndustrialStencils(
  root: THREE.Group,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  trackMat: <T extends THREE.Material>(m: T) => T,
  trackTex: <T extends THREE.Texture>(t: T) => T
): void {
  // Weathered painted yellow bay lane lines guiding sightlines from spawn toward both gates
  const laneCanvas = document.createElement('canvas');
  laneCanvas.width = 512;
  laneCanvas.height = 512;
  const lc = laneCanvas.getContext('2d')!;
  lc.clearRect(0, 0, 512, 512);
  lc.strokeStyle = 'rgba(218, 165, 32, 0.28)';
  lc.lineWidth = 10;
  lc.setLineDash([42, 24]);
  lc.beginPath();
  lc.moveTo(96, 10);
  lc.lineTo(96, 502);
  lc.moveTo(416, 10);
  lc.lineTo(416, 502);
  lc.stroke();
  lc.setLineDash([]);
  lc.fillStyle = 'rgba(226, 212, 180, 0.16)';
  lc.font = 'bold 148px "Oswald", "Arial Narrow", sans-serif';
  lc.textAlign = 'center';
  lc.textBaseline = 'middle';
  lc.fillText('04', 256, 265);
  lc.font = 'bold 34px ui-monospace, monospace';
  lc.fillText('LOADING BAY', 256, 360);
  const laneTex = trackTex(new THREE.CanvasTexture(laneCanvas));
  laneTex.colorSpace = THREE.SRGBColorSpace;
  const laneMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: laneTex,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    })
  );
  const laneMesh = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(6.8, 6.2)), laneMat);
  laneMesh.rotation.x = -Math.PI / 2;
  laneMesh.position.set(0, 0.012, -0.4);
  root.add(laneMesh);

  const makePlate = (text: string, sub: string, bg: string, fg: string, border: string): THREE.CanvasTexture => {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 160;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 512, 160);
    ctx.strokeStyle = border;
    ctx.lineWidth = 8;
    ctx.strokeRect(8, 8, 496, 144);
    ctx.fillStyle = fg;
    ctx.font = 'bold 64px "Oswald", "Arial Narrow", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(text, 256, 86);
    if (sub) {
      ctx.font = 'bold 26px ui-monospace, monospace';
      ctx.fillStyle = border;
      ctx.fillText(sub, 256, 128);
    }
    const t = trackTex(new THREE.CanvasTexture(c));
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };

  // Subtle glowing green EXIT bulkhead plate mounted flush on West Rail Gate lintel beam (clears RAIL YARD sign!)
  const exitTex = makePlate('EXIT', 'RAIL YARD SECTOR', '#062619', '#6ee7b7', '#10b981');
  const exitMesh = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(0.84, 0.25)),
    trackMat(new THREE.MeshBasicMaterial({ map: exitTex }))
  );
  exitMesh.position.set(-5.0, 3.29, -6.26);
  root.add(exitMesh);

  // HIGH VOLTAGE warning sign beside Boiler Arc Gate switch
  const hvTex = makePlate('HIGH VOLTAGE', 'BOILER ARC GATE', '#1f1608', '#fde047', '#f59e0b');
  const hvMesh = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(1.15, 0.36)),
    trackMat(new THREE.MeshBasicMaterial({ map: hvTex }))
  );
  hvMesh.position.set(8.2, 2.25, -7.42);
  hvMesh.rotation.y = Math.PI;
  root.add(hvMesh);

  // QUARANTINE notice mounted cleanly above the ASHEN DEPOT sign (clears 3.60..4.60 sign & window frame)
  const qTex = makePlate('QUARANTINE', 'BIO-CONTAINMENT · 07', '#210c0c', '#fca5a5', '#dc2626');
  const qMesh = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(1.48, 0.36)),
    trackMat(new THREE.MeshBasicMaterial({ map: qTex }))
  );
  qMesh.position.set(0, 4.9, 10.56);
  qMesh.rotation.y = Math.PI;
  root.add(qMesh);
}

function buildSwitchyardStructure(
  root: THREE.Group,
  tex: TextureFactory,
  darkIronMat: THREE.Material,
  fluorMat: THREE.Material,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T
): void {
  // Overhead steel gantry crane frame spanning across the derailed freight boxcar
  const legGeo = trackGeo(new THREE.BoxGeometry(0.42, 6.4, 0.42));
  const gantry = new THREE.Group();
  for (const gx of [-6.8, 6.8]) {
    const l1 = new THREE.Mesh(legGeo, tex.rustyMetal);
    l1.position.set(gx, 3.2, -12.6);
    gantry.add(l1);
    const l2 = new THREE.Mesh(legGeo, tex.rustyMetal);
    l2.position.set(gx, 3.2, -17.8);
    gantry.add(l2);
  }
  const crossGeo = trackGeo(new THREE.BoxGeometry(14.6, 0.48, 0.42));
  for (const gz of [-12.6, -17.8]) {
    const beam = new THREE.Mesh(crossGeo, darkIronMat);
    beam.position.set(0, 6.35, gz);
    gantry.add(beam);
  }
  const bridge = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.1, 0.36, 5.6)), tex.hazardMat);
  bridge.position.set(-1.6, 6.62, -15.2);
  gantry.add(bridge);
  root.add(gantry);

  // Two tall steel Switchyard floodlight masts silhouetting against the night fog
  const mastGeo = trackGeo(new THREE.CylinderGeometry(0.11, 0.16, 8.8, 8));
  const headGeo = trackGeo(new THREE.BoxGeometry(0.9, 0.36, 0.36));
  const bulbGeo = trackGeo(new THREE.BoxGeometry(0.76, 0.18, 0.08));
  for (const mx of [-15.4, 15.4]) {
    const mg = new THREE.Group();
    mg.position.set(mx, 0, -21.2);
    const mast = new THREE.Mesh(mastGeo, darkIronMat);
    mast.position.y = 4.4;
    mg.add(mast);
    const head = new THREE.Mesh(headGeo, darkIronMat);
    head.position.set(mx < 0 ? 0.35 : -0.35, 8.85, 0.25);
    head.rotation.x = 0.45;
    head.rotation.y = mx < 0 ? 0.45 : -0.45;
    mg.add(head);
    const lamp = new THREE.Mesh(bulbGeo, fluorMat);
    lamp.position.set(0, -0.02, 0.18);
    head.add(lamp);
    root.add(mg);
  }
}

function buildFreightBoxcar(
  root: THREE.Group,
  tex: TextureFactory,
  darkIronMat: THREE.Material,
  beaconRedMat: THREE.Material,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  trackMat: <T extends THREE.Material>(m: T) => T
): void {
  const cx = 0;
  const cz = -15.2;

  // Twin steel railway rails & timber sleepers spanning entire Switchyard width
  const railGeo = trackGeo(new THREE.BoxGeometry(33.2, 0.14, 0.1));
  for (const rz of [-1.05, 1.05]) {
    const rail = new THREE.Mesh(railGeo, tex.rustyMetal);
    rail.position.set(cx, 0.08, cz + rz);
    root.add(rail);
  }
  const sleeperCount = 26;
  const sleeperGeo = trackGeo(new THREE.BoxGeometry(0.26, 0.08, 2.75));
  const sleeperInst = new THREE.InstancedMesh(sleeperGeo, tex.woodPlankMat, sleeperCount);
  sleeperInst.receiveShadow = true;
  const dummy = new THREE.Object3D();
  for (let i = 0; i < sleeperCount; i++) {
    dummy.position.set(-15.5 + i * 1.24, 0.04, cz);
    dummy.rotation.set(0, (i % 5 === 0 ? 0.02 : 0), 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    sleeperInst.setMatrixAt(i, dummy.matrix);
  }
  sleeperInst.instanceMatrix.needsUpdate = true;
  root.add(sleeperInst);

  // Corrugated green-rusted HOLLOW WALK-THROUGH CONTAINMENT BOXCAR (open 2.8m cargo doorways!)
  const car = new THREE.Group();
  car.position.set(cx, 0, cz);

  // Dark gravel ballast bed underneath rails spanning Switchyard
  const ballast = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(33.4, 3.6)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x262522, roughness: 0.98, metalness: 0.02 }))
  );
  ballast.rotation.x = -Math.PI / 2;
  ballast.position.set(cx, 0.02, cz);
  ballast.receiveShadow = true;
  root.add(ballast);

  // Wooden plank interior floor seated just above rails so players walk straight inside!
  const carFloor = new THREE.Mesh(
    trackGeo(applyWorldBoxUVs(new THREE.BoxGeometry(7.8, 0.08, 2.7), 7.8, 0.08, 2.7, 2.2)),
    tex.woodPlankMat
  );
  carFloor.position.set(0, 0.05, 0);
  carFloor.receiveShadow = true;
  car.add(carFloor);

  // Hollow shell walls matching MapData colliders (West/East ends + twin split long walls w/ 2.8m open center!)
  const endWallGeo = trackGeo(applyWorldBoxUVs(new THREE.BoxGeometry(0.26, 2.85, 2.9), 0.26, 2.85, 2.9, 2.4));
  for (const ex of [-3.85, 3.85]) {
    const ew = new THREE.Mesh(endWallGeo, tex.boxcarMetal);
    ew.position.set(ex, 1.46, 0);
    ew.castShadow = true;
    ew.receiveShadow = true;
    car.add(ew);
  }
  const sideWallGeo = trackGeo(applyWorldBoxUVs(new THREE.BoxGeometry(2.3, 2.85, 0.22), 2.3, 2.85, 0.22, 2.2));
  for (const sx of [-2.6, 2.6]) {
    for (const sz of [-1.35, 1.35]) {
      const sw = new THREE.Mesh(sideWallGeo, tex.boxcarMetal);
      sw.position.set(sx, 1.46, sz);
      sw.castShadow = true;
      sw.receiveShadow = true;
      car.add(sw);
    }
  }

  // Interior/exterior vertical steel bracing ribs (InstancedMesh — 1 draw call!)
  const ribGeo = trackGeo(new THREE.BoxGeometry(0.11, 2.82, 0.08));
  const ribPositions: { x: number; z: number }[] = [];
  for (const rx of [-3.5, -2.55, -1.6, 1.6, 2.55, 3.5]) {
    for (const rz of [-1.48, 1.48]) ribPositions.push({ x: rx, z: rz });
  }
  const ribInst = new THREE.InstancedMesh(ribGeo, tex.rustyMetal, ribPositions.length);
  ribPositions.forEach((rp, idx) => {
    dummy.position.set(rp.x, 1.46, rp.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    ribInst.setMatrixAt(idx, dummy.matrix);
  });
  ribInst.instanceMatrix.needsUpdate = true;
  car.add(ribInst);

  // Rolled-open sliding cargo door panels parked to the East side of each doorway + tracks
  const doorGeo = trackGeo(new THREE.BoxGeometry(2.15, 2.48, 0.1));
  const doorTrackGeo = trackGeo(new THREE.BoxGeometry(5.6, 0.09, 0.16));
  for (const sz of [-1, 1]) {
    const door = new THREE.Mesh(doorGeo, tex.corrugatedIron);
    door.position.set(2.45, 1.48, sz * 1.54);
    car.add(door);
    const dt = new THREE.Mesh(doorTrackGeo, tex.rustyMetal);
    dt.position.set(0.4, 2.76, sz * 1.54);
    car.add(dt);
  }

  // Steel roof cap & raised wooden catwalk overhead (players walk right underneath at 2.86m headroom!)
  const roof = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(8.1, 0.16, 3.1)), tex.corrugatedIron);
  roof.position.y = 2.94;
  car.add(roof);
  const catwalk = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(7.2, 0.06, 0.65)), tex.woodPlankMat);
  catwalk.position.y = 3.05;
  car.add(catwalk);

  // Eerie dim warm-amber emergency bulkhead lamp inside the Containment Boxcar ceiling
  const carLight = new THREE.PointLight(0xe6a15c, 9.5, 9.5, 1.6);
  carLight.position.set(0, 2.55, 0);
  car.add(carLight);
  const carBulb = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.08, 0.08, 0.1, 8)),
    trackMat(new THREE.MeshBasicMaterial({ color: 0xfbbf6b }))
  );
  carBulb.position.set(0, 2.8, 0);
  car.add(carBulb);

  // Twin steel end couplers + flanged wheel bogies (InstancedMesh — 1 draw call!)
  const wheelGeo = trackGeo(new THREE.CylinderGeometry(0.28, 0.28, 0.14, 10));
  const wheelXs = [-3.3, -2.55, 2.55, 3.3];
  const wheelInst = new THREE.InstancedMesh(wheelGeo, darkIronMat, wheelXs.length * 2);
  let wi = 0;
  for (const wx of wheelXs) {
    for (const wz of [-1.05, 1.05]) {
      dummy.position.set(wx, 0.3, wz);
      dummy.rotation.set(Math.PI / 2, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      wheelInst.setMatrixAt(wi++, dummy.matrix);
    }
  }
  wheelInst.instanceMatrix.needsUpdate = true;
  car.add(wheelInst);

  const couplerGeo = trackGeo(new THREE.BoxGeometry(0.55, 0.2, 0.32));
  for (const ex of [-4.22, 4.22]) {
    const cpl = new THREE.Mesh(couplerGeo, darkIronMat);
    cpl.position.set(ex, 0.56, 0);
    car.add(cpl);
    const eh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.08, 0.26, 2.9)), tex.hazardMat);
    eh.position.set(ex < 0 ? -3.98 : 3.98, 0.58, 0);
    car.add(eh);
  }
  const lamp = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.08, 8, 8)), beaconRedMat);
  lamp.position.set(4.02, 1.45, 1.0);
  car.add(lamp);

  // Eastern European railway semaphore signal mast beside west Switchyard track
  const sigMast = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.075, 0.1, 4.9, 6)), darkIronMat);
  sigMast.position.set(-7.6, 2.45, cz - 2.1);
  root.add(sigMast);
  const sigArm = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.15, 0.22, 0.06)), tex.hazardMat);
  sigArm.position.set(-7.05, 4.45, cz - 2.02);
  sigArm.rotation.z = -0.35;
  root.add(sigArm);
  const sigRed = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.09, 8, 8)), beaconRedMat);
  sigRed.position.set(-7.6, 4.6, cz - 1.98);
  root.add(sigRed);

  root.add(car);
}

function makeDecalCanvas(
  kind: 'puddle' | 'blood_pool' | 'blood_trail' | 'oil' | 'leak'
): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = kind === 'leak' ? 128 : 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, c.width, c.height);

  if (kind === 'puddle') {
    // Organic multi-lobe thin rainwater film (zero dark oval blob edges!)
    ctx.save();
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * Math.PI * 2 + Math.sin(i * 2.7) * 0.35;
      const dist = 22 + ((i * 37) % 44);
      const rx = 38 + ((i * 23) % 34);
      const ry = 26 + ((i * 19) % 28);
      const cx = 128 + Math.cos(a) * dist;
      const cy = 128 + Math.sin(a) * dist * 0.78;
      const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, Math.max(rx, ry));
      g.addColorStop(0, 'rgba(38, 52, 68, 0.36)');
      g.addColorStop(0.55, 'rgba(26, 36, 48, 0.18)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, a * 0.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  } else if (kind === 'blood_pool') {
    ctx.fillStyle = 'rgba(72, 10, 12, 0.86)';
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      ctx.beginPath();
      ctx.ellipse(128 + Math.cos(a) * 24, 128 + Math.sin(a) * 20, 62 - i * 4, 48 - i * 3, a, 0, Math.PI * 2);
      ctx.fill();
    }
    const g = ctx.createRadialGradient(128, 128, 12, 128, 128, 105);
    g.addColorStop(0, 'rgba(46, 4, 6, 0.9)');
    g.addColorStop(0.65, 'rgba(78, 12, 14, 0.55)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
  } else if (kind === 'blood_trail') {
    for (let i = 0; i < 16; i++) {
      const y = 16 + i * 14;
      const spread = 14 + Math.sin(i * 1.9) * 8;
      ctx.fillStyle = `rgba(68, 9, 11, ${0.42 + (i % 3) * 0.14})`;
      ctx.beginPath();
      ctx.ellipse(128 + Math.sin(i * 2.1) * 18, y, spread * 1.4, spread * 0.9, 0.2, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (kind === 'oil') {
    const g = ctx.createRadialGradient(128, 128, 12, 128, 128, 110);
    g.addColorStop(0, 'rgba(8, 10, 14, 0.88)');
    g.addColorStop(0.5, 'rgba(18, 16, 20, 0.65)');
    g.addColorStop(0.85, 'rgba(20, 24, 30, 0.24)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
  } else {
    // Vertical damp rust / grime leak streak on walls
    for (let i = 0; i < 9; i++) {
      const x = 14 + i * 12;
      const h = 90 + ((i * 57) % 155);
      const lg = ctx.createLinearGradient(x, 0, x, h);
      lg.addColorStop(0, 'rgba(24, 18, 14, 0.72)');
      lg.addColorStop(0.55, 'rgba(38, 22, 16, 0.36)');
      lg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = lg;
      ctx.fillRect(x, 0, 7 + (i % 3) * 3, h);
    }
  }
  return c;
}

function buildDecalsAndPuddles(
  root: THREE.Group,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  trackMat: <T extends THREE.Material>(m: T) => T,
  trackTex: <T extends THREE.Texture>(t: T) => T
): void {
  const mkTex = (kind: 'puddle' | 'blood_pool' | 'blood_trail' | 'oil' | 'leak'): THREE.CanvasTexture => {
    const t = new THREE.CanvasTexture(makeDecalCanvas(kind));
    t.colorSpace = THREE.SRGBColorSpace;
    return trackTex(t);
  };

  const puddleTex = mkTex('puddle');
  const bloodTex = mkTex('blood_pool');
  const trailTex = mkTex('blood_trail');
  const oilTex = mkTex('oil');
  const leakTex = mkTex('leak');

  const puddleMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: puddleTex,
      transparent: true,
      opacity: 0.62,
      roughness: 0.04,
      metalness: 0.58,
      envMapIntensity: 1.75,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    })
  );
  const bloodMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: bloodTex,
      transparent: true,
      roughness: 0.28,
      metalness: 0.12,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    })
  );
  const trailMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: trailTex,
      transparent: true,
      roughness: 0.35,
      metalness: 0.08,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    })
  );
  const oilMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: oilTex,
      transparent: true,
      roughness: 0.14,
      metalness: 0.32,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    })
  );
  const leakMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: leakTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.65,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    })
  );

  const flatQuad = trackGeo(new THREE.PlaneGeometry(1, 1));
  const placeFloor = (mat: THREE.Material, x: number, z: number, sx: number, sz: number, rot = 0, y = 0.015) => {
    const m = new THREE.Mesh(flatQuad, mat);
    m.rotation.x = -Math.PI / 2;
    m.rotation.z = rot;
    m.position.set(x, y, z);
    m.scale.set(sx, sz, 1);
    root.add(m);
  };

  // Glossy rainwater puddles reflecting red/amber lamps & cold moonlight
  placeFloor(puddleMat, -1.6, 1.4, 3.6, 2.8, 0.3, 0.014);
  placeFloor(puddleMat, 6.9, 1.8, 3.1, 2.4, -0.5, 0.014);
  placeFloor(puddleMat, -2.2, -3.9, 2.6, 2.0, 0.8, 0.014);
  placeFloor(puddleMat, -5.8, -12.6, 4.4, 3.2, 0.2, 0.016);
  placeFloor(puddleMat, 6.5, -18.2, 4.2, 3.0, -0.7, 0.016);
  placeFloor(puddleMat, 0.5, -10.8, 3.4, 2.4, 0.4, 0.016);

  // Oil spills near boxcar, drums & columns
  placeFloor(oilMat, -8.8, -5.2, 2.2, 1.9, 0.4, 0.013);
  placeFloor(oilMat, 8.9, -5.0, 2.4, 2.1, -0.6, 0.013);
  placeFloor(oilMat, 4.2, 2.8, 1.8, 1.6, 1.2, 0.013);
  placeFloor(oilMat, -3.4, -15.6, 2.8, 2.0, 0.2, 0.015);

  // Environmental horror storytelling: blood pools & drag trails from breached windows
  placeFloor(bloodMat, -8.1, 2.0, 2.2, 2.0, 0.5, 0.019);
  placeFloor(bloodMat, 0.4, 8.2, 2.4, 2.0, -0.8, 0.019);
  placeFloor(bloodMat, -5.0, -5.4, 2.6, 2.2, 0.3, 0.019);
  placeFloor(bloodMat, 8.2, -19.8, 2.5, 2.1, 1.4, 0.019);
  placeFloor(trailMat, -6.5, 1.8, 1.4, 3.8, -1.45, 0.02);
  placeFloor(trailMat, -4.8, -2.5, 1.3, 4.4, 0.12, 0.02);
  placeFloor(trailMat, 0.2, 6.2, 1.4, 3.6, 0.08, 0.02);

  // Wall moisture & rust leak streaks along Loading Bay divider & walls
  const leakSpots: { x: number; y: number; z: number; w: number; h: number; ry: number }[] = [
    { x: -1.8, y: 3.4, z: -6.62, w: 1.5, h: 3.4, ry: 0 },
    { x: 2.0, y: 3.8, z: -6.62, w: 1.2, h: 3.0, ry: 0 },
    { x: -10.62, y: 3.6, z: -1.6, w: 1.6, h: 3.2, ry: Math.PI / 2 },
    { x: 10.62, y: 3.5, z: 5.4, w: 1.4, h: 2.8, ry: -Math.PI / 2 },
    { x: -6.8, y: 3.7, z: 10.62, w: 1.8, h: 3.0, ry: Math.PI },
    { x: 7.2, y: 3.6, z: 10.62, w: 1.5, h: 2.8, ry: Math.PI },
  ];
  for (const l of leakSpots) {
    const m = new THREE.Mesh(flatQuad, leakMat);
    m.position.set(l.x, l.y, l.z);
    m.rotation.y = l.ry;
    m.scale.set(l.w, l.h, 1);
    root.add(m);
  }
}

/**
 * Loads the 9 real CC0 Poly Haven photoscanned industrial GLB props asynchronously
 * (meshopt + 512px WebP, ~1.13 MB total) and places them flush around Ashen Depot.
 * Zero collision breakage on kiting lanes — non-blocking on initial boot!
 */
function loadAndPlaceProps(
  bayGroup: THREE.Group,
  yardGroup: THREE.Group,
  _staticColliders: AABB[],
  _bulletMeshes: THREE.Object3D[],
  isDisposed: () => boolean,
  curtainMeshes: { mesh: THREE.Object3D; baseRotZ: number; baseRotX: number; phase: number }[]
): void {
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);

  const placements: PropPlacement[] = [
    // Rusted oil drums (replacing flat red cylinders!)
    // Rusted industrial oil drums (pushed flush against back corners so Ward bed is completely clear!)
    { url: './models/props/prop_barrel.glb', targetHeight: 0.92, x: -10.12, y: 0, z: -6.08, rotY: 0.4, castShadow: true },
    { url: './models/props/prop_barrel.glb', targetHeight: 0.88, x: -9.28, y: 0, z: -6.12, rotY: 2.1, castShadow: true },
    { url: './models/props/prop_barrel.glb', targetHeight: 0.92, x: 9.75, y: 0, z: -5.4, rotY: 1.2, castShadow: true },
    { url: './models/props/prop_barrel.glb', targetHeight: 0.92, x: -15.4, y: 0, z: -21.8, rotY: 0.7 },
    { url: './models/props/prop_barrel.glb', targetHeight: 0.9, x: -14.6, y: 0, z: -22.0, rotY: 3.0 },
    { url: './models/props/prop_barrel.glb', targetHeight: 0.92, x: 14.9, y: 0, z: -21.8, rotY: 1.8 },

    // Weathered wooden shipping crate (Switchyard exterior; indoor spots cleared for Ward bed & Dispatch desk!)
    { url: './models/props/prop_crate.glb', targetHeight: 0.92, x: -12.0, y: 0, z: -20.0, rotY: 0.18 },

    // Industrial steel shelving pushed flush against non-blocking side walls
    { url: './models/props/prop_shelves.glb', targetHeight: 2.15, x: -10.22, y: 0, z: -0.8, rotY: Math.PI / 2 },
    { url: './models/props/prop_shelves.glb', targetHeight: 2.15, x: 10.22, y: 0, z: 4.8, rotY: -Math.PI / 2 },
    { url: './models/props/prop_shelves.glb', targetHeight: 2.15, x: 16.15, y: 0, z: -12.8, rotY: -Math.PI / 2 },

    // Rusted industrial electrical breaker boxes mounted cleanly away from interactive switch
    // Also adjust barrel/crate/powerbox vertical spacing on pillar faces
    { url: './models/props/prop_powerbox.glb', targetHeight: 0.72, x: 2.38, y: 1.38, z: -6.58, rotY: 0 },
    { url: './models/props/prop_powerbox.glb', targetHeight: 0.72, x: 8.65, y: 1.25, z: -7.42, rotY: Math.PI },
    { url: './models/props/prop_powerbox.glb', targetHeight: 0.64, x: -4.02, y: 1.42, z: 2.2, rotY: Math.PI / 2 },
    { url: './models/props/prop_powerbox.glb', targetHeight: 0.64, x: 4.02, y: 1.42, z: 2.2, rotY: -Math.PI / 2 },

    // Security CCTV cameras mounted cleanly in front of wall face, tilted down watching the bay
    { url: './models/props/prop_cctv.glb', targetHeight: 0.34, x: -2.4, y: 3.85, z: -6.42, rotX: 0.18, rotY: 0.32 },
    { url: './models/props/prop_cctv.glb', targetHeight: 0.34, x: 2.4, y: 3.85, z: -6.42, rotX: 0.18, rotY: -0.32 },
    { url: './models/props/prop_cctv.glb', targetHeight: 0.34, x: 9.8, y: 3.9, z: 9.8, rotX: 0.18, rotY: -2.35 },

    // Real caged hanging industrial lamps positioned along Loading Bay lighting line (clears HVAC duct!)
    { url: './models/props/prop_lamp_hanging.glb', targetHeight: 0.68, x: 0, y: 4.18, z: 3.5, rotY: 0 },
    { url: './models/props/prop_lamp_hanging.glb', targetHeight: 0.68, x: -6.5, y: 4.55, z: -3.2, rotY: 0.5 },
    { url: './models/props/prop_lamp_hanging.glb', targetHeight: 0.68, x: 6.5, y: 4.55, z: -3.2, rotY: -0.5 },

    // Military ammo tins & vintage first-aid box grounded cleanly on floor/shelves (zero floating!)
    { url: './models/props/prop_med_box.glb', targetHeight: 0.16, x: -7.15, y: 0, z: -5.75, rotY: 0.35 },
    { url: './models/props/prop_ammo_box.glb', targetHeight: 0.28, x: -10.18, y: 0.56, z: -1.1, rotY: 0.25 },
    { url: './models/props/prop_ammo_box.glb', targetHeight: 0.28, x: -10.18, y: 1.06, z: -0.5, rotY: -0.15 },
    { url: './models/props/prop_jerrycan.glb', targetHeight: 0.42, x: -10.18, y: 1.56, z: -0.95, rotY: 1.35 },
    { url: './models/props/prop_ammo_box.glb', targetHeight: 0.28, x: 8.65, y: 0, z: -5.25, rotY: -0.45 },
    { url: './models/props/prop_ammo_box.glb', targetHeight: 0.28, x: 10.22, y: 0.56, z: 4.5, rotY: 1.4 },
    { url: './models/props/prop_med_box.glb', targetHeight: 0.17, x: 10.22, y: 1.06, z: 4.95, rotY: Math.PI / 2 },
    { url: './models/props/prop_ammo_box.glb', targetHeight: 0.28, x: 10.22, y: 1.56, z: 4.7, rotY: 0.9 },

    // NEW REAL CC0 POLY HAVEN HEAVY INDUSTRIAL MACHINERY & MILITARY SUPPLY PROPS
    // Portable diesel generator anchored cleanly beside Main Power disconnect panel (clears Rail Yard door!)
    { url: './models/props/prop_generator.glb', targetHeight: 0.86, x: -1.95, y: 0, z: -5.96, rotY: 0.1, castShadow: true },
    // Industrial gas welding cart inside Generator Hall right beside transformer!
    { url: './models/props/prop_welding_cart.glb', targetHeight: 1.25, x: 2.75, y: 0, z: -5.55, rotY: -0.45, castShadow: true },
    // 03. QUARANTINE WARD: Abandoned rusty hospital bed & wheelchair right beside [H] medkit buy!
    { url: './models/props/prop_hospital_bed.glb', targetHeight: 0.92, x: -9.15, y: 0, z: -4.45, rotY: Math.PI / 2, castShadow: true },
    { url: './models/props/prop_wheelchair.glb', targetHeight: 0.94, x: -8.35, y: 0, z: -2.85, rotY: 0.65, castShadow: true },
    // 02. ADMIN / DISPATCH BLOCK: Steel office desk, vintage radio transceiver & filing cabinet!
    { url: './models/props/prop_office_desk.glb', targetHeight: 0.78, x: 9.05, y: 0, z: -2.8, rotY: -Math.PI / 2, castShadow: true },
    { url: './models/props/prop_radio.glb', targetHeight: 0.34, x: 9.02, y: 0.78, z: -2.65, rotY: -Math.PI / 2 + 0.18 },
    { url: './models/props/prop_filing_cabinet.glb', targetHeight: 1.18, x: 10.1, y: 0, z: -5.1, rotY: -Math.PI / 2, castShadow: true },
    // 05. ASHEN SWITCHYARD: Portable maintenance floodlight bank clear of west gantry leg
    { url: './models/props/prop_floodlight.glb', targetHeight: 1.32, x: -10.4, y: 0, z: -13.0, rotY: 0.65 },
    // Weathered olive-green military compressor along West bay wall
    { url: './models/props/prop_compressor.glb', targetHeight: 1.18, x: -9.65, y: 0, z: 4.95, rotY: Math.PI / 2 - 0.18, castShadow: true },
    // Heavy steel mechanic drawer tool chest along East bay wall
    { url: './models/props/prop_tool_chest.glb', targetHeight: 1.05, x: 9.95, y: 0, z: 3.1, rotY: -Math.PI / 2, castShadow: true },
    // Military supply crates grounding corner sightlines & Containment Boxcar interior
    { url: './models/props/prop_mil_crate.glb', targetHeight: 0.52, x: -7.9, y: 0, z: -5.85, rotY: 0.18, castShadow: true },
    { url: './models/props/prop_mil_crate.glb', targetHeight: 0.52, x: 8.1, y: 0, z: -5.85, rotY: -0.25, castShadow: true },
    { url: './models/props/prop_mil_crate.glb', targetHeight: 0.52, x: -2.65, y: 0.08, z: -15.2, rotY: 0.14 },
    { url: './models/props/prop_med_box.glb', targetHeight: 0.24, x: 2.55, y: 0.08, z: -15.4, rotY: -0.35 },
    { url: './models/props/prop_mil_crate.glb', targetHeight: 0.56, x: 12.6, y: 0, z: -21.9, rotY: 0.4 },
    // Worn rubber tyres tucked against freight boxcar & Switchyard flanks
    { url: './models/props/prop_tyre.glb', targetHeight: 0.72, x: -4.25, y: 0, z: -13.1, rotY: 0.4 },
    { url: './models/props/prop_tyre.glb', targetHeight: 0.68, x: 15.6, y: 0, z: -13.5, rotY: 1.2 },

    // Fire extinguishers seated flush on the floor in front of both riveted H-beam column plinths
    { url: './models/props/prop_extinguisher.glb', targetHeight: 0.72, x: -4.8, y: 0, z: 3.22, rotY: 0.25, castShadow: true },
    { url: './models/props/prop_extinguisher.glb', targetHeight: 0.72, x: 4.8, y: 0, z: 3.22, rotY: -0.25, castShadow: true },

    // Military green fuel jerrycans beside barrels & freight boxcar
    { url: './models/props/prop_jerrycan.glb', targetHeight: 0.44, x: -8.55, y: 0, z: -5.3, rotY: 0.8 },
    { url: './models/props/prop_jerrycan.glb', targetHeight: 0.44, x: -3.45, y: 0, z: -13.6, rotY: -0.5 },
    { url: './models/props/prop_jerrycan.glb', targetHeight: 0.44, x: 14.3, y: 0, z: -21.7, rotY: 1.9 },

    // Weathered concrete jersey barriers framing Switchyard flanks (non-blocking perimeter edge)
    { url: './models/props/prop_barrier.glb', targetHeight: 0.86, x: -15.3, y: 0, z: -14.2, rotY: Math.PI / 2 },
    { url: './models/props/prop_barrier.glb', targetHeight: 0.86, x: 15.3, y: 0, z: -15.6, rotY: -Math.PI / 2 },
    { url: './models/props/prop_barrier.glb', targetHeight: 0.86, x: -11.4, y: 0, z: -22.0, rotY: 0.1 },
    { url: './models/props/prop_barrier.glb', targetHeight: 0.86, x: 12.2, y: 0, z: -21.9, rotY: -0.08 },

    // PROJECT DREADNOUGHT — ORIGINAL BLENDER 4.2.9 LTS BEVELED ARCHITECTURAL / RAILWAY / MEDICAL KITS!
    // Quarantine Ward walk-through decontamination airlock arch framing the Ward doorway
    { url: './models/kit/kit_decon_arch.glb', targetHeight: 3.18, x: -5.75, y: 0, z: -1.1, rotY: 0, castShadow: true },
    // Draped vinyl isolation privacy curtain framing the Ward hospital bed (clear of medkitWallBuy!)
    { url: './models/kit/kit_iso_curtain.glb', targetHeight: 2.85, x: -8.35, y: 0.25, z: -5.85, rotY: 0.08 },
    // Heavy industrial high-voltage transformers seated cleanly on solid wall (zero doorway overlap!)
    { url: './models/kit/kit_transformer.glb', targetHeight: 2.15, x: 1.55, y: 0, z: -5.92, rotY: 0, castShadow: true },
    { url: './models/kit/kit_transformer.glb', targetHeight: 2.28, x: 12.1, y: 0, z: -10.8, rotY: Math.PI / 2 },
    // Cast-steel railway wheel bogies seated on exterior twin tracks flanking the hollow Containment Boxcar
    { url: './models/kit/kit_rail_bogie.glb', targetHeight: 0.78, x: -5.45, y: 0, z: -15.2, rotY: 0 },
    { url: './models/kit/kit_rail_bogie.glb', targetHeight: 0.78, x: 5.45, y: 0, z: -15.2, rotY: 0 },
    // Industrial exhaust ventilation fan housings mounted on Ward & Generator Hall north walls
    { url: './models/kit/kit_vent_fan.glb', targetHeight: 1.48, x: -7.5, y: 3.35, z: -6.54, rotY: 0 },
    { url: './models/kit/kit_vent_fan.glb', targetHeight: 1.56, x: 0.0, y: 3.92, z: -6.54, rotY: 0 },
  ];

  // Deduplicate downloads: each unique GLB fetched & normalized ONCE, then GPU-instanced per room!
  interface BasePropAsset {
    scene: THREE.Group;
    minY: number;
    safeH: number;
    subMeshes: { geo: THREE.BufferGeometry; mat: THREE.Material | THREE.Material[]; relMat: THREE.Matrix4 }[];
  }
  const cache = new Map<string, Promise<BasePropAsset | null>>();
  const fetchBase = (url: string): Promise<BasePropAsset | null> => {
    let p = cache.get(url);
    if (!p) {
      p = new Promise((resolve) => {
        loader.load(
          url,
          (gltf) => {
            const g = new THREE.Group();
            const scene = gltf.scene;
            scene.traverse((obj) => {
              if (obj instanceof THREE.Mesh && obj.material instanceof THREE.MeshStandardMaterial) {
                // Prevent Three.js from spawning a full-scene transmissionRenderTarget pass (2x draw calls & 2x tris!)
                // for tiny glass gauges/bulbs on prop_generator.glb and prop_lamp_hanging.glb.
                if (obj.material instanceof THREE.MeshPhysicalMaterial && obj.material.transmission > 0) {
                  obj.material.transmission = 0;
                  obj.material.transparent = true;
                  obj.material.opacity = Math.min(obj.material.opacity, 0.36);
                  obj.material.roughness = 0.16;
                  obj.material.metalness = 0.12;
                  obj.material.depthWrite = false;
                } else {
                  obj.material.roughness = Math.max(0.55, obj.material.roughness);
                  obj.material.envMapIntensity = 0.58;
                  obj.material.color.multiplyScalar(0.84);
                }
              }
            });
            bindHeightFogToObject(scene);
            g.add(scene);
            g.updateMatrixWorld(true);
            const box = new THREE.Box3().setFromObject(g);
            const size = new THREE.Vector3();
            box.getSize(size);
            const safeH = Math.max(0.001, size.y);
            const subMeshes: BasePropAsset['subMeshes'] = [];
            g.traverse((obj) => {
              if (obj instanceof THREE.Mesh) {
                obj.geometry.computeBoundingSphere();
                subMeshes.push({
                  geo: obj.geometry,
                  mat: obj.material,
                  relMat: obj.matrixWorld.clone(),
                });
              }
            });
            resolve({ scene: g, minY: box.min.y, safeH, subMeshes });
          },
          undefined,
          (err) => {
            console.warn(`[WorldDetail] Failed to load ${url}:`, err);
            resolve(null);
          }
        );
      });
      cache.set(url, p);
    }
    return p;
  };

  // Partition placements by room: Loading Bay 04 (P0 spawn view) vs Switchyard (P1 deferred)
  const bayByUrl = new Map<string, PropPlacement[]>();
  const yardByUrl = new Map<string, PropPlacement[]>();
  for (const pl of placements) {
    const bucket = pl.z > -7.0 ? bayByUrl : yardByUrl;
    let list = bucket.get(pl.url);
    if (!list) {
      list = [];
      bucket.set(pl.url, list);
    }
    list.push(pl);
  }

  const placePos = new THREE.Vector3();
  const placeEuler = new THREE.Euler();
  const placeQuat = new THREE.Quaternion();
  const placeScale = new THREE.Vector3();
  const placeMat = new THREE.Matrix4();
  const finalMat = new THREE.Matrix4();

  const placeBucket = (targetGroup: THREE.Group, url: string, list: PropPlacement[], base: BasePropAsset): void => {
    const isCurtain = url.includes('kit_iso_curtain');
    // Batch >= 2 identical static props inside the same room into ONE InstancedMesh per sub-mesh
    // (avoids calling geo.applyMatrix4() so quantized meshopt attributes remain intact & compact!).
    if (!isCurtain && list.length >= 2 && base.subMeshes.length > 0 && base.subMeshes.every((sm) => !Array.isArray(sm.mat))) {
      const anyShadow = list.some((p) => Boolean(p.castShadow));
      for (const sm of base.subMeshes) {
        const inst = new THREE.InstancedMesh(sm.geo, sm.mat as THREE.Material, list.length);
        inst.name = `inst:${url.split('/').pop() ?? url}`;
        inst.castShadow = anyShadow;
        inst.receiveShadow = true;
        inst.userData.nzNoBatch = true;
        for (let i = 0; i < list.length; i++) {
          const pl = list[i];
          const s = (pl.targetHeight / base.safeH) * (pl.scale ?? 1);
          placePos.set(pl.x, pl.y - base.minY * s, pl.z);
          placeEuler.set(pl.rotX ?? 0, pl.rotY, pl.rotZ ?? 0);
          placeQuat.setFromEuler(placeEuler);
          placeScale.setScalar(s);
          placeMat.compose(placePos, placeQuat, placeScale);
          finalMat.multiplyMatrices(placeMat, sm.relMat);
          inst.setMatrixAt(i, finalMat);
        }
        inst.instanceMatrix.needsUpdate = true;
        inst.computeBoundingSphere();
        inst.frustumCulled = true;
        targetGroup.add(inst);
      }
      return;
    }

    for (const pl of list) {
      const clone = base.scene.clone(true);
      clone.name = `prop:${url.split('/').pop() ?? url}`;
      const s = (pl.targetHeight / base.safeH) * (pl.scale ?? 1);
      clone.scale.setScalar(s);
      clone.position.set(pl.x, pl.y - base.minY * s, pl.z);
      clone.rotation.set(pl.rotX ?? 0, pl.rotY, pl.rotZ ?? 0);
      clone.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.castShadow = Boolean(pl.castShadow);
          obj.receiveShadow = true;
          obj.frustumCulled = true;
        }
      });
      targetGroup.add(clone);
      if (isCurtain) {
        // NZ-004B: Replace clean bright vinyl shower-curtain look with filthy, yellowed,
        // blood-splattered, torn Soviet quarantine sheeting (zero extra downloads!).
        const cc = document.createElement('canvas');
        cc.width = 256; cc.height = 512;
        const cctx = cc.getContext('2d')!;
        const bg = cctx.createLinearGradient(0, 0, 0, 512);
        bg.addColorStop(0, '#807a68');
        bg.addColorStop(0.55, '#726a55');
        bg.addColorStop(0.86, '#4f4634');
        bg.addColorStop(1, '#32291e');
        cctx.fillStyle = bg;
        cctx.fillRect(0, 0, 256, 512);
        // Vertical grime fold streaks & dried dark-crimson splashes
        for (let i = 0; i < 18; i++) {
          const sx = (i * 19) % 256;
          cctx.fillStyle = i % 3 === 0 ? 'rgba(26, 22, 16, 0.34)' : 'rgba(66, 60, 44, 0.24)';
          cctx.fillRect(sx, 0, 6 + (i % 5) * 3, 512);
        }
        const bsplat = cctx.createRadialGradient(132, 320, 12, 132, 320, 102);
        bsplat.addColorStop(0, 'rgba(72, 10, 11, 0.92)');
        bsplat.addColorStop(0.55, 'rgba(54, 10, 10, 0.52)');
        bsplat.addColorStop(1, 'rgba(0,0,0,0)');
        cctx.fillStyle = bsplat;
        cctx.fillRect(20, 200, 220, 280);
        // Jagged torn bottom hem & rip gashes (alpha cutout)
        cctx.globalCompositeOperation = 'destination-out';
        cctx.beginPath();
        cctx.moveTo(0, 512);
        for (let x = 0; x <= 256; x += 16) {
          cctx.lineTo(x, 452 + Math.sin(x * 0.11 + curtainMeshes.length * 1.3) * 28 + (x % 32 === 0 ? -18 : 10));
        }
        cctx.lineTo(256, 512);
        cctx.closePath();
        cctx.fill();
        cctx.beginPath();
        cctx.moveTo(92, 140); cctx.lineTo(112, 240); cctx.lineTo(96, 330); cctx.lineTo(86, 240);
        cctx.closePath();
        cctx.fill();
        cctx.globalCompositeOperation = 'source-over';
        const cTex = new THREE.CanvasTexture(cc);
        cTex.colorSpace = THREE.SRGBColorSpace;
        const cMat = new THREE.MeshStandardMaterial({
          color: 0xffffff,
          map: cTex,
          roughness: 0.88,
          metalness: 0.02,
          alphaTest: 0.32,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.96,
        });
        clone.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            // kit_iso_curtain.glb CurtainMesh ships without TEXCOORD_0 — project planar UVs so
            // grime folds, blood splatter and torn alpha-cutout hem actually render!
            const g = obj.geometry;
            if (!g.attributes.uv && g.attributes.position) {
              const pos = g.attributes.position;
              g.computeBoundingBox();
              const bb = g.boundingBox!;
              const spanX = Math.max(0.001, bb.max.x - bb.min.x);
              const spanY = Math.max(0.001, bb.max.y - bb.min.y);
              const spanZ = Math.max(0.001, bb.max.z - bb.min.z);
              const useX = spanX >= spanZ;
              const minU = useX ? bb.min.x : bb.min.z;
              const spanU = useX ? spanX : spanZ;
              const uvArr = new Float32Array(pos.count * 2);
              for (let vi = 0; vi < pos.count; vi++) {
                const uCoord = ((useX ? pos.getX(vi) : pos.getZ(vi)) - minU) / spanU;
                const vCoord = (pos.getY(vi) - bb.min.y) / spanY;
                uvArr[vi * 2] = uCoord;
                uvArr[vi * 2 + 1] = vCoord;
              }
              g.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
            }
            obj.material = cMat;
          }
        });
        curtainMeshes.push({
          mesh: clone,
          baseRotX: clone.rotation.x,
          baseRotZ: clone.rotation.z,
          phase: curtainMeshes.length * 1.9,
        });
      }
    }
  };

  // Bounded-concurrency fetch pool (concurrency = 4) prevents saturating initial startup bandwidth.
  const runUrlPool = async (targetGroup: THREE.Group, byUrl: Map<string, PropPlacement[]>, concurrency: number): Promise<void> => {
    const entries = Array.from(byUrl.entries());
    let idx = 0;
    const workers = Array.from({ length: Math.min(concurrency, entries.length) }, async () => {
      while (idx < entries.length) {
        if (isDisposed()) return;
        const [url, list] = entries[idx++];
        const base = await fetchBase(url);
        if (!base || isDisposed()) continue;
        placeBucket(targetGroup, url, list, base);
      }
    });
    await Promise.all(workers);
  };

  // P0: Load Bay 04 spawn props immediately (concurrency 4), then P1: defer Switchyard props until after P0 finishes!
  void runUrlPool(bayGroup, bayByUrl, 4).then(() =>
    assetLibrary.waitForP0().then(() => {
      if (isDisposed()) return;
      return runUrlPool(yardGroup, yardByUrl, 4);
    })
  );
}

/**
 * PROJECT NIGHT TERROR: Disturbing desaturated quarantine graffiti, smeared dried-blood
 * handprints, and desperate survivor tally marks (zero external downloads).
 */
function buildHorrorGraffiti(
  root: THREE.Group,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  trackMat: <T extends THREE.Material>(m: T) => T,
  trackTex: <T extends THREE.Texture>(t: T) => T
): void {
  const mkGraffiti = (
    w: number,
    h: number,
    draw: (ctx: CanvasRenderingContext2D, cw: number, ch: number) => void
  ): THREE.MeshBasicMaterial => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d')!;
    ctx.clearRect(0, 0, w, h);
    draw(ctx, w, h);
    const t = trackTex(new THREE.CanvasTexture(c));
    t.colorSpace = THREE.SRGBColorSpace;
    return trackMat(
      new THREE.MeshBasicMaterial({
        map: t,
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      })
    );
  };

  // 1) Restrained faded quarantine stencil beside sealed gate (no cheesy Halloween blood-drip text!)
  const dontOpenMat = mkGraffiti(512, 256, (ctx) => {
    ctx.strokeStyle = 'rgba(180, 170, 152, 0.28)';
    ctx.lineWidth = 4;
    ctx.strokeRect(48, 68, 416, 120);
    ctx.fillStyle = 'rgba(188, 176, 158, 0.38)';
    ctx.font = 'bold 46px "Oswald", "Arial Narrow", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SECTOR 04 · SEALED', 256, 124);
    ctx.fillStyle = 'rgba(156, 142, 126, 0.28)';
    ctx.font = 'bold 22px ui-monospace, monospace';
    ctx.fillText('BIO-CONTAINMENT PROTOCOL', 256, 162);
  });
  const m1 = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.65, 0.82)), dontOpenMat);
  m1.position.set(0.58, 2.75, -6.61);
  root.add(m1);

  // 2) Desperate scratched tally marks flanking the South breach window
  const tallyMat = mkGraffiti(512, 256, (ctx) => {
    ctx.strokeStyle = 'rgba(196, 186, 168, 0.34)';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    const drawGroup = (gx: number, gy: number, slash: boolean) => {
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.moveTo(gx + i * 20, gy + (i % 2) * 5);
        ctx.lineTo(gx + i * 20 + Math.sin(i * 1.9) * 5, gy + 82);
        ctx.stroke();
      }
      if (slash) {
        ctx.beginPath();
        ctx.moveTo(gx - 10, gy + 68);
        ctx.lineTo(gx + 76, gy + 16);
        ctx.stroke();
      }
    };
    drawGroup(70, 56, true);
    drawGroup(198, 60, true);
    drawGroup(326, 54, false);
    ctx.fillStyle = 'rgba(148, 138, 122, 0.25)';
    ctx.font = 'bold 26px ui-monospace, monospace';
    ctx.fillText('DAYS WITHOUT RELIEF', 92, 198);
  });
  const m2 = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.6, 0.8)), tallyMat);
  m2.position.set(2.85, 1.55, 10.61);
  m2.rotation.y = Math.PI;
  root.add(m2);

  // 3) Stretched dried blood drag smear & handprints near West window breach
  const smearMat = mkGraffiti(512, 256, (ctx) => {
    for (let s = 0; s < 5; s++) {
      const g = ctx.createLinearGradient(60, 40 + s * 34, 460, 62 + s * 34);
      g.addColorStop(0, 'rgba(68, 9, 11, 0.62)');
      g.addColorStop(0.55, 'rgba(56, 8, 10, 0.28)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(60, 34 + s * 34, 400, 14 + (s % 2) * 8);
    }
    // Palm smear cluster
    ctx.fillStyle = 'rgba(58, 7, 9, 0.52)';
    ctx.beginPath();
    ctx.ellipse(96, 126, 36, 46, -0.2, 0, Math.PI * 2);
    ctx.fill();
  });
  const m3 = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.85, 0.92)), smearMat);
  m3.position.set(-10.58, 1.25, -0.4);
  m3.rotation.y = Math.PI / 2;
  root.add(m3);

  // 4) Faded military evacuation warning beside Freight gate
  const evacMat = mkGraffiti(512, 256, (ctx) => {
    ctx.strokeStyle = 'rgba(202, 138, 4, 0.36)';
    ctx.lineWidth = 8;
    ctx.strokeRect(20, 46, 472, 164);
    ctx.fillStyle = 'rgba(202, 138, 4, 0.40)';
    ctx.font = 'bold 52px "Oswald", "Arial Narrow", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('EVACUATE', 256, 118);
    ctx.font = 'bold 28px ui-monospace, monospace';
    ctx.fillStyle = 'rgba(180, 162, 136, 0.34)';
    ctx.fillText('SECTOR 07 · LOST', 256, 166);
  });
  const m4 = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.5, 0.72)), evacMat);
  m4.position.set(8.8, 2.35, -6.61);
  root.add(m4);
}

/**
 * Damaged CRT security monitoring console pushed flush against the East depot wall
 * (completely clear of kiting lanes!). Emits eerie cold cyan phosphor glow like *Alien: Isolation*.
 */
function buildSecurityTerminal(
  root: THREE.Group,
  darkIronMat: THREE.Material,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  trackMat: <T extends THREE.Material>(m: T) => T,
  trackTex: <T extends THREE.Texture>(t: T) => T
): { light: THREE.PointLight; screenMat: THREE.MeshBasicMaterial } {
  const g = new THREE.Group();
  g.position.set(10.05, 0, -1.6);
  g.rotation.y = -Math.PI / 2;

  const desk = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.55, 0.86, 0.72)), darkIronMat);
  desk.position.y = 0.43;
  g.add(desk);

  const housing = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.68, 0.56, 0.48)), darkIronMat);
  housing.position.set(-0.18, 1.14, -0.06);
  housing.rotation.y = 0.14;
  g.add(housing);

  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 192;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#041718';
  ctx.fillRect(0, 0, 256, 192);
  ctx.strokeStyle = 'rgba(45, 212, 191, 0.55)';
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 8, 240, 176);
  ctx.fillStyle = '#5eead4';
  ctx.font = 'bold 20px ui-monospace, monospace';
  ctx.fillText('CAM 04 // OFFLINE', 20, 42);
  ctx.fillStyle = '#f87171';
  ctx.fillText('BIO-HAZARD ALERT', 20, 80);
  ctx.fillStyle = 'rgba(94, 234, 212, 0.55)';
  ctx.font = '14px ui-monospace, monospace';
  ctx.fillText('LOCKDOWN: ACTIVE', 20, 118);
  ctx.fillText('DO NOT ENTER BAY', 20, 140);
  ctx.fillText('SIG: 0x004F-DEAD', 20, 166);
  // Subtle CRT scanlines
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  for (let y = 0; y < 192; y += 4) ctx.fillRect(0, y, 256, 1);

  const screenTex = trackTex(new THREE.CanvasTexture(c));
  screenTex.colorSpace = THREE.SRGBColorSpace;
  const screenMat = trackMat(new THREE.MeshBasicMaterial({ map: screenTex, color: 0x62f0dc }));
  const screen = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.56, 0.42)), screenMat);
  screen.position.set(-0.18, 1.14, 0.19);
  screen.rotation.y = 0.14;
  g.add(screen);

  // Subtle amber status keyboard LEDs
  const kb = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.52, 0.04, 0.22)), darkIronMat);
  kb.position.set(0.05, 0.88, 0.18);
  g.add(kb);

  const light = new THREE.PointLight(0x2dd4bf, 3.2, 6.8, 1.8);
  light.position.set(-0.12, 1.2, 0.72);
  g.add(light);

  root.add(g);
  return { light, screenMat };
}

/**
 * Overhead rotating crimson emergency lockdown beacon mounted above the north divider.
 * Sweeps translucent light cones through dust & fog during blackouts and Round 5+.
 */
function buildEmergencyLockdownBeacon(
  root: THREE.Group,
  darkIronMat: THREE.Material,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  trackMat: <T extends THREE.Material>(m: T) => T
): {
  pivot: THREE.Group;
  light: THREE.PointLight;
  coneMat: THREE.MeshBasicMaterial;
  glowMat: THREE.MeshBasicMaterial;
} {
  const mount = new THREE.Group();
  mount.position.set(0, 4.48, -6.32);

  const plate = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.46, 0.46, 0.14)), darkIronMat);
  mount.add(plate);

  const glowMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x6b1414 }));
  const dome = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.11, 0.14, 0.22, 10)), glowMat);
  dome.rotation.x = Math.PI / 2;
  dome.position.z = 0.14;
  mount.add(dome);

  // Soft compact industrial glow (no goofy giant floating red triangle cones!)
  const pivot = new THREE.Group();
  pivot.position.z = 0.2;
  const coneMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xdc2626,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
    })
  );
  const guardRing = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.16, 0.015, 6, 12)), darkIronMat);
  guardRing.position.z = -0.02;
  pivot.add(guardRing);
  mount.add(pivot);

  const light = new THREE.PointLight(0xdc2626, 2.5, 18, 1.5);
  light.position.set(0, -0.35, 1.25);
  mount.add(light);

  root.add(mount);
  return { pivot, light, coneMat, glowMat };
}

function buildHangingChains(
  root: THREE.Group,
  darkIronMat: THREE.Material,
  swayingChains: { mesh: THREE.Object3D; phase: number }[],
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T
): void {
  const linkGeo = trackGeo(new THREE.BoxGeometry(0.032, 0.14, 0.032));
  const spots = [
    { x: -2.6, z: 3.4, len: 1.4 },
    { x: 2.8, z: 1.2, len: 1.7 },
    { x: -6.9, z: -1.6, len: 1.2 },
    { x: 6.9, z: -2.4, len: 1.5 },
  ];
  spots.forEach((s, idx) => {
    const pivot = new THREE.Group();
    pivot.position.set(s.x, 5.25, s.z);
    const links = Math.max(4, Math.floor(s.len / 0.15));
    // Single InstancedMesh per chain (replaces 40 individual draw calls with 4!)
    const inst = new THREE.InstancedMesh(linkGeo, darkIronMat, links);
    const _cd = new THREE.Object3D();
    for (let i = 0; i < links; i++) {
      _cd.position.set(0, -i * 0.15 - 0.08, 0);
      _cd.rotation.set(0, (i % 2) * (Math.PI / 2), 0);
      _cd.updateMatrix();
      inst.setMatrixAt(i, _cd.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
    pivot.add(inst);
    root.add(pivot);
    swayingChains.push({ mesh: pivot, phase: idx * 1.75 });
  });
}

function buildOuterHorrorHorizon(
  root: THREE.Group,
  darkIronMat: THREE.Material,
  smokePlumes: { mesh: THREE.Mesh; baseY: number; phase: number }[],
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  trackMat: <T extends THREE.Material>(m: T) => T,
  trackTex: <T extends THREE.Texture>(t: T) => T
): void {
  // Corroded perimeter chain-link fence posts silhouettes beyond the Switchyard walls
  const postGeo = trackGeo(new THREE.CylinderGeometry(0.055, 0.065, 3.8, 6));
  const railGeo = trackGeo(new THREE.BoxGeometry(36, 0.06, 0.06));
  const fenceGroup = new THREE.Group();
  // Outer perimeter fence posts as 1 InstancedMesh (saves 10 draw calls!)
  const postXs: number[] = [];
  for (let x = -17.5; x <= 17.5; x += 3.5) postXs.push(x);
  const postInst = new THREE.InstancedMesh(postGeo, darkIronMat, postXs.length);
  const _pd = new THREE.Object3D();
  postXs.forEach((x, idx) => {
    _pd.position.set(x, 4.9, -23.1);
    _pd.updateMatrix();
    postInst.setMatrixAt(idx, _pd.matrix);
  });
  postInst.instanceMatrix.needsUpdate = true;
  fenceGroup.add(postInst);
  const topRail = new THREE.Mesh(railGeo, darkIronMat);
  topRail.position.set(0, 6.75, -23.1);
  fenceGroup.add(topRail);
  root.add(fenceGroup);

  // Soft rising dark ash smoke plumes far beyond the facility smokestacks
  const sc = document.createElement('canvas');
  sc.width = 128;
  sc.height = 128;
  const sctx = sc.getContext('2d')!;
  const sg = sctx.createRadialGradient(64, 64, 6, 64, 64, 60);
  sg.addColorStop(0, 'rgba(18, 20, 26, 0.68)');
  sg.addColorStop(0.55, 'rgba(14, 16, 22, 0.34)');
  sg.addColorStop(1, 'rgba(0,0,0,0)');
  sctx.fillStyle = sg;
  sctx.fillRect(0, 0, 128, 128);
  const smokeTex = trackTex(new THREE.CanvasTexture(sc));
  smokeTex.colorSpace = THREE.SRGBColorSpace;
  const smokeMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: smokeTex,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  const plumeGeo = trackGeo(new THREE.PlaneGeometry(9.5, 9.5));
  const origins = [
    { x: -16, y: 26, z: -39 },
    { x: 18, y: 29, z: -38 },
  ];
  origins.forEach((o, i) => {
    const m = new THREE.Mesh(plumeGeo, smokeMat);
    m.userData.nzNoBatch = true;
    m.position.set(o.x, o.y, o.z);
    root.add(m);
    smokePlumes.push({ mesh: m, baseY: o.y, phase: i * 2.4 });
  });
}

/**
 * OPERATION BLACK VEIL — Builds distinct Late-1980s Eastern European facility zones:
 * 01. Loading Bay 04 evacuation queue stanchion rails (foreground depth & sightline framing)
 * 02. Admin / Dispatch Block aged cream floor + wired-glass dispatch partition + sign
 * 03. Quarantine Ward surgical-green floor + wired-glass observation partition + sign
 * 07. Maintenance Tunnel low overhead steam pipes + dim amber bulkhead light
 * 08. Central Containment Chamber brutalist concrete lintel framing Pack-a-Punch vault
 */
function buildBlackVeilZones(
  root: THREE.Group,
  tex: TextureFactory,
  darkIronMat: THREE.Material,
  _fluorMat: THREE.Material,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  trackMat: <T extends THREE.Material>(m: T) => T,
  trackTex: <T extends THREE.Texture>(t: T) => T
): void {
  // Shared wired-glass translucent material (frosted green-grey safety glass w/ diamond wire mesh!)
  const wgCanvas = document.createElement('canvas');
  wgCanvas.width = 128; wgCanvas.height = 128;
  const wgc = wgCanvas.getContext('2d')!;
  wgc.fillStyle = 'rgba(128, 152, 146, 0.24)';
  wgc.fillRect(0, 0, 128, 128);
  wgc.strokeStyle = 'rgba(42, 48, 52, 0.55)';
  wgc.lineWidth = 2;
  for (let i = -128; i < 256; i += 24) {
    wgc.beginPath(); wgc.moveTo(i, 0); wgc.lineTo(i + 128, 128); wgc.stroke();
    wgc.beginPath(); wgc.moveTo(i + 128, 0); wgc.lineTo(i, 128); wgc.stroke();
  }
  const wgTex = trackTex(new THREE.CanvasTexture(wgCanvas));
  wgTex.wrapS = THREE.RepeatWrapping; wgTex.wrapT = THREE.RepeatWrapping;
  wgTex.repeat.set(3, 1.5);
  wgTex.colorSpace = THREE.SRGBColorSpace;
  const wiredGlassMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: wgTex,
      transparent: true,
      opacity: 0.62,
      roughness: 0.28,
      metalness: 0.25,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );

  // 03. QUARANTINE WARD surgical-green floor zone (x: -10.6..-4.4, z: -6.7..-1.1)
  const wardFloor = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(6.2, 5.6)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x2c423a, roughness: 0.62, metalness: 0.14 }))
  );
  wardFloor.rotation.x = -Math.PI / 2;
  wardFloor.position.set(-7.5, 0.011, -3.9);
  wardFloor.receiveShadow = true;
  root.add(wardFloor);

  // 02. ADMIN / DISPATCH aged institutional cream-slate floor zone (x: 4.4..10.6, z: -6.7..-1.1)
  const adminFloor = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(6.2, 5.6)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x464236, roughness: 0.72, metalness: 0.08 }))
  );
  adminFloor.rotation.x = -Math.PI / 2;
  adminFloor.position.set(7.5, 0.011, -3.9);
  adminFloor.receiveShadow = true;
  root.add(adminFloor);

  // Wired-glass observation / dispatch partitions sitting flush atop the y=1.1m concrete half-walls
  const buildPartition = (cx: number, signTitle: string, signSub: string, accent: string) => {
    const pg = new THREE.Group();
    pg.position.set(cx, 1.1, -1.1);
    const frameW = 3.85;
    const frameH = 1.65;
    // Steel sill, top rail, end posts & 2 center mullions
    const hBarGeo = trackGeo(new THREE.BoxGeometry(frameW, 0.08, 0.16));
    const bot = new THREE.Mesh(hBarGeo, darkIronMat); bot.position.y = 0.04; pg.add(bot);
    const top = new THREE.Mesh(hBarGeo, darkIronMat); top.position.y = frameH; pg.add(top);
    const vBarGeo = trackGeo(new THREE.BoxGeometry(0.08, frameH, 0.14));
    for (const mx of [-frameW / 2 + 0.04, -0.65, 0.65, frameW / 2 - 0.04]) {
      const m = new THREE.Mesh(vBarGeo, darkIronMat);
      m.position.set(mx, frameH / 2, 0);
      pg.add(m);
    }
    const pane = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(frameW - 0.12, frameH - 0.1)), wiredGlassMat);
    pane.position.y = frameH / 2;
    pg.add(pane);

    // Overhead weathered enamel zone header plate
    const sTex = tex.makeStencilSign(signTitle, signSub, '#161a1c', accent);
    const sign = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(2.15, 0.56)),
      trackMat(new THREE.MeshBasicMaterial({ map: sTex }))
    );
    sign.position.set(0, frameH + 0.42, 0.09);
    pg.add(sign);
    root.add(pg);
  };
  buildPartition(-9.05, 'WARD 03', 'ISOLATION · MEDICAL', '#3b7a62');
  buildPartition(9.05, 'DISPATCH 02', 'OPERATIONS · COMMS', '#a68b5b');

  // 01. LOADING BAY 04 Evacuation Queue Stanchion Rails flanking spawn aisle (clear sightlines!)
  const railMat = tex.rustyMetal;
  const postGeo = trackGeo(new THREE.CylinderGeometry(0.032, 0.038, 0.92, 6));
  const barGeo = trackGeo(new THREE.BoxGeometry(0.04, 0.04, 3.0));
  for (const sx of [-3.35, 3.35]) {
    for (const pz of [3.2, 4.7, 6.2]) {
      const post = new THREE.Mesh(postGeo, darkIronMat);
      post.position.set(sx, 0.46, pz);
      root.add(post);
    }
    const topBar = new THREE.Mesh(barGeo, railMat);
    topBar.position.set(sx, 0.88, 4.7);
    root.add(topBar);
    const midBar = new THREE.Mesh(barGeo, railMat);
    midBar.position.set(sx, 0.48, 4.7);
    root.add(midBar);
  }

  // 07. MAINTENANCE TUNNEL low overhead pipe runs along East Switchyard passage
  const tunPipeGeo = trackGeo(new THREE.CylinderGeometry(0.09, 0.09, 9.6, 8));
  for (const px of [13.5, 13.85]) {
    const p = new THREE.Mesh(tunPipeGeo, tex.rustyMetal);
    p.rotation.x = Math.PI / 2;
    p.position.set(px, 2.95, -14.8);
    root.add(p);
  }

  // 08. CENTRAL CONTAINMENT CHAMBER brutalist concrete header beam framing Pack-a-Punch vault
  const vaultLintel = new THREE.Mesh(
    trackGeo(applyWorldBoxUVs(new THREE.BoxGeometry(5.6, 0.65, 1.4), 5.6, 0.65, 1.4, 2.6)),
    tex.darkConcreteWall
  );
  vaultLintel.position.set(0, 3.55, -21.2);
  vaultLintel.castShadow = true;
  root.add(vaultLintel);
}

/**
 * Merges static opaque non-interactive meshes sharing the exact same material & shadow flags
 * inside `root` into single BufferGeometries, slashing GPU draw calls with zero visual loss.
 */
export function batchStaticMeshes(
  root: THREE.Group,
  skipSet: Set<THREE.Object3D>
): { mergedGroups: number; collapsedMeshes: number } {
  root.updateMatrixWorld(true);
  const rootInv = new THREE.Matrix4().copy(root.matrixWorld).invert();

  const isSkipped = (obj: THREE.Object3D): boolean => {
    let cur: THREE.Object3D | null = obj;
    while (cur && cur !== root) {
      if (skipSet.has(cur) || cur.userData?.nzNoBatch) return true;
      cur = cur.parent;
    }
    return false;
  };

  interface Bucket {
    mat: THREE.Material;
    castShadow: boolean;
    receiveShadow: boolean;
    meshes: THREE.Mesh[];
  }
  const buckets = new Map<string, Bucket>();

  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh) || obj instanceof THREE.InstancedMesh) return;
    if (isSkipped(obj)) return;
    if (Array.isArray(obj.material) || obj.material.transparent) return;
    const geo = obj.geometry;
    if (!geo?.attributes?.position) return;

    const key = `${obj.material.uuid}|${obj.castShadow ? 1 : 0}|${obj.receiveShadow ? 1 : 0}`;
    let b = buckets.get(key);
    if (!b) {
      b = { mat: obj.material, castShadow: obj.castShadow, receiveShadow: obj.receiveShadow, meshes: [] };
      buckets.set(key, b);
    }
    b.meshes.push(obj);
  });

  const relMat = new THREE.Matrix4();
  let mergedGroups = 0;
  let collapsedMeshes = 0;

  for (const b of buckets.values()) {
    if (b.meshes.length < 2) continue;
    const geos: THREE.BufferGeometry[] = [];
    let ok = true;

    // Determine common attribute intersection (always position; add normal/uv if ALL share them)
    const hasNormal = b.meshes.every((m) => Boolean(m.geometry.attributes.normal));
    const hasUv = b.meshes.every((m) => Boolean(m.geometry.attributes.uv));

    for (const m of b.meshes) {
      const raw = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
      relMat.multiplyMatrices(rootInv, m.matrixWorld);
      raw.applyMatrix4(relMat);
      for (const attr of Object.keys(raw.attributes)) {
        if (attr === 'position') continue;
        if (attr === 'normal' && hasNormal) continue;
        if (attr === 'uv' && hasUv) continue;
        raw.deleteAttribute(attr);
      }
      if (!raw.attributes.position) {
        ok = false;
        raw.dispose();
        break;
      }
      geos.push(raw);
    }

    if (!ok || geos.length < 2) {
      for (const g of geos) g.dispose();
      continue;
    }

    const merged = mergeGeometries(geos, false);
    for (const g of geos) g.dispose();
    if (!merged) continue;

    const combined = new THREE.Mesh(merged, b.mat);
    combined.castShadow = b.castShadow;
    combined.receiveShadow = b.receiveShadow;
    combined.matrixAutoUpdate = false;
    combined.updateMatrix();
    root.add(combined);

    for (const m of b.meshes) {
      m.parent?.remove(m);
    }
    mergedGroups++;
    collapsedMeshes += b.meshes.length;
  }

  return { mergedGroups, collapsedMeshes };
}
