import * as THREE from 'three';
import { WEAPONS } from '../game/constants';
import type { PerkDef, WeaponId } from '../game/types';

function hash(x: number, y: number, seed = 13): number {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function toTexture(canvas: HTMLCanvasElement, repeatX = 1, repeatY = 1, srgb = true): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates all PBR procedural materials and textures in-memory.
 * Zero external image fetches, crisp mipmaps, gritty industrial detail.
 */
export class TextureFactory {
  public readonly concreteWall: THREE.MeshStandardMaterial;
  public readonly darkConcreteWall: THREE.MeshStandardMaterial;
  public readonly concreteFloor: THREE.MeshStandardMaterial;
  public readonly ceilingMat: THREE.MeshStandardMaterial;
  public readonly brickWall: THREE.MeshStandardMaterial;
  public readonly trenchGround: THREE.MeshStandardMaterial;
  public readonly steelPlate: THREE.MeshStandardMaterial;
  public readonly rustyMetal: THREE.MeshStandardMaterial;
  public readonly corrugatedIron: THREE.MeshStandardMaterial;
  public readonly boxcarMetal: THREE.MeshStandardMaterial;
  public readonly blastDoorMat: THREE.MeshStandardMaterial;
  public readonly woodPlankMat: THREE.MeshStandardMaterial;
  public readonly sandbagMat: THREE.MeshStandardMaterial;
  public readonly debrisMat: THREE.MeshStandardMaterial;
  public readonly crateMat: THREE.MeshStandardMaterial;
  public readonly hazardMat: THREE.MeshStandardMaterial;
  public readonly papCamoTex: THREE.CanvasTexture;
  public readonly glowSpriteTex: THREE.CanvasTexture;
  public readonly smokeSpriteTex: THREE.CanvasTexture;

  private readonly ownedTextures: THREE.Texture[] = [];
  private readonly ownedMaterials: THREE.Material[] = [];

  constructor() {
    const concreteCol = this.makeConcreteCanvas('#4b4e50', '#313436', 21);
    const concreteTex = toTexture(concreteCol, 1, 1, true);
    const concreteNorm = toTexture(this.makeNormalFromCanvas(concreteCol, 2.4), 1, 1, false);
    const concreteRough = toTexture(this.makeRoughnessFromCanvas(concreteCol, 0.72, 0.98), 1, 1, false);
    this.ownedTextures.push(concreteTex, concreteNorm, concreteRough);

    this.concreteWall = new THREE.MeshStandardMaterial({
      map: concreteTex,
      normalMap: concreteNorm,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: concreteRough,
      roughness: 1.0,
      metalness: 0.06,
    });

    const darkCol = this.makeConcreteCanvas('#36383b', '#202225', 44);
    const darkTex = toTexture(darkCol, 1, 1, true);
    const darkNorm = toTexture(this.makeNormalFromCanvas(darkCol, 2.8), 1, 1, false);
    this.ownedTextures.push(darkTex, darkNorm);
    this.darkConcreteWall = new THREE.MeshStandardMaterial({
      map: darkTex,
      normalMap: darkNorm,
      normalScale: new THREE.Vector2(0.95, 0.95),
      roughnessMap: concreteRough,
      roughness: 1.0,
      metalness: 0.08,
    });

    const floorCol = this.makeTileFloorCanvas();
    const floorTex = toTexture(floorCol, 4, 4, true);
    const floorNorm = toTexture(this.makeNormalFromCanvas(floorCol, 2.0), 4, 4, false);
    const floorRough = toTexture(this.makeRoughnessFromCanvas(floorCol, 0.45, 0.92), 4, 4, false);
    this.ownedTextures.push(floorTex, floorNorm, floorRough);
    this.concreteFloor = new THREE.MeshStandardMaterial({
      map: floorTex,
      normalMap: floorNorm,
      normalScale: new THREE.Vector2(0.65, 0.65),
      roughnessMap: floorRough,
      roughness: 1.0,
      metalness: 0.16,
    });

    this.ceilingMat = new THREE.MeshStandardMaterial({
      map: darkTex,
      roughness: 0.94,
      metalness: 0.06,
    });

    const brickCol = this.makeBrickCanvas();
    const brickTex = toTexture(brickCol, 2, 1, true);
    const brickNorm = toTexture(this.makeNormalFromCanvas(brickCol, 3.4), 2, 1, false);
    const brickRough = toTexture(this.makeRoughnessFromCanvas(brickCol, 0.78, 0.98), 2, 1, false);
    this.ownedTextures.push(brickTex, brickNorm, brickRough);
    this.brickWall = new THREE.MeshStandardMaterial({
      map: brickTex,
      normalMap: brickNorm,
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughnessMap: brickRough,
      roughness: 1.0,
      metalness: 0.04,
    });

    const groundCol = this.makeTrenchGroundCanvas();
    const groundTex = toTexture(groundCol, 5, 5, true);
    this.ownedTextures.push(groundTex);
    this.trenchGround = new THREE.MeshStandardMaterial({
      map: groundTex,
      roughness: 0.98,
      metalness: 0.02,
    });

    const steelCol = this.makeSteelPlateCanvas();
    const steelTex = toTexture(steelCol, 1, 1, true);
    this.ownedTextures.push(steelTex);
    this.steelPlate = new THREE.MeshStandardMaterial({
      map: steelTex,
      roughness: 0.56,
      metalness: 0.68,
    });
    this.rustyMetal = new THREE.MeshStandardMaterial({
      map: steelTex,
      color: 0x6b564a,
      roughness: 0.78,
      metalness: 0.58,
    });
    this.corrugatedIron = new THREE.MeshStandardMaterial({
      map: steelTex,
      color: 0x4b4e52,
      roughness: 0.76,
      metalness: 0.56,
    });
    this.boxcarMetal = new THREE.MeshStandardMaterial({
      map: steelTex,
      color: 0x455449,
      roughness: 0.74,
      metalness: 0.52,
    });

    const doorCol = this.makeBlastDoorCanvas();
    const doorTex = toTexture(doorCol, 1, 1, true);
    this.ownedTextures.push(doorTex);
    this.blastDoorMat = new THREE.MeshStandardMaterial({
      map: doorTex,
      roughness: 0.56,
      metalness: 0.65,
    });

    const woodCol = this.makeWoodCanvas();
    const woodTex = toTexture(woodCol, 1, 1, true);
    this.ownedTextures.push(woodTex);
    this.woodPlankMat = new THREE.MeshStandardMaterial({
      map: woodTex,
      roughness: 0.88,
      metalness: 0.05,
    });

    const sandCol = this.makeSandbagCanvas();
    const sandTex = toTexture(sandCol, 2, 1, true);
    this.ownedTextures.push(sandTex);
    this.sandbagMat = new THREE.MeshStandardMaterial({
      map: sandTex,
      roughness: 0.96,
      metalness: 0.0,
    });

    this.debrisMat = new THREE.MeshStandardMaterial({
      map: woodTex,
      color: 0x6b5c4d,
      roughness: 0.95,
      metalness: 0.05,
    });

    const crateCol = this.makeCrateCanvas();
    const crateTex = toTexture(crateCol, 1, 1, true);
    this.ownedTextures.push(crateTex);
    this.crateMat = new THREE.MeshStandardMaterial({
      map: crateTex,
      roughness: 0.78,
      metalness: 0.12,
    });

    const hazCol = this.makeHazardCanvas();
    const hazTex = toTexture(hazCol, 2, 1, true);
    this.ownedTextures.push(hazTex);
    this.hazardMat = new THREE.MeshStandardMaterial({
      map: hazTex,
      roughness: 0.72,
      metalness: 0.18,
    });

    this.papCamoTex = toTexture(this.makePapCamoCanvas(), 1, 1, true);
    this.glowSpriteTex = this.makeRadialGlow();
    this.smokeSpriteTex = this.makeSmokePuff();
    this.ownedTextures.push(this.papCamoTex, this.glowSpriteTex, this.smokeSpriteTex);

    this.ownedMaterials.push(
      this.concreteWall,
      this.darkConcreteWall,
      this.concreteFloor,
      this.ceilingMat,
      this.brickWall,
      this.trenchGround,
      this.steelPlate,
      this.rustyMetal,
      this.corrugatedIron,
      this.boxcarMetal,
      this.blastDoorMat,
      this.woodPlankMat,
      this.sandbagMat,
      this.debrisMat,
      this.crateMat,
      this.hazardMat
    );

    // Hot-upgrade all main materials with real 1K CC0 Poly Haven photoscanned PBR textures!
    this.upgradeWithPolyHavenTextures();
  }

  private upgradeWithPolyHavenTextures(): void {
    const loader = new THREE.TextureLoader();
    const basePromiseCache = new Map<string, Promise<THREE.Texture>>();

    const loadShared = (url: string): Promise<THREE.Texture> => {
      let p = basePromiseCache.get(url);
      if (!p) {
        p = loader.loadAsync(url);
        basePromiseCache.set(url, p);
      }
      return p;
    };

    const cfgClone = (base: THREE.Texture, repX: number, repY: number, srgb: boolean): THREE.Texture => {
      // Share underlying decoded image/source so concrete_dark consumes 1x GPU VRAM instead of 3x!
      const tex = base.repeat.x === repX && base.repeat.y === repY ? base : base.clone();
      if (tex !== base) tex.needsUpdate = true;
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(repX, repY);
      tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      tex.anisotropy = 4;
      this.ownedTextures.push(tex);
      return tex;
    };

    const releaseIfUnused = (oldTex: THREE.Texture | null, kept: Set<THREE.Texture>): void => {
      if (!oldTex || kept.has(oldTex)) return;
      for (const m of this.ownedMaterials) {
        if (m instanceof THREE.MeshStandardMaterial) {
          if (m.map === oldTex || m.normalMap === oldTex || m.roughnessMap === oldTex) return;
        }
      }
      oldTex.dispose();
    };

    const loadSet = (
      base: string,
      mat: THREE.MeshStandardMaterial,
      repX: number,
      repY: number,
      normalScale = 1.0,
      tint?: number
    ): void => {
      const kept = new Set<THREE.Texture>([this.papCamoTex, this.glowSpriteTex, this.smokeSpriteTex]);
      void loadShared(`./textures/${base}_diff.jpg`)
        .then((t) => {
          const prev = mat.map;
          mat.map = cfgClone(t, repX, repY, true);
          if (tint !== undefined) mat.color.setHex(tint);
          mat.needsUpdate = true;
          releaseIfUnused(prev, kept);
        })
        .catch(() => {});
      void loadShared(`./textures/${base}_norm.jpg`)
        .then((t) => {
          const prev = mat.normalMap;
          mat.normalMap = cfgClone(t, repX, repY, false);
          mat.normalScale.set(normalScale, normalScale);
          mat.needsUpdate = true;
          releaseIfUnused(prev, kept);
        })
        .catch(() => {});
      void loadShared(`./textures/${base}_rough.jpg`)
        .then((t) => {
          const prev = mat.roughnessMap;
          mat.roughnessMap = cfgClone(t, repX, repY, false);
          mat.roughness = 1.0;
          mat.needsUpdate = true;
          releaseIfUnused(prev, kept);
        })
        .catch(() => {});
    };

    // Photoscanned CC0 Poly Haven bunker palette (real-world meter UVs applied by MapBuilder!)
    loadSet('concrete_wall', this.concreteWall, 1.0, 1.0, 1.65, 0x90959b);
    loadSet('concrete_dark', this.darkConcreteWall, 1.0, 1.0, 1.5, 0x767c82);
    loadSet('floor_worn', this.concreteFloor, 1.0, 1.0, 1.45, 0x989ca0);
    loadSet('corrugated_iron', this.ceilingMat, 1.0, 1.0, 1.55, 0x6c7278);
    loadSet('corrugated_iron', this.corrugatedIron, 1.0, 1.0, 1.65, 0x8d8882);
    loadSet('brick_wall', this.brickWall, 1.0, 1.0, 1.65, 0xa28e85);
    loadSet('steel_plate', this.steelPlate, 1.0, 1.0, 1.35, 0x7b828a);
    loadSet('rusty_metal', this.rustyMetal, 1.0, 1.0, 1.45, 0x9e8c7e);
    loadSet('boxcar_metal', this.boxcarMetal, 1.0, 1.0, 1.4, 0x8e9d91);
    loadSet('wood_plank', this.woodPlankMat, 1.0, 1.0, 1.35, 0xa8927c);
    loadSet('trench_mud', this.trenchGround, 1.0, 1.0, 1.5, 0x888378);
  }

  public makeWallBuyTexture(weaponId: WeaponId): THREE.CanvasTexture {
    const def = WEAPONS[weaponId];
    const [c, ctx] = makeCanvas(512, 256);
    ctx.clearRect(0, 0, 512, 256);

    // Subtle chalk smudge background
    const g = ctx.createRadialGradient(256, 128, 20, 256, 128, 230);
    g.addColorStop(0, 'rgba(235, 240, 248, 0.14)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 256);

    // Chalk silhouette outline (Wonder Weapons glow emerald / electric cyan!)
    const isWonder = def.category === 'wonder';
    const chalkColor =
      weaponId === 'solaris'
        ? 'rgba(52, 211, 153, 0.96)'
        : weaponId === 'volt'
          ? 'rgba(56, 189, 248, 0.96)'
          : 'rgba(240, 245, 255, 0.92)';
    const glowColor =
      weaponId === 'solaris'
        ? 'rgba(16, 185, 129, 0.85)'
        : weaponId === 'volt'
          ? 'rgba(14, 165, 233, 0.85)'
          : 'rgba(186, 230, 253, 0.7)';
    ctx.strokeStyle = chalkColor;
    ctx.lineWidth = isWonder ? 6 : 5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.shadowColor = glowColor;
    ctx.shadowBlur = isWonder ? 16 : 10;

    ctx.beginPath();
    if (def.category === 'pistol') {
      ctx.moveTo(165, 100); ctx.lineTo(345, 100); ctx.lineTo(345, 128);
      ctx.lineTo(240, 128); ctx.lineTo(222, 188); ctx.lineTo(182, 184);
      ctx.lineTo(198, 128); ctx.lineTo(165, 128); ctx.closePath();
    } else if (def.category === 'lmg') {
      ctx.moveTo(30, 110); ctx.lineTo(120, 104); ctx.lineTo(385, 102);
      ctx.lineTo(385, 128); ctx.lineTo(270, 128); ctx.lineTo(252, 178);
      ctx.lineTo(204, 174); ctx.lineTo(214, 128); ctx.lineTo(132, 128);
      ctx.lineTo(105, 152); ctx.lineTo(30, 148); ctx.closePath();
      ctx.moveTo(385, 114); ctx.lineTo(476, 114);
    } else if (def.category === 'wonder') {
      ctx.moveTo(78, 114); ctx.lineTo(155, 96); ctx.lineTo(345, 96);
      ctx.lineTo(426, 114); ctx.lineTo(345, 134); ctx.lineTo(240, 134);
      ctx.lineTo(220, 190); ctx.lineTo(184, 186); ctx.lineTo(202, 132);
      ctx.lineTo(118, 132); ctx.closePath();
    } else if (def.category === 'shotgun') {
      ctx.moveTo(48, 122); ctx.lineTo(132, 118); ctx.lineTo(156, 102);
      ctx.lineTo(395, 102); ctx.lineTo(395, 118); ctx.lineTo(295, 118);
      ctx.lineTo(295, 134); ctx.lineTo(240, 134); ctx.lineTo(222, 122);
      ctx.lineTo(156, 122); ctx.lineTo(130, 152); ctx.lineTo(48, 152); ctx.closePath();
      ctx.moveTo(395, 108); ctx.lineTo(465, 108);
    } else if (def.category === 'smg') {
      ctx.moveTo(95, 108); ctx.lineTo(360, 108); ctx.lineTo(360, 128);
      ctx.lineTo(255, 128); ctx.lineTo(255, 198); ctx.lineTo(232, 198);
      ctx.lineTo(232, 128); ctx.lineTo(175, 128); ctx.lineTo(155, 174);
      ctx.lineTo(130, 170); ctx.lineTo(148, 126); ctx.lineTo(95, 126); ctx.closePath();
      ctx.moveTo(360, 116); ctx.lineTo(432, 116);
    } else if (def.category === 'ar') {
      ctx.moveTo(48, 112); ctx.lineTo(130, 106); ctx.lineTo(355, 104);
      ctx.lineTo(355, 128); ctx.lineTo(260, 128); ctx.lineTo(278, 194);
      ctx.lineTo(248, 198); ctx.lineTo(232, 128); ctx.lineTo(168, 128);
      ctx.lineTo(150, 176); ctx.lineTo(128, 172); ctx.lineTo(140, 128);
      ctx.lineTo(54, 154); ctx.closePath();
      ctx.moveTo(355, 112); ctx.lineTo(458, 112);
    } else {
      // Bolt rifle
      ctx.moveTo(32, 120); ctx.lineTo(145, 108); ctx.lineTo(458, 108);
      ctx.lineTo(458, 118); ctx.lineTo(260, 122); ctx.lineTo(235, 134);
      ctx.lineTo(150, 128); ctx.lineTo(122, 158); ctx.lineTo(32, 152); ctx.closePath();
      ctx.moveTo(222, 108); ctx.lineTo(222, 92); ctx.lineTo(236, 92);
    }
    ctx.stroke();

    // Chalk label & price
    ctx.shadowBlur = 4;
    ctx.fillStyle = 'rgba(248, 250, 252, 0.9)';
    ctx.font = 'bold 30px "Barlow Condensed", "Arial Narrow", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(def.name, 256, 62);
    ctx.fillStyle = 'rgba(252, 211, 77, 0.95)';
    ctx.font = 'bold 28px ui-monospace, monospace';
    ctx.fillText(`${def.wallCost ?? 0} PTS`, 256, 232);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.ownedTextures.push(tex);
    return tex;
  }

  public makeMedkitWallTexture(cost = 50): THREE.CanvasTexture {
    const [c, ctx] = makeCanvas(512, 256);
    ctx.clearRect(0, 0, 512, 256);

    const g = ctx.createRadialGradient(256, 128, 18, 256, 128, 210);
    g.addColorStop(0, 'rgba(52, 211, 153, 0.2)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 256);

    ctx.strokeStyle = 'rgba(110, 231, 183, 0.96)';
    ctx.lineWidth = 6;
    ctx.lineJoin = 'round';
    ctx.shadowColor = 'rgba(16, 185, 129, 0.85)';
    ctx.shadowBlur = 14;

    // Medkit case outline
    ctx.strokeRect(184, 86, 144, 100);
    ctx.strokeRect(228, 68, 56, 18);
    // Bold glowing cross inside
    ctx.fillStyle = 'rgba(52, 211, 153, 0.92)';
    ctx.fillRect(244, 106, 24, 60);
    ctx.fillRect(226, 124, 60, 24);

    ctx.shadowBlur = 4;
    ctx.fillStyle = 'rgba(248, 250, 252, 0.94)';
    ctx.font = 'bold 30px "Barlow Condensed", "Arial Narrow", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('HEALTH KIT [H]', 256, 52);
    ctx.fillStyle = 'rgba(252, 211, 77, 0.95)';
    ctx.font = 'bold 28px ui-monospace, monospace';
    ctx.fillText(`${cost} PTS`, 256, 228);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.ownedTextures.push(tex);
    return tex;
  }

  public makeGrenadeWallTexture(cost = 50): THREE.CanvasTexture {
    const [c, ctx] = makeCanvas(512, 256);
    ctx.clearRect(0, 0, 512, 256);

    const g = ctx.createRadialGradient(256, 128, 18, 256, 128, 210);
    g.addColorStop(0, 'rgba(245, 158, 11, 0.22)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 256);

    ctx.strokeStyle = 'rgba(253, 224, 71, 0.96)';
    ctx.fillStyle = 'rgba(251, 191, 36, 0.2)';
    ctx.lineWidth = 5;
    ctx.lineJoin = 'round';
    ctx.shadowColor = 'rgba(245, 158, 11, 0.85)';
    ctx.shadowBlur = 14;

    // Pineapple frag body silhouette
    ctx.beginPath();
    ctx.ellipse(256, 134, 42, 52, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Waffle grid lines inside grenade silhouette
    ctx.lineWidth = 3;
    for (const dy of [-22, 0, 22]) {
      ctx.beginPath();
      ctx.moveTo(218, 134 + dy);
      ctx.lineTo(294, 134 + dy);
      ctx.stroke();
    }
    for (const dx of [-16, 16]) {
      ctx.beginPath();
      ctx.moveTo(256 + dx, 86);
      ctx.lineTo(256 + dx, 182);
      ctx.stroke();
    }

    // Fuze head, safety spoon & pull ring
    ctx.lineWidth = 5;
    ctx.strokeRect(240, 68, 32, 16);
    ctx.beginPath();
    ctx.moveTo(272, 74);
    ctx.lineTo(308, 92);
    ctx.lineTo(306, 154);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(222, 78, 13, 0, Math.PI * 2);
    ctx.stroke();

    ctx.shadowBlur = 4;
    ctx.fillStyle = 'rgba(248, 250, 252, 0.94)';
    ctx.font = 'bold 30px "Barlow Condensed", "Arial Narrow", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('FRAG GRENADE [G]', 256, 46);
    ctx.fillStyle = 'rgba(252, 211, 77, 0.95)';
    ctx.font = 'bold 28px ui-monospace, monospace';
    ctx.fillText(`${cost} PTS`, 256, 228);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.ownedTextures.push(tex);
    return tex;
  }

  public makePerkPanelTexture(perk: PerkDef): THREE.CanvasTexture {
    const [c, ctx] = makeCanvas(256, 512);
    ctx.fillStyle = '#141517';
    ctx.fillRect(0, 0, 256, 512);

    const grad = ctx.createLinearGradient(0, 0, 0, 512);
    grad.addColorStop(0, perk.hex);
    grad.addColorStop(0.55, '#18181b');
    grad.addColorStop(1, '#09090b');
    ctx.fillStyle = grad;
    ctx.fillRect(14, 14, 228, 484);

    // Vintage badge circle
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(128, 175, 72, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 48px "Oswald", "Arial Narrow", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(perk.shortName, 128, 176);

    ctx.font = 'bold 26px "Barlow Condensed", "Arial Narrow", sans-serif';
    const parts = perk.name.split(' ');
    parts.forEach((p, idx) => ctx.fillText(p, 128, 290 + idx * 32));

    ctx.fillStyle = '#fde68a';
    ctx.font = 'bold 30px ui-monospace, monospace';
    ctx.fillText(`${perk.cost}`, 128, 420);
    ctx.font = 'bold 16px ui-monospace, monospace';
    ctx.fillStyle = '#e2e8f0';
    ctx.fillText(perk.description, 128, 460);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.ownedTextures.push(tex);
    return tex;
  }

  public makeStencilSign(text: string, subtext = '', bg = '#1b1d20', accent = '#9ca3af'): THREE.CanvasTexture {
    const [c, ctx] = makeCanvas(512, 160);
    // Weathered enameled steel plate (no loud glowing HTML borders!)
    const g = ctx.createLinearGradient(0, 0, 0, 160);
    g.addColorStop(0, bg);
    g.addColorStop(1, '#101214');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 160);

    // Subtle brushed grime streaks & chipped oxidized edge patina
    for (let i = 0; i < 42; i++) {
      ctx.fillStyle = hash(i, 3, 77) > 0.5 ? 'rgba(0,0,0,0.18)' : 'rgba(130,88,60,0.08)';
      const gx = hash(i, 1, 77) * 512;
      ctx.fillRect(gx, 0, 2 + hash(i, 2, 77) * 14, 160);
    }
    ctx.strokeStyle = 'rgba(20, 22, 24, 0.9)';
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, 502, 150);
    ctx.strokeStyle = 'rgba(180, 168, 150, 0.24)';
    ctx.lineWidth = 2;
    ctx.strokeRect(14, 14, 484, 132);

    // Corner mounting rivets
    for (const rx of [28, 484]) {
      for (const ry of [28, 132]) {
        ctx.fillStyle = '#0d0f11';
        ctx.beginPath(); ctx.arc(rx, ry, 7, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#52575e';
        ctx.beginPath(); ctx.arc(rx - 1, ry - 1, 4.5, 0, Math.PI * 2); ctx.fill();
      }
    }

    // Muted rusted accent bar along bottom only (zero arcade neon outline)
    ctx.fillStyle = accent;
    ctx.globalAlpha = 0.62;
    ctx.fillRect(14, 142, 484, 5);
    ctx.globalAlpha = 1;

    ctx.fillStyle = '#d6d1c6';
    ctx.font = 'bold 62px "Oswald", "Arial Narrow", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 256, subtext ? 62 : 80);
    if (subtext) {
      ctx.fillStyle = '#a89f8d';
      ctx.font = 'bold 24px ui-monospace, monospace';
      ctx.fillText(subtext, 256, 114);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.ownedTextures.push(tex);
    return tex;
  }

  private makeConcreteCanvas(base: string, dark: string, seed: number): HTMLCanvasElement {
    const [c, ctx] = makeCanvas(512, 512);
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, 512, 512);

    // Poured concrete panels
    ctx.strokeStyle = 'rgba(0,0,0,0.28)';
    ctx.lineWidth = 3;
    for (let y = 0; y < 512; y += 128) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(512, y); ctx.stroke();
    }
    for (let x = 0; x < 512; x += 256) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 512); ctx.stroke();
    }

    // Mottled grime patches
    for (let i = 0; i < 650; i++) {
      const px = hash(i, 1, seed) * 512;
      const py = hash(i, 2, seed) * 512;
      const r = 6 + hash(i, 3, seed) * 32;
      ctx.fillStyle = hash(i, 4, seed) > 0.5 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.05)';
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Vertical damp streaks
    const streak = ctx.createLinearGradient(0, 0, 0, 512);
    streak.addColorStop(0, 'rgba(0,0,0,0.38)');
    streak.addColorStop(0.25, 'rgba(0,0,0,0.04)');
    streak.addColorStop(0.75, 'rgba(0,0,0,0.08)');
    streak.addColorStop(1, dark);
    ctx.fillStyle = streak;
    ctx.fillRect(0, 0, 512, 512);

    // Hairline cracks
    ctx.strokeStyle = 'rgba(10,12,14,0.45)';
    ctx.lineWidth = 1.5;
    for (let k = 0; k < 5; k++) {
      let cx = hash(k, 10, seed) * 512;
      let cy = hash(k, 11, seed) * 260;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      for (let s = 0; s < 10; s++) {
        cx += (hash(k, s + 20, seed) - 0.5) * 34;
        cy += hash(k, s + 40, seed) * 32;
        ctx.lineTo(cx, cy);
      }
      ctx.stroke();
    }

    // Formwork tie holes
    for (let row = 64; row < 512; row += 128) {
      for (let col = 64; col < 512; col += 128) {
        ctx.fillStyle = 'rgba(0,0,0,0.48)';
        ctx.beginPath(); ctx.arc(col, row, 4, 0, Math.PI * 2); ctx.fill();
      }
    }
    return c;
  }

  /**
   * Computes a true RGB tangent-space Normal Map using a Sobel filter over luminance height.
   * Gives cracks, mortar joints, formwork holes, and steel seams genuine directional relief.
   */
  private makeNormalFromCanvas(src: HTMLCanvasElement, strength = 2.2): HTMLCanvasElement {
    const w = src.width;
    const h = src.height;
    const sCtx = src.getContext('2d')!;
    const data = sCtx.getImageData(0, 0, w, h).data;
    const lum = new Float32Array(w * h);
    for (let i = 0; i < w * h; i++) {
      lum[i] = (0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2]) / 255;
    }

    const [c, ctx] = makeCanvas(w, h);
    const out = ctx.createImageData(w, h);
    const od = out.data;
    const sample = (x: number, y: number): number => lum[((y + h) % h) * w + ((x + w) % w)];

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const tl = sample(x - 1, y - 1);
        const t = sample(x, y - 1);
        const tr = sample(x + 1, y - 1);
        const l = sample(x - 1, y);
        const r = sample(x + 1, y);
        const bl = sample(x - 1, y + 1);
        const b = sample(x, y + 1);
        const br = sample(x + 1, y + 1);

        const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
        const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
        const dz = 1.0;
        const inv = 1 / Math.hypot(dx, dy, dz);

        const idx = (y * w + x) * 4;
        od[idx] = Math.round((dx * inv * 0.5 + 0.5) * 255);
        od[idx + 1] = Math.round((dy * inv * 0.5 + 0.5) * 255);
        od[idx + 2] = Math.round((dz * inv * 0.5 + 0.5) * 255);
        od[idx + 3] = 255;
      }
    }
    ctx.putImageData(out, 0, 0);
    return c;
  }

  /**
   * Derives a physically plausible Roughness Map (darker damp crevices glint softly,
   * brighter dusty ridges stay matte).
   */
  private makeRoughnessFromCanvas(src: HTMLCanvasElement, minRough: number, maxRough: number): HTMLCanvasElement {
    const w = src.width;
    const h = src.height;
    const sCtx = src.getContext('2d')!;
    const data = sCtx.getImageData(0, 0, w, h).data;
    const [c, ctx] = makeCanvas(w, h);
    const out = ctx.createImageData(w, h);
    const od = out.data;
    for (let i = 0; i < w * h; i++) {
      const l = (0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2]) / 255;
      const r = Math.round((minRough + l * (maxRough - minRough)) * 255);
      od[i * 4] = r;
      od[i * 4 + 1] = r;
      od[i * 4 + 2] = r;
      od[i * 4 + 3] = 255;
    }
    ctx.putImageData(out, 0, 0);
    return c;
  }

  private makeTileFloorCanvas(): HTMLCanvasElement {
    const [c, ctx] = makeCanvas(512, 512);
    ctx.fillStyle = '#323438';
    ctx.fillRect(0, 0, 512, 512);
    for (let y = 0; y < 512; y += 128) {
      for (let x = 0; x < 512; x += 128) {
        const shade = Math.floor(42 + hash(x, y, 8) * 18);
        ctx.fillStyle = `rgb(${shade}, ${shade + 1}, ${shade + 2})`;
        ctx.fillRect(x + 2, y + 2, 124, 124);
      }
    }
    for (let i = 0; i < 900; i++) {
      ctx.fillStyle = hash(i, 3, 9) > 0.5 ? 'rgba(0,0,0,0.06)' : 'rgba(200,200,190,0.03)';
      ctx.fillRect(hash(i, 1, 9) * 512, hash(i, 2, 9) * 512, 4, 4);
    }
    return c;
  }

  private makeBrickCanvas(): HTMLCanvasElement {
    const [c, ctx] = makeCanvas(512, 512);
    ctx.fillStyle = '#24211f';
    ctx.fillRect(0, 0, 512, 512);
    const bh = 32;
    const bw = 64;
    for (let r = 0; r < 16; r++) {
      const offset = r % 2 === 0 ? 0 : bw / 2;
      for (let col = -1; col < 9; col++) {
        const v = hash(col + 2, r + 5, 31);
        const rr = Math.floor(78 + v * 36);
        const gg = Math.floor(44 + v * 22);
        const bb = Math.floor(36 + v * 16);
        ctx.fillStyle = `rgb(${rr},${gg},${bb})`;
        ctx.fillRect(col * bw + offset + 2, r * bh + 2, bw - 4, bh - 4);
      }
    }
    return c;
  }

  private makeTrenchGroundCanvas(): HTMLCanvasElement {
    const [c, ctx] = makeCanvas(512, 512);
    ctx.fillStyle = '#23201b';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 1400; i++) {
      const x = hash(i, 1, 77) * 512;
      const y = hash(i, 2, 77) * 512;
      const r = 2 + hash(i, 3, 77) * 14;
      const v = hash(i, 4, 77);
      ctx.fillStyle = v > 0.65 ? 'rgba(65, 62, 52, 0.35)' : v > 0.25 ? 'rgba(30, 26, 20, 0.45)' : 'rgba(42, 48, 34, 0.3)';
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    }
    return c;
  }

  private makeSteelPlateCanvas(): HTMLCanvasElement {
    const [c, ctx] = makeCanvas(256, 256);
    ctx.fillStyle = '#33383e';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, 248, 248);
    for (let y = 16; y < 256; y += 32) {
      for (let x = 16; x < 256; x += 32) {
        ctx.fillStyle = 'rgba(180,190,200,0.16)';
        ctx.fillRect(x - 6, y - 2, 12, 4);
        ctx.fillRect(x - 2, y - 6, 4, 12);
      }
    }
    return c;
  }

  private makeBlastDoorCanvas(): HTMLCanvasElement {
    const [c, ctx] = makeCanvas(512, 512);
    // Horizontal corrugated roll-up industrial shutter slats with heavy grime
    for (let y = 0; y < 512; y += 24) {
      const g = ctx.createLinearGradient(0, y, 0, y + 24);
      g.addColorStop(0, '#1e2124');
      g.addColorStop(0.28, '#363a3e');
      g.addColorStop(0.68, '#2b2f33');
      g.addColorStop(1, '#141618');
      ctx.fillStyle = g;
      ctx.fillRect(0, y, 512, 24);
    }
    // Vertical oxidized oil/rust streaks dripping down the shutter slats
    for (let i = 0; i < 36; i++) {
      const x = hash(i, 1, 88) * 512;
      const h = 110 + hash(i, 2, 88) * 380;
      const rg = ctx.createLinearGradient(x, 0, x, h);
      rg.addColorStop(0, 'rgba(66, 36, 22, 0.36)');
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = rg;
      ctx.fillRect(x, 0, 5 + hash(i, 3, 88) * 14, h);
    }
    // Scratched weathered hazard stripe across bottom-third
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 344, 512, 52); ctx.clip();
    ctx.fillStyle = '#8a621c';
    ctx.fillRect(0, 344, 512, 52);
    ctx.fillStyle = '#17181a';
    for (let x = -60; x < 540; x += 52) {
      ctx.beginPath();
      ctx.moveTo(x, 344); ctx.lineTo(x + 26, 344);
      ctx.lineTo(x - 10, 396); ctx.lineTo(x - 36, 396);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
    // Faded stenciled industrial bay mark
    ctx.fillStyle = 'rgba(205, 198, 184, 0.56)';
    ctx.font = 'bold 42px "Oswald", "Arial Narrow", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SEALED · BAY 04', 256, 178);
    ctx.font = 'bold 20px ui-monospace, monospace';
    ctx.fillStyle = 'rgba(180, 170, 152, 0.42)';
    ctx.fillText('AUTHORIZED PERSONNEL ONLY', 256, 220);
    // Wear/scratches across lower steel
    for (let i = 0; i < 65; i++) {
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.fillRect(hash(i, 4, 89) * 512, 330 + hash(i, 5, 89) * 180, 6 + hash(i, 6, 89) * 28, 2);
    }
    return c;
  }

  private makeWoodCanvas(): HTMLCanvasElement {
    const [c, ctx] = makeCanvas(256, 256);
    ctx.fillStyle = '#4e3622';
    ctx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 32) {
      const shade = Math.floor(hash(y, 1, 51) * 28);
      ctx.fillStyle = `rgb(${78 + shade}, ${52 + shade * 0.65}, ${32 + shade * 0.4})`;
      ctx.fillRect(0, y, 256, 30);
      ctx.strokeStyle = 'rgba(20,12,6,0.45)';
      ctx.lineWidth = 2;
      for (let g = 0; g < 6; g++) {
        ctx.beginPath();
        const gy = y + 4 + g * 4.5;
        ctx.moveTo(0, gy);
        ctx.bezierCurveTo(85, gy + (hash(g, y, 52) - 0.5) * 4, 170, gy - (hash(g, y, 53) - 0.5) * 4, 256, gy);
        ctx.stroke();
      }
    }
    return c;
  }

  private makeSandbagCanvas(): HTMLCanvasElement {
    const [c, ctx] = makeCanvas(256, 128);
    ctx.fillStyle = '#6c624d';
    ctx.fillRect(0, 0, 256, 128);
    for (let i = 0; i < 600; i++) {
      ctx.fillStyle = hash(i, 1, 61) > 0.5 ? 'rgba(0,0,0,0.08)' : 'rgba(240,225,190,0.05)';
      ctx.fillRect(hash(i, 2, 61) * 256, hash(i, 3, 61) * 128, 3, 2);
    }
    ctx.strokeStyle = 'rgba(30,25,18,0.45)';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, 252, 60);
    ctx.strokeRect(2, 66, 252, 60);
    return c;
  }

  private makeCrateCanvas(): HTMLCanvasElement {
    const [c, ctx] = makeCanvas(256, 256);
    ctx.drawImage(this.makeWoodCanvas(), 0, 0);
    ctx.strokeStyle = '#2b2016';
    ctx.lineWidth = 18;
    ctx.strokeRect(9, 9, 238, 238);
    ctx.fillStyle = '#fef3c7';
    ctx.font = 'bold 110px "Oswald", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = '#f59e0b';
    ctx.shadowBlur = 24;
    ctx.fillText('?', 128, 134);
    return c;
  }

  private makeHazardCanvas(): HTMLCanvasElement {
    const [c, ctx] = makeCanvas(256, 64);
    ctx.fillStyle = '#eab308';
    ctx.fillRect(0, 0, 256, 64);
    ctx.fillStyle = '#111827';
    for (let x = -64; x < 320; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, 0); ctx.lineTo(x + 32, 0);
      ctx.lineTo(x, 64); ctx.lineTo(x - 32, 64);
      ctx.closePath(); ctx.fill();
    }
    return c;
  }

  private makePapCamoCanvas(): HTMLCanvasElement {
    const [c, ctx] = makeCanvas(256, 256);
    ctx.fillStyle = '#111827';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 3;
    for (let i = 0; i < 28; i++) {
      let x = Math.floor(hash(i, 1, 99) * 16) * 16;
      let y = Math.floor(hash(i, 2, 99) * 16) * 16;
      ctx.beginPath(); ctx.moveTo(x, y);
      for (let s = 0; s < 4; s++) {
        if (s % 2 === 0) x += (hash(i, s + 3, 99) > 0.5 ? 1 : -1) * 32;
        else y += (hash(i, s + 7, 99) > 0.5 ? 1 : -1) * 32;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath(); ctx.arc(x, y, 4, 0, Math.PI * 2); ctx.fill();
    }
    return c;
  }

  private makeRadialGlow(): THREE.CanvasTexture {
    const [c, ctx] = makeCanvas(128, 128);
    const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.28, 'rgba(255,255,255,0.65)');
    g.addColorStop(0.65, 'rgba(255,255,255,0.12)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private makeSmokePuff(): THREE.CanvasTexture {
    const [c, ctx] = makeCanvas(128, 128);
    const g = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
    g.addColorStop(0, 'rgba(200,200,205,0.65)');
    g.addColorStop(0.5, 'rgba(130,130,138,0.28)');
    g.addColorStop(1, 'rgba(90,90,95,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  public dispose(): void {
    this.ownedTextures.forEach((t) => t.dispose());
    this.ownedMaterials.forEach((m) => m.dispose());
  }
}
