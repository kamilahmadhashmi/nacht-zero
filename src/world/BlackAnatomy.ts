import * as THREE from 'three';
import { MeshoptDecoder } from 'meshoptimizer';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { assetLibrary } from '../game/AssetLibrary';
import { bindHeightFogToObject } from '../render/HeightFogShader';
import type { TextureFactory } from './TextureFactory';

export interface AnatomyPlacement {
  url: string;
  key: string;
  room: 'bay' | 'yard' | 'sewer' | 'bio';
  targetHeight: number;
  x: number;
  y: number;
  z: number;
  rotY: number;
  rotX?: number;
  rotZ?: number;
}

export interface AnatomyDiagnostics {
  loaded: boolean;
  failed: string[];
  assetCount: number;
  visits: Record<string, number>;
  mutationsApplied: string[];
}

export interface BlackAnatomyHandles {
  group: THREE.Group;
  update: (
    worldTime: number,
    powerOn: boolean,
    blackout: number,
    playerX?: number,
    playerZ?: number,
    zoneId?: string,
    bayVisible?: boolean,
    yardVisible?: boolean,
    sewerVisible?: boolean,
    bioVisible?: boolean
  ) => void;
  forceVisit: (zoneId: string, count: number) => void;
  getDiagnostics: () => AnatomyDiagnostics;
  dispose: () => void;
}

/**
 * PROJECT OVERLORD — NZ-004: OPERATION BLACK ANATOMY
 * Cohesive environmental horror storytelling, original Blender 4.2.9 LTS hero assets,
 * 5 physically believable contamination patterns, localized chiaroscuro light cones,
 * and 4 subtle between-visit psychological mutations connecting the entire facility
 * around ONE fictional incident: "INCIDENT 04-B — SPECIMEN 07 TRANSIT BREACH".
 *
 * Performance contract:
 * - Lazy-loaded AFTER `assetLibrary.waitForP0()` (0 bytes added to initial P0 transfer!)
 * - Room-partitioned into bay/yard/sewer/bio groups matching NZ-003 portal visibility culling.
 * - Instanced contamination strips & shattered glass shards (single draw call each).
 */
export function buildBlackAnatomy(
  root: THREE.Group,
  tex: TextureFactory,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  trackMat: <T extends THREE.Material>(m: T) => T,
  trackTex: <T extends THREE.Texture>(t: T) => T
): BlackAnatomyHandles {
  const group = new THREE.Group();
  group.name = 'nz_black_anatomy';
  group.userData.nzNoBatch = true;
  root.add(group);

  const bayGroup = new THREE.Group();
  bayGroup.name = 'nz_anat_bay';
  bayGroup.userData.nzNoBatch = true;
  const yardGroup = new THREE.Group();
  yardGroup.name = 'nz_anat_yard';
  yardGroup.userData.nzNoBatch = true;
  const sewerGroup = new THREE.Group();
  sewerGroup.name = 'nz_anat_sewer';
  sewerGroup.userData.nzNoBatch = true;
  const bioGroup = new THREE.Group();
  bioGroup.name = 'nz_anat_bio';
  bioGroup.userData.nzNoBatch = true;
  group.add(bayGroup, yardGroup, sewerGroup, bioGroup);

  const roomGroups: Record<'bay' | 'yard' | 'sewer' | 'bio', THREE.Group> = {
    bay: bayGroup,
    yard: yardGroup,
    sewer: sewerGroup,
    bio: bioGroup,
  };

  let disposed = false;
  let loaded = false;
  let pendingLoads = 2;
  const failed: string[] = [];
  let assetCount = 0;

  // Track subtle between-visit mutation state (zero jumpscares!)
  const visits: Record<string, number> = { ward: 0, admin: 0, containment: 0, yard: 0 };
  let lastZone = '';
  const mutationsApplied = new Set<string>();
  const placedObjects = new Map<string, THREE.Object3D>();

  const makeCanvasTex = (
    w: number,
    h: number,
    draw: (ctx: CanvasRenderingContext2D, cw: number, ch: number) => void
  ): THREE.CanvasTexture => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d')!;
    draw(ctx, w, h);
    const t = trackTex(new THREE.CanvasTexture(c));
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };

  // =========================================================================
  // 1) 5 PHYSICALLY BELIEVABLE CONTAMINATION PATTERNS (shared procedural PBR)
  // =========================================================================
  // Pattern A: Dried arterial/venous drag trail with directional heel/palm streaks
  const arterialMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: makeCanvasTex(512, 256, (ctx, w, h) => {
        ctx.clearRect(0, 0, w, h);
        for (let s = 0; s < 7; s++) {
          const y = 26 + s * 30 + Math.sin(s * 2.3) * 11;
          const g = ctx.createLinearGradient(12, y, w - 12, y + 6);
          g.addColorStop(0, 'rgba(66, 8, 9, 0.85)');
          g.addColorStop(0.45, 'rgba(42, 5, 6, 0.56)');
          g.addColorStop(0.85, 'rgba(28, 4, 4, 0.22)');
          g.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = g;
          ctx.fillRect(12, y - 5, w - 24, 10 + (s % 3) * 5);
        }
        // Dark clotted focal pool at drag origin
        const pg = ctx.createRadialGradient(84, h * 0.5, 10, 84, h * 0.5, 76);
        pg.addColorStop(0, 'rgba(44, 4, 5, 0.92)');
        pg.addColorStop(0.65, 'rgba(62, 9, 10, 0.48)');
        pg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = pg;
        ctx.fillRect(0, 0, 190, h);
      }),
      transparent: true,
      roughness: 0.26,
      metalness: 0.08,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    })
  );

  // Pattern B: Carbon arc scorch + viscous machinery oil runoff (Generator Hall)
  const scorchOilMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: makeCanvasTex(256, 256, (ctx, w, h) => {
        ctx.clearRect(0, 0, w, h);
        const g = ctx.createRadialGradient(w / 2, h / 2, 12, w / 2, h / 2, 120);
        g.addColorStop(0, 'rgba(10, 10, 11, 0.94)');
        g.addColorStop(0.42, 'rgba(18, 16, 14, 0.72)');
        g.addColorStop(0.75, 'rgba(28, 22, 16, 0.28)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      }),
      transparent: true,
      roughness: 0.14,
      metalness: 0.45,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    })
  );

  // Pattern C: Mineral efflorescence & dark waterline tide band (Sewers / Cistern)
  const waterlineMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: makeCanvasTex(256, 128, (ctx, w, h) => {
        const g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, 'rgba(0,0,0,0)');
        g.addColorStop(0.24, 'rgba(148, 142, 124, 0.34)'); // salt mineral deposit line
        g.addColorStop(0.46, 'rgba(22, 26, 20, 0.68)');    // algae tide band
        g.addColorStop(1, 'rgba(10, 14, 12, 0.88)');       // wet saturated masonry
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      }),
      transparent: true,
      roughness: 0.24,
      metalness: 0.12,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    })
  );

  // Pattern D: High-touch grime darkening around blast-door jambs & wall switches
  const grimeTouchMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: makeCanvasTex(128, 256, (ctx, w, h) => {
        const g = ctx.createRadialGradient(w / 2, h * 0.52, 8, w / 2, h * 0.52, 92);
        g.addColorStop(0, 'rgba(12, 11, 10, 0.72)');
        g.addColorStop(0.55, 'rgba(22, 18, 15, 0.36)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      }),
      transparent: true,
      roughness: 0.92,
      metalness: 0.02,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    })
  );

  // Pattern E: Wet organic-mycelial bio-residue (Bio-Containment 04 & Sewer Nests)
  const bioResidueMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: makeCanvasTex(256, 256, (ctx, w, h) => {
        ctx.clearRect(0, 0, w, h);
        const g = ctx.createRadialGradient(w / 2, h / 2, 14, w / 2, h / 2, 118);
        g.addColorStop(0, 'rgba(28, 12, 18, 0.92)');
        g.addColorStop(0.45, 'rgba(18, 34, 30, 0.68)');
        g.addColorStop(0.8, 'rgba(12, 22, 20, 0.26)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      }),
      transparent: true,
      roughness: 0.14,
      metalness: 0.24,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    })
  );

  const flatQuad = trackGeo(new THREE.PlaneGeometry(1, 1));
  const addDecal = (
    parent: THREE.Group,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    sx: number,
    sz: number,
    rotX: number,
    rotY = 0,
    rotZ = 0
  ): THREE.Mesh => {
    const m = new THREE.Mesh(flatQuad, mat);
    m.position.set(x, y, z);
    m.rotation.set(rotX, rotY, rotZ);
    m.scale.set(sx, sz, 1);
    m.userData.nzNoBatch = true;
    parent.add(m);
    return m;
  };

  // --- QUARANTINE WARD CONTAMINATION & FRANTIC ESCAPE MARKS ---
  addDecal(bayGroup, arterialMat, -6.95, 0.017, -3.55, 2.5, 1.3, -Math.PI / 2, 0, 1.35);
  const wardFreshSmear = addDecal(bayGroup, arterialMat, -8.0, 0.019, -3.85, 1.7, 0.95, -Math.PI / 2, 0, 0.42);
  wardFreshSmear.visible = false; // Visit 2 mutation!

  // --- LOADING BAY 04 EVACUATION STAGING & CHALK TRIAGE ---
  const triageMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: makeCanvasTex(512, 256, (ctx, w, h) => {
        ctx.clearRect(0, 0, w, h);
        ctx.strokeStyle = 'rgba(204, 178, 118, 0.44)';
        ctx.lineWidth = 6;
        ctx.strokeRect(24, 34, 210, 188);
        ctx.fillStyle = 'rgba(204, 178, 118, 0.52)';
        ctx.font = 'bold 48px "Oswald", sans-serif';
        ctx.fillText('T-04', 70, 108);
        ctx.font = 'bold 24px ui-monospace, monospace';
        ctx.fillText('ISOLATE · RED', 44, 162);
        ctx.strokeStyle = 'rgba(168, 42, 38, 0.52)';
        ctx.beginPath(); ctx.moveTo(278, 48); ctx.lineTo(476, 206); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(476, 48); ctx.lineTo(278, 206); ctx.stroke();
      }),
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    })
  );
  addDecal(bayGroup, triageMat, -2.5, 0.018, 3.6, 2.6, 1.3, -Math.PI / 2, 0, -0.06);
  addDecal(bayGroup, arterialMat, -4.6, 0.018, -5.2, 2.8, 1.25, -Math.PI / 2, 0, 1.52);

  // High-touch grime darkening around blast-door jambs & breaker lever
  addDecal(bayGroup, grimeTouchMat, -7.25, 1.35, -6.58, 0.72, 1.4, 0, 0, 0);
  addDecal(bayGroup, grimeTouchMat, -2.75, 1.35, -6.58, 0.72, 1.4, 0, 0, 0);
  addDecal(bayGroup, grimeTouchMat, 2.75, 1.35, -6.58, 0.72, 1.4, 0, 0, 0);
  addDecal(bayGroup, grimeTouchMat, 7.25, 1.35, -6.58, 0.72, 1.4, 0, 0, 0);

  // --- GENERATOR HALL: CARBON ARC SCORCH, OIL RUNOFF & FORCED PASSAGE ---
  addDecal(bayGroup, scorchOilMat, 1.45, 0.018, -5.25, 2.8, 2.4, -Math.PI / 2, 0, 0.25);
  addDecal(bayGroup, scorchOilMat, 2.25, 1.58, -6.56, 1.45, 1.65, 0, 0, 0);
  addDecal(bayGroup, arterialMat, 0.85, 0.018, -4.8, 2.1, 0.9, -Math.PI / 2, 0, 0.72);

  // --- BOXCAR INTERIOR: FRESH CLAW SCRATCHES (Visit 2 reveal!) ---
  const scratchMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: makeCanvasTex(256, 128, (ctx) => {
        ctx.clearRect(0, 0, 256, 128);
        ctx.strokeStyle = 'rgba(182, 174, 162, 0.56)';
        ctx.lineWidth = 4;
        for (let i = 0; i < 4; i++) {
          ctx.beginPath();
          ctx.moveTo(28 + i * 24, 18);
          ctx.quadraticCurveTo(96 + i * 18, 62, 162 + i * 16, 108);
          ctx.stroke();
        }
      }),
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    })
  );
  addDecal(yardGroup, scratchMat, -1.9, 1.45, -16.42, 1.4, 0.72, 0, 0, 0);
  const boxcarVisitScratch = addDecal(yardGroup, scratchMat, 1.6, 1.25, -16.42, 1.3, 0.65, 0, 0, 0.22);
  boxcarVisitScratch.visible = false;

  // --- SEWERS: INSTANCED WATERLINE MINERAL TIDE BANDS (1 draw call!) ---
  const tideCoords: { x: number; z: number; sx: number; ry: number }[] = [
    { x: -21.0, z: -20.84, sx: 8.0, ry: 0 },
    { x: -21.0, z: -17.16, sx: 8.0, ry: Math.PI },
    { x: -28.84, z: -23.0, sx: 16.0, ry: Math.PI / 2 },
    { x: -25.16, z: -25.0, sx: 8.0, ry: -Math.PI / 2 },
    { x: -27.0, z: -13.16, sx: 4.0, ry: 0 },
    { x: -12.0, z: -32.84, sx: 28.0, ry: 0 },
    { x: -11.0, z: -29.16, sx: 26.0, ry: Math.PI },
    { x: -11.0, z: -36.84, sx: 4.0, ry: 0 },
  ];
  const tideInst = new THREE.InstancedMesh(flatQuad, waterlineMat, tideCoords.length);
  tideInst.userData.nzNoBatch = true;
  const dummy = new THREE.Object3D();
  tideCoords.forEach((tc, i) => {
    dummy.position.set(tc.x, 0.34, tc.z);
    dummy.rotation.set(0, tc.ry, 0);
    dummy.scale.set(tc.sx, 0.72, 1);
    dummy.updateMatrix();
    tideInst.setMatrixAt(i, dummy.matrix);
  });
  tideInst.instanceMatrix.needsUpdate = true;
  tideInst.computeBoundingSphere();
  tideInst.frustumCulled = true;
  sewerGroup.add(tideInst);

  // Sewer biological residue creeping out of Cistern & North Sump
  addDecal(sewerGroup, bioResidueMat, -27.0, 0.024, -14.6, 3.0, 2.8, -Math.PI / 2, 0, 0.3);
  addDecal(sewerGroup, bioResidueMat, -11.0, 0.024, -35.2, 2.8, 2.6, -Math.PI / 2, 0, -0.4);
  addDecal(sewerGroup, arterialMat, -24.0, 0.024, -19.0, 3.2, 1.35, -Math.PI / 2, 0, 0.04);

  // --- BIO-CONTAINMENT 04: BREACH RESIDUE + SHATTERED GLASS SHARDS (1 draw call!) ---
  const bioBreachPool = addDecal(bioGroup, bioResidueMat, 24.8, 0.025, -29.2, 3.6, 3.4, -Math.PI / 2, 0, 0.6);
  const shardGeo = trackGeo(new THREE.OctahedronGeometry(0.06, 0));
  const shardMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x5ea8a2,
      roughness: 0.14,
      metalness: 0.15,
      transparent: true,
      opacity: 0.62,
    })
  );
  const shardCount = 26;
  const shardInst = new THREE.InstancedMesh(shardGeo, shardMat, shardCount);
  shardInst.userData.nzNoBatch = true;
  for (let i = 0; i < shardCount; i++) {
    const ang = i * 2.39996;
    const rad = 0.65 + (i % 7) * 0.28;
    dummy.position.set(24.2 + Math.cos(ang) * rad, 0.02, -29.8 + Math.sin(ang) * rad);
    dummy.rotation.set(i * 0.7, i * 1.1, i * 0.5);
    dummy.scale.set(0.8 + (i % 3) * 0.4, 0.18, 1.4 + (i % 4) * 0.35);
    dummy.updateMatrix();
    shardInst.setMatrixAt(i, dummy.matrix);
  }
  shardInst.instanceMatrix.needsUpdate = true;
  shardInst.computeBoundingSphere();
  shardInst.frustumCulled = true;
  bioGroup.add(shardInst);

  // =========================================================================
  // 2) ENVIRONMENTAL STORYTELLING SIGNAGE (INCIDENT 04-B — ZERO FLOATING TEXT!)
  // =========================================================================
  const makeBoard = (
    parent: THREE.Group,
    w: number,
    h: number,
    x: number,
    y: number,
    z: number,
    rotY: number,
    draw: (ctx: CanvasRenderingContext2D, cw: number, ch: number) => void
  ): THREE.MeshBasicMaterial => {
    const tex = makeCanvasTex(512, 256, draw);
    const mat = trackMat(new THREE.MeshBasicMaterial({ map: tex, transparent: false }));
    const m = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(w, h)), mat);
    m.position.set(x, y, z);
    m.rotation.y = rotY;
    m.userData.nzNoBatch = true;
    parent.add(m);
    return mat;
  };

  // Ward medical ledger plaque (physical board mounted on north brick wall)
  const wardLedgerTexV1 = makeCanvasTex(512, 256, (ctx, w, h) => {
    ctx.fillStyle = '#1b201e'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#5c6e66'; ctx.lineWidth = 8; ctx.strokeRect(10, 10, w - 20, h - 20);
    ctx.fillStyle = '#c8d0c8'; ctx.font = 'bold 30px ui-monospace, monospace';
    ctx.fillText('WARD 03 · ISOLATION LOG', 30, 56);
    ctx.fillStyle = '#9aa8a0'; ctx.font = '22px ui-monospace, monospace';
    ctx.fillText('SUBJECT 07 : DECEASED 03:14', 34, 114);
    ctx.fillText('STILL BREATHING   : 03:49', 34, 154);
    ctx.fillStyle = '#b44844'; ctx.font = 'bold 26px ui-monospace, monospace';
    ctx.fillText('DOOR UNLATCHED    : 04:02', 34, 206);
  });
  const wardLedgerBoard = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(1.45, 0.72)),
    trackMat(new THREE.MeshBasicMaterial({ map: wardLedgerTexV1 }))
  );
  wardLedgerBoard.position.set(-5.75, 2.05, -6.56);
  wardLedgerBoard.userData.nzNoBatch = true;
  bayGroup.add(wardLedgerBoard);

  // Dispatch contradictory casualty board (Visit 2 reveals red revision!)
  const dispatchTexV1 = makeCanvasTex(512, 256, (ctx, w, h) => {
    ctx.fillStyle = '#241f18'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#6c5a44'; ctx.lineWidth = 10; ctx.strokeRect(10, 10, w - 20, h - 20);
    ctx.fillStyle = '#d4c8b0'; ctx.font = 'bold 28px "Oswald", sans-serif';
    ctx.fillText('EVACUATION LEDGER · INCIDENT 04-B', 32, 54);
    ctx.fillStyle = '#a89f8e'; ctx.font = '24px ui-monospace, monospace';
    ctx.fillText('WARD     : 00   TRANSIT : 14', 36, 114);
    ctx.fillText('RECOVERED: 00   SEALED  : CAR 04', 36, 156);
    ctx.fillStyle = '#8d7a62'; ctx.font = '18px ui-monospace, monospace';
    ctx.fillText('STATUS: AWAITING RAIL DISPATCH', 36, 206);
  });
  const dispatchTexV2 = makeCanvasTex(512, 256, (ctx, w, h) => {
    ctx.fillStyle = '#241f18'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#6c5a44'; ctx.lineWidth = 10; ctx.strokeRect(10, 10, w - 20, h - 20);
    ctx.fillStyle = '#d4c8b0'; ctx.font = 'bold 28px "Oswald", sans-serif';
    ctx.fillText('EVACUATION LEDGER · INCIDENT 04-B', 32, 54);
    ctx.fillStyle = '#a89f8e'; ctx.font = '24px ui-monospace, monospace';
    ctx.fillText('WARD     : 00   TRANSIT : 14', 36, 114);
    ctx.fillText('RECOVERED: 00   SEALED  : CAR 04', 36, 156);
    ctx.strokeStyle = '#c83430'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(240, 148); ctx.lineTo(465, 148); ctx.stroke();
    ctx.fillStyle = '#dc443e'; ctx.font = 'bold 26px ui-monospace, monospace';
    ctx.fillText('COUNT UPDATED: 1 MISSING', 36, 210);
  });
  const dispatchMat = trackMat(new THREE.MeshBasicMaterial({ map: dispatchTexV1 }));
  const dispatchBoard = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.75, 0.88)), dispatchMat);
  dispatchBoard.position.set(8.35, 1.48, -6.57);
  dispatchBoard.userData.nzNoBatch = true;
  bayGroup.add(dispatchBoard);

  // NZ-004C: Quarantine Ward X-Ray lightbox radiograph (abnormal segmented ribcage!)
  makeBoard(bayGroup, 0.92, 0.68, -10.55, 1.92, -5.58, Math.PI / 2, (ctx, w, h) => {
    ctx.fillStyle = '#0c181a'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#6898a0'; ctx.lineWidth = 10; ctx.strokeRect(8, 8, w - 16, h - 16);
    const glow = ctx.createRadialGradient(w * 0.5, h * 0.52, 14, w * 0.5, h * 0.52, 220);
    glow.addColorStop(0, 'rgba(130, 210, 220, 0.32)');
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = glow; ctx.fillRect(0, 0, w, h);
    // Ghostly spine & asymmetric flared ribs
    ctx.strokeStyle = 'rgba(206, 236, 240, 0.78)'; ctx.lineWidth = 10;
    ctx.beginPath(); ctx.moveTo(w * 0.5, 34); ctx.quadraticCurveTo(w * 0.54, h * 0.5, w * 0.48, h - 30); ctx.stroke();
    ctx.lineWidth = 6;
    for (let i = 0; i < 6; i++) {
      const y = 66 + i * 24;
      const rw = 62 + Math.sin(i * 0.65) * 38;
      ctx.beginPath(); ctx.moveTo(w * 0.5 - rw, y + 12); ctx.quadraticCurveTo(w * 0.5, y - 16, w * 0.5 + rw * (i === 3 ? 1.24 : 1.0), y + 18); ctx.stroke();
    }
    ctx.fillStyle = '#d44842'; ctx.font = 'bold 20px ui-monospace, monospace';
    ctx.fillText('ANOMALY 07', 26, 40);
  });

  // NZ-004C: Grounded industrial fluorescent maintenance fixture over Generator vessels (flush on north wall!) + Boxcar breach beacon
  const genHood = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(2.8, 0.14, 0.24)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x2c3034, roughness: 0.72, metalness: 0.55 }))
  );
  genHood.position.set(1.35, 3.86, -6.38);
  genHood.userData.nzNoBatch = true;
  bayGroup.add(genHood);
  const sodiumBarMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xf4c47a }));
  const genBar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.52, 0.06, 0.12)), sodiumBarMat);
  genBar.position.set(1.35, 3.78, -6.36);
  genBar.userData.nzNoBatch = true;
  bayGroup.add(genBar);
  const boxBeacon = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.11, 10, 8)),
    trackMat(new THREE.MeshBasicMaterial({ color: 0xe63a30 }))
  );
  boxBeacon.position.set(2.35, 2.52, -15.2);
  boxBeacon.userData.nzNoBatch = true;
  yardGroup.add(boxBeacon);

  // Dispatch East wall directive
  makeBoard(bayGroup, 1.35, 0.68, 10.56, 1.88, -3.55, -Math.PI / 2, (ctx, w, h) => {
    ctx.fillStyle = '#26231c'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#9c7834'; ctx.lineWidth = 10; ctx.strokeRect(10, 10, w - 20, h - 20);
    ctx.fillStyle = '#d4aa4c'; ctx.font = 'bold 34px "Oswald", sans-serif';
    ctx.fillText('DIRECTIVE 04-B', 32, 68);
    ctx.fillStyle = '#c4baa6'; ctx.font = 'bold 24px ui-monospace, monospace';
    ctx.fillText('DO NOT UNBOLT CAR 04', 32, 134);
    ctx.fillText('SEAL WEST RAIL GATE', 32, 178);
  });

  // Containment Boxcar interior waybill plaque (mounted flush on solid west-north interior wall!)
  makeBoard(yardGroup, 1.15, 0.56, -2.6, 1.62, -16.41, 0, (ctx, w, h) => {
    ctx.fillStyle = '#141512'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#52584c'; ctx.lineWidth = 8; ctx.strokeRect(10, 10, w - 20, h - 20);
    ctx.fillStyle = '#b4aea0'; ctx.font = 'bold 26px ui-monospace, monospace';
    ctx.fillText('CARGO : 1 ACTIVE', 34, 68);
    ctx.fillText('TEMP  : 4.0 C', 34, 118);
    ctx.fillStyle = '#9e3834'; ctx.font = 'bold 26px ui-monospace, monospace';
    ctx.fillText('FEEDING : DENIED', 34, 176);
  });

  // Bio-Containment 04 breach integrity diagnostic panel
  makeBoard(bioGroup, 2.2, 0.92, 27.0, 2.38, -32.72, 0, (ctx, w, h) => {
    ctx.fillStyle = '#071616'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#2d948a'; ctx.lineWidth = 8; ctx.strokeRect(10, 10, w - 20, h - 20);
    ctx.fillStyle = '#64dad0'; ctx.font = 'bold 28px ui-monospace, monospace';
    ctx.fillText('SPECIMEN 07 · CONTAINMENT', 32, 66);
    ctx.fillStyle = '#dc443e'; ctx.font = 'bold 46px ui-monospace, monospace';
    ctx.fillText('INTEGRITY: 0%', 32, 146);
    ctx.fillStyle = '#7ea8a4'; ctx.font = '20px ui-monospace, monospace';
    ctx.fillText('LOCKDOWN OVERRIDE · 04:17', 32, 206);
  });

  // Subtle feathered chiaroscuro light cones (zero harsh geometric cone edges!)
  const coneTex = makeCanvasTex(128, 256, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, 'rgba(255,255,255,0.14)');
    g.addColorStop(0.45, 'rgba(255,255,255,0.05)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    // Horizontal radial fade to soften silhouette edges cleanly
    ctx.globalCompositeOperation = 'destination-in';
    const hg = ctx.createLinearGradient(0, 0, w, 0);
    hg.addColorStop(0, 'rgba(0,0,0,0)');
    hg.addColorStop(0.28, 'rgba(255,255,255,1)');
    hg.addColorStop(0.72, 'rgba(255,255,255,1)');
    hg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = hg;
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'source-over';
  });
  const coneGeo = trackGeo(new THREE.ConeGeometry(1.75, 3.8, 12, 1, true));
  const addPoolCone = (parent: THREE.Group, x: number, y: number, z: number, color: number, opacity: number) => {
    const mat = trackMat(
      new THREE.MeshBasicMaterial({
        map: coneTex,
        color,
        transparent: true,
        opacity,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      })
    );
    const m = new THREE.Mesh(coneGeo, mat);
    m.position.set(x, y, z);
    m.userData.nzNoBatch = true;
    parent.add(m);
    return mat;
  };
  // Distinct institutional zone palette: restrained, grounded, zero cartoon cones!
  const wardConeMat = addPoolCone(bayGroup, -7.25, 2.75, -4.65, 0x6ba698, 0.12);     // Cold surgical slate-green
  const dispatchConeMat = addPoolCone(bayGroup, 8.65, 2.8, -2.8, 0xc89852, 0.11);    // Stale tungsten-ochre
  const bioConeMat = addPoolCone(bioGroup, 24.4, 2.65, -29.6, 0x35b0a6, 0.10);       // Clinical teal-void

  // =========================================================================
  // 3b) NZ-004B: SOFT CONTACT SHADOWS + SCATTERED DISPATCH PAPERS + SEWER DRIPS
  //     (Single InstancedMesh per room -> grounded AAA depth even without shadowMap!)
  // =========================================================================
  const contactShadowMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: makeCanvasTex(128, 128, (ctx, w, h) => {
        const g = ctx.createRadialGradient(w / 2, h / 2, 6, w / 2, h / 2, w / 2);
        g.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
        g.addColorStop(0.55, 'rgba(0, 0, 0, 0.34)');
        g.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      }),
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    })
  );
  const addContactShadows = (parent: THREE.Group, spots: [number, number, number, number][]) => {
    const inst = new THREE.InstancedMesh(flatQuad, contactShadowMat, spots.length);
    inst.userData.nzNoBatch = true;
    spots.forEach(([x, z, sx, sz], i) => {
      dummy.position.set(x, 0.012, z);
      dummy.rotation.set(-Math.PI / 2, 0, 0);
      dummy.scale.set(sx, sz, 1);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    });
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    inst.frustumCulled = true;
    parent.add(inst);
  };
  addContactShadows(bayGroup, [
    [-7.25, -4.65, 2.8, 1.8], // Ward exam table
    [-9.15, -4.45, 2.6, 1.8], // Ward hospital bed
    [-9.45, -2.15, 1.5, 1.5], // Ward restraint chair
    [-6.35, -4.25, 1.1, 1.1], // Ward surgical tray
    [-2.35, 2.55, 2.6, 1.5],  // Bay overturned stretcher
    [-1.95, -5.96, 2.2, 1.6], // Generator
    [-0.55, -5.85, 2.6, 1.7], // Gen manifold W
    [1.55, -5.92, 2.4, 1.8],  // Transformer
    [3.2, -5.95, 2.4, 1.7],   // Gen manifold E
    [9.05, -2.8, 2.4, 1.6],   // Dispatch desk
    [10.1, -5.1, 1.6, 1.6],   // Filing cabinet
    [-9.6, 8.6, 2.6, 2.2],    // Bay SW rubble
    [9.6, 8.6, 2.4, 2.0],     // Bay SE rubble
  ]);
  addContactShadows(sewerGroup, [
    [-27.0, -14.1, 2.8, 2.4], // Cistern jagged nest
    [-11.0, -35.8, 2.5, 2.2], // North Sump jagged nest
  ]);
  addContactShadows(bioGroup, [
    [24.2, -29.8, 2.8, 2.6],  // Ruptured canister
    [29.8, -29.6, 2.4, 2.4],  // Bell-jar specimen
    [25.4, -24.0, 1.3, 1.3],  // Bio surgical tray
    [29.6, -23.8, 1.5, 1.5],  // Bio restraint chair
  ]);

  // Scattered abandoned casualty papers & files across Dispatch Office floor (1 draw call!)
  const paperMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x766d5c,
      roughness: 0.96,
      metalness: 0.0,
      side: THREE.DoubleSide,
    })
  );
  const paperCount = 22;
  const paperInst = new THREE.InstancedMesh(flatQuad, paperMat, paperCount);
  paperInst.userData.nzNoBatch = true;
  for (let i = 0; i < paperCount; i++) {
    const px = 6.25 + ((i * 37) % 100) * 0.032 + Math.sin(i * 4.1) * 0.14;
    const pz = -4.7 + ((i * 53) % 100) * 0.028 + Math.cos(i * 2.9) * 0.12;
    dummy.position.set(px, 0.016, pz);
    dummy.rotation.set(-Math.PI / 2, 0, i * 1.9);
    dummy.scale.set(0.19 + (i % 3) * 0.04, 0.27 + (i % 2) * 0.05, 1);
    dummy.updateMatrix();
    paperInst.setMatrixAt(i, dummy.matrix);
  }
  paperInst.instanceMatrix.needsUpdate = true;
  paperInst.computeBoundingSphere();
  paperInst.frustumCulled = true;
  bayGroup.add(paperInst);

  // Irregular sewer dark algae/moisture vertical wall streaks breaking repetitive brickwork (1 draw call!)
  const algaeStreakSpots: [number, number, number][] = [
    [-19.5, -20.82, 0], [-22.8, -17.18, Math.PI], [-25.18, -23.8, -Math.PI / 2],
    [-28.82, -25.4, Math.PI / 2], [-28.82, -16.0, Math.PI / 2], [-25.18, -15.6, -Math.PI / 2],
    [-17.4, -32.82, 0], [-8.6, -29.18, Math.PI], [-2.4, -32.82, 0], [-12.82, -34.6, Math.PI / 2],
  ];
  const algaeStreakMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: makeCanvasTex(128, 256, (ctx, _w, h) => {
        const g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, 'rgba(14, 22, 16, 0.85)');
        g.addColorStop(0.55, 'rgba(18, 24, 18, 0.48)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.fillRect(24, 0, 80, h);
        ctx.fillStyle = 'rgba(10, 14, 10, 0.65)';
        ctx.fillRect(54, 0, 22, h * 0.9);
      }),
      transparent: true,
      roughness: 0.25,
      metalness: 0.1,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    })
  );
  const algaeInst = new THREE.InstancedMesh(flatQuad, algaeStreakMat, algaeStreakSpots.length);
  algaeInst.userData.nzNoBatch = true;
  algaeStreakSpots.forEach(([x, z, ry], i) => {
    dummy.position.set(x, 1.55, z);
    dummy.rotation.set(0, ry, 0);
    dummy.scale.set(1.25 + (i % 3) * 0.35, 2.8, 1);
    dummy.updateMatrix();
    algaeInst.setMatrixAt(i, dummy.matrix);
  });
  algaeInst.instanceMatrix.needsUpdate = true;
  algaeInst.computeBoundingSphere();
  algaeInst.frustumCulled = true;
  sewerGroup.add(algaeInst);

  // Subtle ambient AO corner skirting bands along Loading Bay / Ward / Dispatch floor-wall seams (1 draw call!)
  const skirtMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: makeCanvasTex(64, 128, (ctx, w, h) => {
        const g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, 'rgba(0,0,0,0)');
        g.addColorStop(1, 'rgba(0,0,0,0.68)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      }),
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    })
  );
  const skirtSpots: [number, number, number, number][] = [
    [-10.52, 2.0, 17.5, Math.PI / 2],
    [10.52, 2.0, 17.5, -Math.PI / 2],
    [0.0, -6.54, 21.2, 0],
    [0.0, 10.54, 21.2, Math.PI],
  ];
  const skirtInst = new THREE.InstancedMesh(flatQuad, skirtMat, skirtSpots.length);
  skirtInst.userData.nzNoBatch = true;
  skirtSpots.forEach(([x, z, sx, ry], i) => {
    dummy.position.set(x, 0.42, z);
    dummy.rotation.set(0, ry, 0);
    dummy.scale.set(sx, 0.85, 1);
    dummy.updateMatrix();
    skirtInst.setMatrixAt(i, dummy.matrix);
  });
  skirtInst.instanceMatrix.needsUpdate = true;
  skirtInst.computeBoundingSphere();
  skirtInst.frustumCulled = true;
  bayGroup.add(skirtInst);

  // =========================================================================
  // 4) 8 ORIGINAL BLENDER 4.2.9 LTS HORROR HERO ASSETS (lazy after P0!)
  // =========================================================================
  const placements: AnatomyPlacement[] = [
    // Quarantine Ward: Failed isolation & disturbed autopsy station
    { key: 'ward_exam_table', url: './models/anatomy/anat_exam_table.glb', room: 'bay', targetHeight: 1.92, x: -7.25, y: 0, z: -4.65, rotY: 0.14 },
    { key: 'ward_chair', url: './models/anatomy/anat_restraint_chair.glb', room: 'bay', targetHeight: 1.32, x: -9.45, y: 0, z: -2.15, rotY: 2.35 },
    { key: 'ward_tray', url: './models/anatomy/anat_surgical_tray.glb', room: 'bay', targetHeight: 1.04, x: -6.35, y: 0, z: -4.25, rotY: -0.45 },
    // Loading Bay 04: Overturned evacuation gurney clear of kiting lanes
    { key: 'bay_stretcher', url: './models/anatomy/anat_stretcher.glb', room: 'bay', targetHeight: 0.58, x: -2.35, y: 0, z: 2.55, rotY: 0.42 },
    // Containment Boxcar: Claustrophobic bolted restraint stanchions inside west end
    { key: 'boxcar_cage', url: './models/anatomy/anat_boxcar_cage.glb', room: 'yard', targetHeight: 2.38, x: -3.32, y: 0.08, z: -15.2, rotY: Math.PI / 2 },
    // Sewers & Cistern: Sprawling wall-climbing matte-damp organic infestation nests fused into rear walls
    { key: 'cistern_nest', url: './models/anatomy/anat_sewer_nest.glb', room: 'sewer', targetHeight: 1.56, x: -27.0, y: 0, z: -13.48, rotY: Math.PI },
    { key: 'sump_nest', url: './models/anatomy/anat_sewer_nest.glb', room: 'sewer', targetHeight: 1.48, x: -11.0, y: 0, z: -36.26, rotY: 0.0 },
    // Bio-Containment 04: Ruptured specimen cylinder, anatomical bell-jar, surgical stand & chair
    { key: 'bio_ruptured', url: './models/anatomy/anat_cryo_ruptured.glb', room: 'bio', targetHeight: 2.52, x: 24.2, y: 0, z: -29.8, rotY: 0.72 },
    { key: 'bio_specimen', url: './models/anatomy/anat_bio_specimen.glb', room: 'bio', targetHeight: 2.48, x: 29.8, y: 0, z: -29.6, rotY: -0.65 },
    { key: 'bio_tray', url: './models/anatomy/anat_surgical_tray.glb', room: 'bio', targetHeight: 1.04, x: 25.4, y: 0, z: -24.0, rotY: 0.45 },
    { key: 'bio_chair', url: './models/anatomy/anat_restraint_chair.glb', room: 'bio', targetHeight: 1.32, x: 29.6, y: 0, z: -23.8, rotY: -2.2 },
  ];

  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const cache = new Map<string, Promise<THREE.Group | null>>();

  const fetchModel = (url: string): Promise<THREE.Group | null> => {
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
                const n = (obj.material.name || '').toLowerCase();
                // Upgrade flat Blender Principled BSDF colors with real CC0 Poly Haven PBR maps!
                // Eliminates bright plastic sRGB colors and grounds every hero asset inside Ashen Depot.
                if (n.includes('glass')) {
                  obj.material.color.setHex(0x3a6e6a);
                  obj.material.transparent = true;
                  obj.material.opacity = 0.24;
                  obj.material.roughness = 0.14;
                  obj.material.metalness = 0.12;
                  obj.material.depthWrite = false;
                } else if (n.includes('glow_amber')) {
                  obj.material.color.setHex(0xb86d16);
                  obj.material.emissive.setHex(0xc87414);
                  obj.material.emissiveIntensity = 0.55;
                  obj.material.transparent = true;
                  obj.material.opacity = 0.78;
                  obj.material.roughness = 0.24;
                } else if (n.includes('glow')) {
                  obj.material.color.setHex(0x1f8c82);
                  obj.material.emissive.setHex(0x1f8c82);
                  obj.material.emissiveIntensity = 0.85;
                } else if (n.includes('gauge')) {
                  obj.material.color.setHex(0xe8dec4);
                  obj.material.emissive.setHex(0x645430);
                  obj.material.emissiveIntensity = 0.52;
                  obj.material.roughness = 0.3;
                } else if (n.includes('blood')) {
                  obj.material.color.setHex(0x3b0708);
                  obj.material.roughness = 0.52;
                  obj.material.metalness = 0.0;
                  obj.material.envMapIntensity = 0.22;
                } else if (n.includes('biomass') || n.includes('vein') || n.includes('sac') || n.includes('viscera')) {
                  const isVein = n.includes('vein') || n.includes('viscera');
                  const isSac = n.includes('sac');
                  const m = tex.trenchGround.clone();
                  m.color.setHex(isVein ? 0x5c1416 : isSac ? 0x6e523d : 0x3b1416);
                  m.roughness = isVein ? 0.52 : isSac ? 0.56 : 0.62;
                  m.metalness = 0.04;
                  m.envMapIntensity = 0.26;
                  obj.material = trackMat(m);
                } else if (n.includes('flesh')) {
                  const m = tex.concreteWall.clone();
                  m.color.setHex(0x6e5c52);
                  m.roughness = 0.56;
                  m.metalness = 0.04;
                  m.envMapIntensity = 0.48;
                  obj.material = trackMat(m);
                } else if (n.includes('valve_hazard')) {
                  obj.material.color.setHex(0xc89a2c);
                  obj.material.roughness = 0.56;
                  obj.material.metalness = 0.18;
                } else if (n.includes('valve')) {
                  obj.material.color.setHex(0xb8241c);
                  obj.material.roughness = 0.46;
                  obj.material.metalness = 0.28;
                } else if (n.includes('copper')) {
                  const m = tex.rustyMetal.clone();
                  m.color.setHex(0xb0663c);
                  m.metalness = 0.56;
                  m.roughness = 0.50;
                  m.envMapIntensity = 0.52;
                  obj.material = trackMat(m);
                } else if (n.includes('steel_bright')) {
                  const m = tex.steelPlate.clone();
                  m.color.setHex(0x7e8890);
                  m.metalness = 0.56;
                  m.roughness = 0.48;
                  m.envMapIntensity = 0.56;
                  obj.material = trackMat(m);
                } else if (n.includes('rust_iron')) {
                  const m = tex.rustyMetal.clone();
                  m.color.setHex(0x46362e);
                  m.metalness = 0.36;
                  m.roughness = 0.84;
                  m.envMapIntensity = 0.32;
                  obj.material = trackMat(m);
                } else if (n.includes('concrete') || n.includes('tile')) {
                  const m = tex.darkConcreteWall.clone();
                  m.color.setHex(n.includes('tile') ? 0x625e54 : 0x686660);
                  m.roughness = 0.90;
                  m.metalness = 0.04;
                  obj.material = trackMat(m);
                } else if (n.includes('galv')) {
                  const m = tex.steelPlate.clone();
                  m.color.setHex(0x70787f);
                  m.metalness = 0.74;
                  m.envMapIntensity = 0.68;
                  obj.material = trackMat(m);
                } else if (n.includes('cable') || n.includes('chain')) {
                  obj.material.color.setHex(n.includes('chain') ? 0x2c2723 : 0x18191c);
                  obj.material.roughness = n.includes('chain') ? 0.62 : 0.82;
                  obj.material.metalness = n.includes('chain') ? 0.76 : 0.06;
                } else if (n.includes('rust')) {
                  const m = tex.rustyMetal.clone();
                  m.color.setHex(0x704a38);
                  m.metalness = 0.44;
                  m.envMapIntensity = 0.56;
                  obj.material = trackMat(m);
                } else if (n.includes('leather') || n.includes('canvas') || n.includes('strap') || n.includes('rubber') || n.includes('hose')) {
                  const m = tex.woodPlankMat.clone();
                  m.color.setHex(n.includes('canvas') ? 0x3b362b : n.includes('rubber') || n.includes('hose') ? 0x18191b : 0x2a1f19);
                  m.roughness = 0.92;
                  m.metalness = 0.02;
                  m.envMapIntensity = 0.25;
                  obj.material = trackMat(m);
                } else if (n.includes('amber')) {
                  obj.material.color.setHex(0x5a3610);
                  obj.material.transparent = true;
                  obj.material.opacity = 0.72;
                  obj.material.roughness = 0.2;
                } else if (n.includes('bio')) {
                  const m = tex.trenchGround.clone();
                  m.color.setHex(0x122622);
                  m.roughness = 0.16;
                  m.metalness = 0.22;
                  obj.material = trackMat(m);
                } else {
                  // Aged industrial brushed/stained steel (gleams sharply under practical pools!)
                  const m = tex.steelPlate.clone();
                  m.color.setHex(0x666e75);
                  m.metalness = 0.74;
                  m.envMapIntensity = 0.66;
                  obj.material = trackMat(m);
                }
              }
            });
            bindHeightFogToObject(scene);
            g.add(scene);
            resolve(g);
          },
          undefined,
          () => {
            failed.push(url);
            resolve(null);
          }
        );
      });
      cache.set(url, p);
    }
    return p;
  };

  void assetLibrary.waitForP0().then(async () => {
    if (disposed) return;
    let idx = 0;
    const workers = Array.from({ length: Math.min(3, placements.length) }, async () => {
      while (idx < placements.length) {
        if (disposed) return;
        const pl = placements[idx++];
        const base = await fetchModel(pl.url);
        if (!base || disposed) continue;
        const clone = base.clone(true);
        clone.name = `anat:${pl.key}`;
        clone.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(clone);
        const size = new THREE.Vector3();
        box.getSize(size);
        const s = pl.targetHeight / Math.max(0.001, size.y);
        clone.scale.setScalar(s);
        clone.position.set(pl.x, pl.y - box.min.y * s, pl.z);
        clone.rotation.set(pl.rotX ?? 0, pl.rotY, pl.rotZ ?? 0);
        clone.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.castShadow = false; // Zero extra shadow-map burden on iGPUs!
            obj.receiveShadow = true;
            obj.frustumCulled = true;
          }
        });
        roomGroups[pl.room].add(clone);
        placedObjects.set(pl.key, clone);
        assetCount++;
      }
    });
    await Promise.all(workers);
    if (!disposed) {
      pendingLoads--;
      if (pendingLoads <= 0) loaded = true;
      applyMutations();
    }
  });

  // =========================================================================
  // 5) NZ-004B: 8 REUSABLE MODULAR ARCHITECTURAL KITS (per-room InstancedMesh!)
  // =========================================================================
  const archSpecs: {
    url: string;
    targetSize: number;
    room: 'bay' | 'yard' | 'sewer' | 'bio';
    list: { x: number; y: number; z: number; rotY: number; rotX?: number; rotZ?: number; sx?: number; sy?: number; sz?: number }[];
  }[] = [
    // Heavy overhead pipe racks with valve wheels across Bay 04, Generator Hall, Ward & Sewers
    {
      url: './models/arch/arch_pipe_rack.glb',
      targetSize: 4.0,
      room: 'bay',
      list: [
        { x: -10.28, y: 3.18, z: 3.2, rotY: Math.PI / 2 },
        { x: 10.28, y: 3.18, z: 3.2, rotY: -Math.PI / 2 },
        { x: -10.28, y: 3.05, z: -3.2, rotY: Math.PI / 2 },
        { x: 10.28, y: 3.05, z: -3.2, rotY: -Math.PI / 2 },
        { x: -3.2, y: 4.48, z: -6.18, rotY: 0 },
        { x: 3.2, y: 4.48, z: -6.18, rotY: 0 },
      ],
    },
    {
      url: './models/arch/arch_pipe_rack.glb',
      targetSize: 3.8,
      room: 'sewer',
      list: [
        { x: -21.0, y: 2.38, z: -20.78, rotY: 0 },
        { x: -28.78, y: 2.38, z: -24.5, rotY: Math.PI / 2 },
        { x: -15.5, y: 2.38, z: -32.78, rotY: 0 },
        { x: -4.5, y: 2.38, z: -32.78, rotY: 0 },
      ],
    },
    // Slotted overhead cable ladder trays + dangling snapped conduits
    {
      url: './models/arch/arch_cable_tray.glb',
      targetSize: 4.2,
      room: 'bay',
      list: [
        { x: -4.2, y: 4.62, z: 2.4, rotY: 0 },
        { x: 4.2, y: 4.62, z: 2.4, rotY: 0 },
        { x: 0.0, y: 4.58, z: -4.2, rotY: Math.PI / 2 },
      ],
    },
    // Heavy riveted bulkhead wall panels on clean open bays ONLY (zero wallbuy/sign/curtain clipping!)
    {
      url: './models/arch/arch_wall_panel.glb',
      targetSize: 3.2,
      room: 'bay',
      list: [
        { x: -10.48, y: 0, z: 6.2, rotY: Math.PI / 2 },
        { x: 10.48, y: 0, z: 6.2, rotY: -Math.PI / 2 },
      ],
    },
    // Collapsed suspended ceiling grids & dangling dead fluorescent fixtures
    {
      url: './models/arch/arch_broken_ceiling.glb',
      targetSize: 3.2,
      room: 'bay',
      list: [
        { x: -2.6, y: 4.92, z: 1.8, rotY: 0.14 },
        { x: 2.8, y: 4.92, z: 2.8, rotY: -0.22 },
        { x: -7.2, y: 4.52, z: -3.8, rotY: 0.08 },
      ],
    },
    // Irregular shattered concrete rubble + twisted rebar + bent grate
    {
      url: './models/arch/arch_debris_pile.glb',
      targetSize: 2.1,
      room: 'bay',
      list: [
        { x: -9.5, y: 0, z: 8.6, rotY: 0.4 },
        { x: 9.5, y: 0, z: 8.6, rotY: 2.1 },
        { x: -3.4, y: 0, z: -5.85, rotY: -0.6 },
        { x: 3.55, y: 0, z: -4.85, rotY: 1.3 },
        { x: -9.9, y: 0, z: -5.75, rotY: 0.8 },
      ],
    },
    {
      url: './models/arch/arch_debris_pile.glb',
      targetSize: 2.0,
      room: 'yard',
      list: [
        { x: -14.2, y: 0, z: -16.8, rotY: 0.5 },
        { x: 13.8, y: 0, z: -17.2, rotY: 1.9 },
      ],
    },
    // Twin industrial pressure vessels & copper manifold flanking Generator Hall!
    {
      url: './models/arch/arch_gen_manifold.glb',
      targetSize: 2.55,
      room: 'bay',
      list: [
        { x: -0.55, y: 0, z: -5.82, rotY: 0 },
        { x: 3.25, y: 0, z: -5.92, rotY: -0.18 },
      ],
    },
    // Corroded interior Boxcar steel hoop ribs & hanging tie-down chains (4 arches!)
    {
      url: './models/arch/arch_boxcar_rib.glb',
      targetSize: 2.75,
      room: 'yard',
      list: [
        { x: -2.9, y: 0.08, z: -15.2, rotY: 0 },
        { x: -1.15, y: 0.08, z: -15.2, rotY: 0 },
        { x: 1.15, y: 0.08, z: -15.2, rotY: 0 },
        { x: 2.9, y: 0.08, z: -15.2, rotY: 0 },
      ],
    },
    // NZ-004C: Failed military containment site flanking Loading Bay 04 (clean breathing room, 6m+ center lane!)
    {
      url: './models/arch/arch_bay_containment.glb',
      targetSize: 2.35,
      room: 'bay',
      list: [
        { x: -4.15, y: 0, z: 1.45, rotY: 0.42 },
        { x: 4.15, y: 0, z: 0.95, rotY: -2.68 },
      ],
    },
    // NZ-004C: Quarantine Ward interrupted medical procedure (bent toppled IV stand, spilled bag, stool, vials)
    {
      url: './models/arch/arch_ward_aftermath.glb',
      targetSize: 1.55,
      room: 'bay',
      list: [
        { x: -6.38, y: 0, z: -3.48, rotY: 0.42 },
      ],
    },
    // NZ-004C: Containment Boxcar disaster (ruptured cryo drum rotated diagonally, bent locking bar, hoses, split crate)
    {
      url: './models/arch/arch_boxcar_disaster.glb',
      targetSize: 2.35,
      room: 'yard',
      list: [
        { x: 2.05, y: 0.08, z: -15.2, rotY: -0.68 },
      ],
    },
    // NZ-004C: Bio-Containment 04 breach climax (tilted scanner halo, umbilicals, climbing roots, amber jars)
    {
      url: './models/arch/arch_bio_breach.glb',
      targetSize: 4.95,
      room: 'bio',
      list: [
        { x: 27.0, y: 0, z: -27.0, rotY: 0.0 },
      ],
    },
    // Bent corroded drainage grates forced outward + algae pipes facing INTO the sewer tunnel!
    {
      url: './models/arch/arch_sewer_grate.glb',
      targetSize: 1.25,
      room: 'sewer',
      list: [
        { x: -20.0, y: 1.35, z: -20.72, rotY: Math.PI },
        { x: -24.0, y: 1.25, z: -17.28, rotY: 0 },
        { x: -28.72, y: 1.32, z: -22.8, rotY: Math.PI / 2 },
        { x: -25.28, y: 1.28, z: -15.2, rotY: -Math.PI / 2 },
        { x: -14.2, y: 1.35, z: -32.72, rotY: Math.PI },
        { x: -4.2, y: 1.32, z: -29.28, rotY: 0 },
      ],
    },
  ];

  const posTmp = new THREE.Vector3();
  const eulTmp = new THREE.Euler();
  const quatTmp = new THREE.Quaternion();
  const sclTmp = new THREE.Vector3();
  const plMat = new THREE.Matrix4();
  const fnMat = new THREE.Matrix4();

  void assetLibrary.waitForP0().then(async () => {
    if (disposed) return;
    let idx = 0;
    const workers = Array.from({ length: Math.min(3, archSpecs.length) }, async () => {
      while (idx < archSpecs.length) {
        if (disposed) return;
        const spec = archSpecs[idx++];
        const base = await fetchModel(spec.url);
        if (!base || disposed) continue;
        base.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(base);
        const size = new THREE.Vector3();
        box.getSize(size);
        const maxDim = Math.max(0.001, size.x, size.y, size.z);
        const s = spec.targetSize / maxDim;
        const isGround =
          spec.url.includes('wall_panel') ||
          spec.url.includes('debris_pile') ||
          spec.url.includes('gen_manifold') ||
          spec.url.includes('boxcar_rib') ||
          spec.url.includes('bay_containment') ||
          spec.url.includes('ward_aftermath') ||
          spec.url.includes('boxcar_disaster') ||
          spec.url.includes('bio_breach');
        base.traverse((obj) => {
          if (!(obj instanceof THREE.Mesh) || Array.isArray(obj.material)) return;
          obj.geometry.computeBoundingSphere();
          const inst = new THREE.InstancedMesh(obj.geometry, obj.material, spec.list.length);
          inst.name = `arch:${spec.url.split('/').pop() ?? spec.url}`;
          inst.castShadow = false;
          inst.receiveShadow = true;
          inst.userData.nzNoBatch = true;
          const relMat = obj.matrixWorld;
          for (let i = 0; i < spec.list.length; i++) {
            const p = spec.list[i];
            posTmp.set(p.x, isGround ? p.y - box.min.y * s : p.y, p.z);
            eulTmp.set(p.rotX ?? 0, p.rotY, p.rotZ ?? 0);
            quatTmp.setFromEuler(eulTmp);
            sclTmp.set((p.sx ?? 1) * s, (p.sy ?? 1) * s, (p.sz ?? 1) * s);
            plMat.compose(posTmp, quatTmp, sclTmp);
            fnMat.multiplyMatrices(plMat, relMat);
            inst.setMatrixAt(i, fnMat);
          }
          inst.instanceMatrix.needsUpdate = true;
          inst.computeBoundingSphere();
          inst.frustumCulled = true;
          roomGroups[spec.room].add(inst);
        });
        assetCount += spec.list.length;
      }
    });
    await Promise.all(workers);
    if (!disposed) {
      pendingLoads--;
      if (pendingLoads <= 0) loaded = true;
    }
  });

  // Apply 4 subtle psychological changes on second visit to key zones!
  const applyMutations = (): void => {
    if (visits.ward >= 2) {
      const tray = placedObjects.get('ward_tray');
      if (tray) {
        tray.position.set(-5.98, tray.position.y, -3.72);
        tray.rotation.y = -0.12;
      }
      wardFreshSmear.visible = true;
      mutationsApplied.add('ward_tray_shifted');
    }
    if (visits.admin >= 2) {
      dispatchMat.map = dispatchTexV2;
      dispatchMat.needsUpdate = true;
      mutationsApplied.add('dispatch_ledger_revised');
    }
    if (visits.containment >= 2) {
      bioBreachPool.scale.set(4.5, 4.2, 1);
      mutationsApplied.add('bio_pool_expanded');
    }
    if (visits.yard >= 2) {
      boxcarVisitScratch.visible = true;
      mutationsApplied.add('boxcar_scratch_revealed');
    }
  };

  const forceVisit = (zoneId: string, count: number): void => {
    visits[zoneId] = Math.max(visits[zoneId] ?? 0, count);
    applyMutations();
  };

  const update = (
    worldTime: number,
    powerOn: boolean,
    blackout: number,
    _playerX?: number,
    _playerZ?: number,
    zoneId?: string,
    bayVisible = true,
    yardVisible = true,
    sewerVisible = true,
    bioVisible = true
  ): void => {
    if (disposed) return;
    bayGroup.visible = bayVisible;
    yardGroup.visible = yardVisible;
    sewerGroup.visible = sewerVisible;
    bioGroup.visible = bioVisible;

    if (zoneId && zoneId !== lastZone) {
      lastZone = zoneId;
      if (zoneId in visits) {
        visits[zoneId] = (visits[zoneId] ?? 0) + 1;
        applyMutations();
      }
    }

    // Restrained, believable emergency lighting modulation (no constant harsh strobe!)
    const pScale = blackout > 0.25 ? 0.16 : powerOn ? 1.0 : 0.44;
    const breath = 0.88 + 0.12 * Math.sin(worldTime * 0.85);
    wardConeMat.opacity = 0.12 * pScale * breath;
    dispatchConeMat.opacity = 0.11 * pScale * (0.9 + 0.1 * Math.sin(worldTime * 1.1));
    const bioPulse = visits.containment >= 2 ? 0.78 + 0.22 * Math.sin(worldTime * 2.1) : 0.86 + 0.14 * Math.sin(worldTime * 0.9);
    bioConeMat.opacity = 0.10 * pScale * bioPulse;
  };

  return {
    group,
    update,
    forceVisit,
    getDiagnostics: () => ({
      loaded,
      failed: [...failed],
      assetCount,
      visits: { ...visits },
      mutationsApplied: Array.from(mutationsApplied),
    }),
    dispose: () => {
      disposed = true;
    },
  };
}
