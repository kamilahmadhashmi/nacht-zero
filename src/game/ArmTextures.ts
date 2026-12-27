import * as THREE from 'three';

export interface ArmMaterialPack {
  sleeveMat: THREE.MeshStandardMaterial;
  cuffMat: THREE.MeshStandardMaterial;
  skinMat: THREE.MeshStandardMaterial;
  gloveMat: THREE.MeshStandardMaterial;
  glovePadMat: THREE.MeshStandardMaterial;
  bandageMat: THREE.MeshStandardMaterial;
  strapMat: THREE.MeshStandardMaterial;
  watchMetalMat: THREE.MeshStandardMaterial;
  watchDialMat: THREE.MeshBasicMaterial;
  bloodMat: THREE.MeshStandardMaterial;
  brassMat: THREE.MeshStandardMaterial;
}

function makeRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

function toTex(c: HTMLCanvasElement, srgb = true): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

let cachedPack: ArmMaterialPack | null = null;

/**
 * Generates & caches gritty, battle-scarred military arm PBR materials once
 * (ripstop olive field-jacket sleeve with mud/blood/tears, scarred dirty skin,
 * scuffed tactical leather gloves, blood-stained field bandage, and field watch).
 * Zero external fetches, zero per-swap allocations.
 */
export function getArmMaterialPack(): ArmMaterialPack {
  if (cachedPack) return cachedPack;

  // 1) Ripstop olive-drab field-jacket sleeve (mud, soot, dried blood, stitched seams, tears)
  const [sc, sctx] = makeCanvas(512, 512);
  const [sb, sbctx] = makeCanvas(512, 512);
  const rngS = makeRng(4109);

  sctx.fillStyle = '#343b2c';
  sctx.fillRect(0, 0, 512, 512);
  sbctx.fillStyle = '#808080';
  sbctx.fillRect(0, 0, 512, 512);

  // Subtle splinter / tiger camo breakup blotches
  for (let i = 0; i < 42; i++) {
    const x = rngS() * 512;
    const y = rngS() * 512;
    const w = 48 + rngS() * 110;
    const h = 24 + rngS() * 68;
    const pick = rngS();
    sctx.fillStyle =
      pick < 0.45
        ? 'rgba(30, 34, 24, 0.46)'
        : pick < 0.78
          ? 'rgba(72, 74, 52, 0.34)'
          : 'rgba(20, 22, 18, 0.42)';
    sctx.beginPath();
    sctx.ellipse(x, y, w * 0.5, h * 0.5, rngS() * Math.PI, 0, Math.PI * 2);
    sctx.fill();
  }

  // Subtle ripstop cordura micro-weave (military canvas, not plaid!) + fabric bump
  for (let y = 0; y < 512; y += 6) {
    sctx.fillStyle = y % 24 === 0 ? 'rgba(0,0,0,0.10)' : 'rgba(255,255,255,0.015)';
    sctx.fillRect(0, y, 512, 1);
    sbctx.fillStyle = y % 24 === 0 ? '#969696' : '#7a7a7a';
    sbctx.fillRect(0, y, 512, 1);
  }
  for (let x = 0; x < 512; x += 6) {
    sctx.fillStyle = x % 24 === 0 ? 'rgba(0,0,0,0.09)' : 'rgba(255,255,255,0.012)';
    sctx.fillRect(x, 0, 1, 512);
    sbctx.fillStyle = x % 24 === 0 ? '#969696' : '#7a7a7a';
    sbctx.fillRect(x, 0, 1, 512);
  }

  // Double-stitched side seam
  for (const sx of [246, 260]) {
    sctx.strokeStyle = 'rgba(24, 24, 18, 0.85)';
    sctx.lineWidth = 2;
    sctx.setLineDash([7, 4]);
    sctx.beginPath();
    sctx.moveTo(sx, 0);
    sctx.lineTo(sx, 512);
    sctx.stroke();
    sbctx.strokeStyle = '#d8d8d8';
    sbctx.lineWidth = 2;
    sbctx.beginPath();
    sbctx.moveTo(sx, 0);
    sbctx.lineTo(sx, 512);
    sbctx.stroke();
  }
  sctx.setLineDash([]);

  // Mud, ash & soot grime especially thick toward the cuff
  for (let i = 0; i < 160; i++) {
    const x = rngS() * 512;
    const y = rngS() * 512;
    const r = 8 + rngS() * 34;
    const g = sctx.createRadialGradient(x, y, 0, x, y, r);
    const mud = rngS() < 0.6;
    g.addColorStop(0, mud ? 'rgba(38, 28, 19, 0.36)' : 'rgba(18, 18, 18, 0.32)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    sctx.fillStyle = g;
    sctx.beginPath();
    sctx.arc(x, y, r, 0, Math.PI * 2);
    sctx.fill();
  }

  // Dried dark-crimson blood splatters along lower forearm sleeve
  for (let i = 0; i < 24; i++) {
    const x = rngS() * 512;
    const y = 160 + rngS() * 340;
    const r = 4 + rngS() * 20;
    const g = sctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(72, 11, 11, 0.62)');
    g.addColorStop(0.55, 'rgba(48, 8, 8, 0.34)');
    g.addColorStop(1, 'rgba(48, 8, 8, 0)');
    sctx.fillStyle = g;
    sctx.beginPath();
    sctx.ellipse(x, y, r, r * (0.6 + rngS() * 0.8), rngS() * Math.PI, 0, Math.PI * 2);
    sctx.fill();
  }

  // Jagged slash tears with dark blood-stained underside & frayed threads
  for (let i = 0; i < 3; i++) {
    const tx = 80 + rngS() * 340;
    const ty = 130 + rngS() * 260;
    const len = 46 + rngS() * 44;
    const ang = -0.5 + rngS() * 1.0;
    sctx.save();
    sctx.translate(tx, ty);
    sctx.rotate(ang);
    sctx.strokeStyle = 'rgba(56, 10, 10, 0.72)';
    sctx.lineWidth = 5;
    sctx.lineCap = 'round';
    sctx.beginPath();
    sctx.moveTo(-len * 0.5, 1);
    sctx.lineTo(-len * 0.2, -2);
    sctx.lineTo(len * 0.14, 1.8);
    sctx.lineTo(len * 0.5, -1);
    sctx.stroke();

    sctx.strokeStyle = '#120e0d';
    sctx.lineWidth = 2.2;
    sctx.stroke();

    sctx.strokeStyle = 'rgba(130, 124, 100, 0.5)';
    sctx.lineWidth = 0.9;
    sctx.beginPath();
    sctx.moveTo(-len * 0.45, -2.5);
    sctx.lineTo(len * 0.15, -3.5);
    sctx.stroke();
    sctx.restore();

    sbctx.save();
    sbctx.translate(tx, ty);
    sbctx.rotate(ang);
    sbctx.strokeStyle = '#242424';
    sbctx.lineWidth = 3;
    sbctx.beginPath();
    sbctx.moveTo(-len * 0.5, 0);
    sbctx.lineTo(len * 0.5, 0);
    sbctx.stroke();
    sbctx.restore();
  }

  // 2) Battle-scarred dirty forearm skin (pores, soot, healed & fresh lacerations)
  const [kc, kctx] = makeCanvas(256, 256);
  const [kb, kbctx] = makeCanvas(256, 256);
  const rngK = makeRng(8821);

  kctx.fillStyle = '#b48264';
  kctx.fillRect(0, 0, 256, 256);
  kbctx.fillStyle = '#808080';
  kbctx.fillRect(0, 0, 256, 256);

  // Skin mottling, dirt smudges & bruised veins
  for (let i = 0; i < 140; i++) {
    const x = rngK() * 256;
    const y = rngK() * 256;
    const r = 6 + rngK() * 24;
    const g = kctx.createRadialGradient(x, y, 0, x, y, r);
    const p = rngK();
    g.addColorStop(
      0,
      p < 0.4
        ? 'rgba(54, 40, 28, 0.26)'
        : p < 0.72
          ? 'rgba(92, 58, 46, 0.22)'
          : 'rgba(198, 152, 124, 0.16)'
    );
    g.addColorStop(1, 'rgba(0,0,0,0)');
    kctx.fillStyle = g;
    kctx.beginPath();
    kctx.arc(x, y, r, 0, Math.PI * 2);
    kctx.fill();
  }

  // Subtle forearm hair & veins
  kctx.strokeStyle = 'rgba(42, 30, 22, 0.24)';
  kctx.lineWidth = 1;
  for (let i = 0; i < 180; i++) {
    const x = rngK() * 256;
    const y = rngK() * 256;
    kctx.beginPath();
    kctx.moveTo(x, y);
    kctx.lineTo(x + (rngK() - 0.5) * 6, y + 6 + rngK() * 9);
    kctx.stroke();
  }
  kctx.strokeStyle = 'rgba(62, 74, 82, 0.28)';
  kctx.lineWidth = 2.6;
  for (let i = 0; i < 5; i++) {
    let x = rngK() * 256;
    kctx.beginPath();
    kctx.moveTo(x, 0);
    for (let y = 32; y <= 256; y += 32) {
      x += (rngK() - 0.5) * 18;
      kctx.lineTo(x, y);
    }
    kctx.stroke();
  }

  // Jagged healed pale scars + fresh crimson cuts (with matching recessed bump!)
  const scars = [
    { x: 46, y: 80, dx: 48, dy: 64, fresh: true },
    { x: 148, y: 50, dx: -36, dy: 72, fresh: false },
    { x: 185, y: 140, dx: 38, dy: 42, fresh: true },
    { x: 86, y: 168, dx: 52, dy: -24, fresh: false },
    { x: 24, y: 192, dx: 40, dy: 28, fresh: false },
  ];
  for (const s of scars) {
    // Pale raised scar halo
    kctx.strokeStyle = s.fresh ? 'rgba(130, 26, 22, 0.72)' : 'rgba(218, 178, 158, 0.65)';
    kctx.lineWidth = s.fresh ? 6.5 : 5;
    kctx.lineCap = 'round';
    kctx.beginPath();
    kctx.moveTo(s.x, s.y);
    kctx.quadraticCurveTo(s.x + s.dx * 0.45 + 6, s.y + s.dy * 0.52 - 5, s.x + s.dx, s.y + s.dy);
    kctx.stroke();

    // Inner deep cut / seam
    kctx.strokeStyle = s.fresh ? 'rgba(72, 6, 8, 0.92)' : 'rgba(156, 108, 92, 0.75)';
    kctx.lineWidth = s.fresh ? 2.4 : 2;
    kctx.stroke();

    // Cross-stitch marks on the main fresh scar
    if (s.fresh && s.x < 60) {
      kctx.strokeStyle = 'rgba(24, 18, 16, 0.8)';
      kctx.lineWidth = 1.4;
      for (let t = 0.2; t <= 0.82; t += 0.2) {
        const px = s.x + s.dx * t;
        const py = s.y + s.dy * t;
        kctx.beginPath();
        kctx.moveTo(px - 6, py + 4);
        kctx.lineTo(px + 6, py - 4);
        kctx.stroke();
      }
    }

    kbctx.strokeStyle = s.fresh ? '#2b2b2b' : '#b8b8b8';
    kbctx.lineWidth = 4;
    kbctx.beginPath();
    kbctx.moveTo(s.x, s.y);
    kbctx.quadraticCurveTo(s.x + s.dx * 0.45 + 6, s.y + s.dy * 0.52 - 5, s.x + s.dx, s.y + s.dy);
    kbctx.stroke();
  }

  // Blood smears near the glove edge
  for (let i = 0; i < 16; i++) {
    const x = rngK() * 256;
    const y = rngK() * 256;
    const r = 4 + rngK() * 14;
    const g = kctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(84, 10, 10, 0.55)');
    g.addColorStop(1, 'rgba(84, 10, 10, 0)');
    kctx.fillStyle = g;
    kctx.beginPath();
    kctx.arc(x, y, r, 0, Math.PI * 2);
    kctx.fill();
  }

  // 3) Scuffed tactical carbon/leather glove texture
  const [gc, gctx] = makeCanvas(256, 256);
  const [gb, gbctx] = makeCanvas(256, 256);
  const rngG = makeRng(7723);

  gctx.fillStyle = '#1d1f22';
  gctx.fillRect(0, 0, 256, 256);
  gbctx.fillStyle = '#787878';
  gbctx.fillRect(0, 0, 256, 256);

  // Fine pebbled grain
  for (let i = 0; i < 1200; i++) {
    const x = rngG() * 256;
    const y = rngG() * 256;
    const v = 22 + Math.floor(rngG() * 24);
    gctx.fillStyle = `rgb(${v},${v + 1},${v + 3})`;
    gctx.fillRect(x, y, 2.5, 2.5);
    const bv = 100 + Math.floor(rngG() * 60);
    gbctx.fillStyle = `rgb(${bv},${bv},${bv})`;
    gbctx.fillRect(x, y, 2.5, 2.5);
  }
  // Scuffed knuckle abrasion + dirt/dried-blood specks
  for (let i = 0; i < 36; i++) {
    const x = rngG() * 256;
    const y = rngG() * 256;
    const r = 6 + rngG() * 18;
    const g = gctx.createRadialGradient(x, y, 0, x, y, r);
    const p = rngG();
    g.addColorStop(
      0,
      p < 0.45
        ? 'rgba(92, 92, 96, 0.24)'
        : p < 0.78
          ? 'rgba(52, 34, 22, 0.34)'
          : 'rgba(84, 12, 12, 0.42)'
    );
    g.addColorStop(1, 'rgba(0,0,0,0)');
    gctx.fillStyle = g;
    gctx.beginPath();
    gctx.arc(x, y, r, 0, Math.PI * 2);
    gctx.fill();
  }
  // Panel stitching lines
  gctx.strokeStyle = 'rgba(72, 74, 78, 0.55)';
  gctx.lineWidth = 1.6;
  gctx.setLineDash([5, 4]);
  gctx.strokeRect(20, 20, 216, 216);
  gctx.beginPath();
  gctx.moveTo(0, 128);
  gctx.lineTo(256, 128);
  gctx.stroke();

  // 4) Grimy blood-soaked field bandage wrap
  const [bc, bctx] = makeCanvas(256, 128);
  const [bb, bbctx] = makeCanvas(256, 128);
  const rngB = makeRng(3317);

  bctx.fillStyle = '#c8beaa';
  bctx.fillRect(0, 0, 256, 128);
  bbctx.fillStyle = '#808080';
  bbctx.fillRect(0, 0, 256, 128);

  // Gauze weave + dirt
  for (let y = 0; y < 128; y += 3) {
    bctx.fillStyle = y % 2 === 0 ? 'rgba(95, 82, 62, 0.16)' : 'rgba(255,255,255,0.06)';
    bctx.fillRect(0, y, 256, 1);
    bbctx.fillStyle = y % 2 === 0 ? '#a0a0a0' : '#686868';
    bbctx.fillRect(0, y, 256, 1);
  }
  // Wrap seam lines
  for (let x = 0; x < 256; x += 48) {
    bctx.strokeStyle = 'rgba(54, 44, 34, 0.55)';
    bctx.lineWidth = 2;
    bctx.beginPath();
    bctx.moveTo(x, 0);
    bctx.lineTo(x + 12, 128);
    bctx.stroke();
  }
  // Dried crimson bleed-through stain
  for (let i = 0; i < 18; i++) {
    const x = 40 + rngB() * 176;
    const y = 18 + rngB() * 92;
    const r = 10 + rngB() * 28;
    const g = bctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(92, 10, 12, 0.72)');
    g.addColorStop(0.6, 'rgba(64, 14, 12, 0.34)');
    g.addColorStop(1, 'rgba(64, 14, 12, 0)');
    bctx.fillStyle = g;
    bctx.beginPath();
    bctx.arc(x, y, r, 0, Math.PI * 2);
    bctx.fill();
  }

  // 5) Tactical field watch face (matte black + tritium pips & hands)
  const [wc, wctx] = makeCanvas(128, 128);
  wctx.fillStyle = '#0c0e11';
  wctx.fillRect(0, 0, 128, 128);
  wctx.strokeStyle = '#334155';
  wctx.lineWidth = 4;
  wctx.beginPath();
  wctx.arc(64, 64, 56, 0, Math.PI * 2);
  wctx.stroke();
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
    const r0 = i % 3 === 0 ? 40 : 46;
    wctx.strokeStyle = i % 3 === 0 ? '#4ade80' : 'rgba(220,230,220,0.65)';
    wctx.lineWidth = i % 3 === 0 ? 4 : 2;
    wctx.beginPath();
    wctx.moveTo(64 + Math.cos(a) * r0, 64 + Math.sin(a) * r0);
    wctx.lineTo(64 + Math.cos(a) * 52, 64 + Math.sin(a) * 52);
    wctx.stroke();
  }
  // Hour & minute hands (10:10 combat check)
  wctx.strokeStyle = '#86efac';
  wctx.lineWidth = 4;
  wctx.lineCap = 'round';
  wctx.beginPath();
  wctx.moveTo(64, 64);
  wctx.lineTo(42, 46);
  wctx.moveTo(64, 64);
  wctx.lineTo(94, 42);
  wctx.stroke();
  // Red seconds hand
  wctx.strokeStyle = '#ef4444';
  wctx.lineWidth = 2;
  wctx.beginPath();
  wctx.moveTo(64, 64);
  wctx.lineTo(80, 96);
  wctx.stroke();

  const sleeveMap = toTex(sc, true);
  const sleeveBump = toTex(sb, false);
  const skinMap = toTex(kc, true);
  const skinBump = toTex(kb, false);
  const gloveMap = toTex(gc, true);
  const gloveBump = toTex(gb, false);
  const bandageMap = toTex(bc, true);
  const bandageBump = toTex(bb, false);
  const watchDialTex = toTex(wc, true);

  cachedPack = {
    sleeveMat: new THREE.MeshStandardMaterial({
      map: sleeveMap,
      bumpMap: sleeveBump,
      bumpScale: 0.008,
      roughness: 0.92,
      metalness: 0.04,
    }),
    cuffMat: new THREE.MeshStandardMaterial({
      color: 0x242820,
      bumpMap: sleeveBump,
      bumpScale: 0.01,
      roughness: 0.88,
      metalness: 0.08,
    }),
    skinMat: new THREE.MeshStandardMaterial({
      map: skinMap,
      bumpMap: skinBump,
      bumpScale: 0.006,
      roughness: 0.78,
      metalness: 0.04,
    }),
    gloveMat: new THREE.MeshStandardMaterial({
      map: gloveMap,
      bumpMap: gloveBump,
      bumpScale: 0.007,
      roughness: 0.72,
      metalness: 0.12,
    }),
    glovePadMat: new THREE.MeshStandardMaterial({
      color: 0x111317,
      bumpMap: gloveBump,
      bumpScale: 0.005,
      roughness: 0.48,
      metalness: 0.34,
    }),
    bandageMat: new THREE.MeshStandardMaterial({
      map: bandageMap,
      bumpMap: bandageBump,
      bumpScale: 0.008,
      roughness: 0.94,
      metalness: 0.02,
    }),
    strapMat: new THREE.MeshStandardMaterial({
      color: 0x272b21,
      roughness: 0.9,
      metalness: 0.08,
    }),
    watchMetalMat: new THREE.MeshStandardMaterial({
      color: 0x1e2228,
      roughness: 0.36,
      metalness: 0.86,
    }),
    watchDialMat: new THREE.MeshBasicMaterial({ map: watchDialTex }),
    bloodMat: new THREE.MeshStandardMaterial({
      color: 0x4c090b,
      roughness: 0.42,
      metalness: 0.08,
    }),
    brassMat: new THREE.MeshStandardMaterial({
      color: 0x9c7c3c,
      roughness: 0.34,
      metalness: 0.88,
    }),
  };

  return cachedPack;
}
