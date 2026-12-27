import * as THREE from 'three';

interface GrenadeAssetPack {
  bodyGeo: THREE.LatheGeometry;
  collarGeo: THREE.CylinderGeometry;
  fuzeGeo: THREE.CylinderGeometry;
  spoonGeo: THREE.ExtrudeGeometry;
  ringGeo: THREE.TorusGeometry;
  pinGeo: THREE.CylinderGeometry;
  sparkGeo: THREE.SphereGeometry;
  bodyMat: THREE.MeshStandardMaterial;
  steelMat: THREE.MeshStandardMaterial;
  brassMat: THREE.MeshStandardMaterial;
  ringMat: THREE.MeshStandardMaterial;
  sparkMat: THREE.MeshBasicMaterial;
  dispose: () => void;
}

let cachedPack: GrenadeAssetPack | null = null;

function makePineappleTextures(): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const w = 512;
  const h = 256;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  const bc = document.createElement('canvas');
  bc.width = w;
  bc.height = h;
  const bctx = bc.getContext('2d')!;

  // Base olive-drab cast iron paint
  ctx.fillStyle = '#3c4531';
  ctx.fillRect(0, 0, w, h);
  bctx.fillStyle = '#181818';
  bctx.fillRect(0, 0, w, h);

  // Subtle cast-iron pitting grain across albedo & bump
  let s = 194507;
  const rnd = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  for (let i = 0; i < 3200; i++) {
    const x = rnd() * w;
    const y = rnd() * h;
    const v = 42 + Math.floor(rnd() * 34);
    ctx.fillStyle = `rgba(${v},${v + 8},${v - 4},0.34)`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Raised cast-iron Mk2 pineapple waffle pads (8 cols x 5 rows) across main body
  const cols = 8;
  const rows = 5;
  const yStart = 52;
  const yEnd = 214;
  const cellW = w / cols;
  const cellH = (yEnd - yStart) / rows;

  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      const px = col * cellW + 5;
      const py = yStart + r * cellH + 4;
      const pw = cellW - 10;
      const ph = cellH - 8;

      // Dark cast-iron groove shadow around each raised pad
      ctx.fillStyle = '#1d2217';
      ctx.beginPath();
      ctx.roundRect(col * cellW + 1, yStart + r * cellH + 1, cellW - 2, cellH - 2, 4);
      ctx.fill();

      // Highlighted raised pad surface with slight metallic wear along bevel
      const pg = ctx.createLinearGradient(px, py, px, py + ph);
      pg.addColorStop(0, '#586446');
      pg.addColorStop(0.5, '#424c35');
      pg.addColorStop(1, '#2f3726');
      ctx.fillStyle = pg;
      ctx.beginPath();
      ctx.roundRect(px, py, pw, ph, 6);
      ctx.fill();

      // Bare worn metal speck along upper pad lip
      ctx.strokeStyle = 'rgba(130, 140, 118, 0.35)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Matching raised bevel in bump map for crisp specular glints across every rib!
      const bg = bctx.createRadialGradient(px + pw * 0.5, py + ph * 0.5, 4, px + pw * 0.5, py + ph * 0.5, pw * 0.65);
      bg.addColorStop(0, '#ffffff');
      bg.addColorStop(0.75, '#c8c8c8');
      bg.addColorStop(1, '#303030');
      bctx.fillStyle = bg;
      bctx.beginPath();
      bctx.roundRect(px - 1, py - 1, pw + 2, ph + 2, 6);
      bctx.fill();
    }
  }

  // Authentic yellow HE identification band around upper shoulder
  ctx.fillStyle = 'rgba(208, 170, 50, 0.85)';
  ctx.fillRect(0, 32, w, 11);
  // Subtle grime scratches over yellow band
  for (let i = 0; i < 65; i++) {
    ctx.fillStyle = 'rgba(42, 46, 36, 0.45)';
    ctx.fillRect(rnd() * w, 32 + rnd() * 11, 2 + rnd() * 6, 2);
  }

  // Base collar shadow
  ctx.fillStyle = 'rgba(15, 18, 12, 0.45)';
  ctx.fillRect(0, 224, w, 32);

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  map.anisotropy = 4;

  const bumpMap = new THREE.CanvasTexture(bc);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.ClampToEdgeWrapping;
  bumpMap.anisotropy = 4;

  return { map, bumpMap };
}

function makeSpoonGeometry(): THREE.ExtrudeGeometry {
  // Continuous curved Mk2 sheet-metal safety lever hugging the fuze head & ovoid shoulder
  const s = new THREE.Shape();
  s.moveTo(-0.022, 0.148);
  s.lineTo(0.028, 0.148);
  s.quadraticCurveTo(0.046, 0.146, 0.052, 0.125);
  s.quadraticCurveTo(0.072, 0.088, 0.088, 0.042);
  s.quadraticCurveTo(0.095, 0.01, 0.091, -0.025);
  s.lineTo(0.081, -0.025);
  s.quadraticCurveTo(0.084, 0.008, 0.077, 0.039);
  s.quadraticCurveTo(0.062, 0.083, 0.042, 0.12);
  s.quadraticCurveTo(0.038, 0.136, 0.024, 0.138);
  s.lineTo(-0.022, 0.138);
  s.closePath();

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.026,
    bevelEnabled: true,
    bevelThickness: 0.0025,
    bevelSize: 0.002,
    bevelSegments: 2,
    curveSegments: 12,
  });
  geo.translate(0, 0, -0.013);
  return geo;
}

function getGrenadePack(): GrenadeAssetPack {
  if (cachedPack) return cachedPack;

  // Classic Mk2 ovoid body with subtle raised ridge silhouette
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.0, -0.095),
    new THREE.Vector2(0.034, -0.091),
    new THREE.Vector2(0.058, -0.072),
    new THREE.Vector2(0.071, -0.044),
    new THREE.Vector2(0.077, -0.028),
    new THREE.Vector2(0.074, -0.012),
    new THREE.Vector2(0.079, 0.004),
    new THREE.Vector2(0.075, 0.02),
    new THREE.Vector2(0.077, 0.036),
    new THREE.Vector2(0.068, 0.058),
    new THREE.Vector2(0.052, 0.077),
    new THREE.Vector2(0.033, 0.092),
    new THREE.Vector2(0.029, 0.106),
    new THREE.Vector2(0.0, 0.106),
  ];
  const bodyGeo = new THREE.LatheGeometry(pts, 24);
  const collarGeo = new THREE.CylinderGeometry(0.031, 0.036, 0.026, 16);
  const fuzeGeo = new THREE.CylinderGeometry(0.024, 0.027, 0.046, 16);
  const spoonGeo = makeSpoonGeometry();
  const ringGeo = new THREE.TorusGeometry(0.024, 0.004, 8, 18);
  const pinGeo = new THREE.CylinderGeometry(0.0036, 0.0036, 0.058, 8);
  const sparkGeo = new THREE.SphereGeometry(0.009, 8, 8);

  const { map, bumpMap } = makePineappleTextures();
  const bodyMat = new THREE.MeshStandardMaterial({
    map,
    bumpMap,
    bumpScale: 0.018,
    roughness: 0.58,
    metalness: 0.44,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x4b5563,
    roughness: 0.3,
    metalness: 0.88,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xb89347,
    roughness: 0.32,
    metalness: 0.88,
  });
  const ringMat = new THREE.MeshStandardMaterial({
    color: 0xd1d5db,
    roughness: 0.22,
    metalness: 0.94,
  });
  const sparkMat = new THREE.MeshBasicMaterial({
    color: 0xff6b2b,
  });

  const allGeos = [bodyGeo, collarGeo, fuzeGeo, spoonGeo, ringGeo, pinGeo, sparkGeo];
  const allMats = [bodyMat, steelMat, brassMat, ringMat, sparkMat];

  cachedPack = {
    bodyGeo,
    collarGeo,
    fuzeGeo,
    spoonGeo,
    ringGeo,
    pinGeo,
    sparkGeo,
    bodyMat,
    steelMat,
    brassMat,
    ringMat,
    sparkMat,
    dispose: () => {
      allGeos.forEach((g) => g.dispose());
      allMats.forEach((m) => m.dispose());
      map.dispose();
      bumpMap.dispose();
      cachedPack = null;
    },
  };
  return cachedPack;
}

/**
 * Builds a detailed, lightweight Mk2 "pineapple" fragmentation grenade with
 * bump-mapped cast-iron waffle segments, yellow HE band, brass fuze collar,
 * continuous curved safety spoon, steel pull-ring pin, and live fuse ember.
 * Shares all geometries & materials across throws (zero leak, just 7 draw calls).
 */
export function createRealisticGrenadeGroup(): { group: THREE.Group; fuseSpark: THREE.Mesh } {
  const p = getGrenadePack();
  const group = new THREE.Group();
  group.scale.setScalar(1.45);

  const body = new THREE.Mesh(p.bodyGeo, p.bodyMat);
  group.add(body);

  const collar = new THREE.Mesh(p.collarGeo, p.brassMat);
  collar.position.y = 0.098;
  group.add(collar);

  const fuze = new THREE.Mesh(p.fuzeGeo, p.steelMat);
  fuze.position.y = 0.128;
  group.add(fuze);

  const spoon = new THREE.Mesh(p.spoonGeo, p.steelMat);
  group.add(spoon);

  const pin = new THREE.Mesh(p.pinGeo, p.ringMat);
  pin.rotation.x = Math.PI / 2;
  pin.position.set(0, 0.132, 0.008);
  group.add(pin);

  const ring = new THREE.Mesh(p.ringGeo, p.ringMat);
  ring.position.set(-0.025, 0.128, 0.036);
  ring.rotation.y = 0.35;
  group.add(ring);

  const fuseSpark = new THREE.Mesh(p.sparkGeo, p.sparkMat);
  fuseSpark.position.set(0, 0.163, 0);
  group.add(fuseSpark);

  return { group, fuseSpark };
}

export function disposeGrenadeAssets(): void {
  cachedPack?.dispose();
}
