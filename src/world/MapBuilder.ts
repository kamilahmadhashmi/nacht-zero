import * as THREE from 'three';
import { computeBoundsTree, disposeBoundsTree, acceleratedRaycast } from 'three-mesh-bvh';
import { GRENADE_COST, MEDKIT_COST, PACK_A_PUNCH_COST, PERKS } from '../game/constants';
import type { AABB, DoorSpec, PerkStationSpec, WallBuySpec, WindowSpec } from '../game/types';
import type { MapBlueprint } from './MapData';
import type { TextureFactory } from './TextureFactory';
import { applyWorldBoxUVs, applyWorldPlaneUVs, buildWorldDetail, type LivingWorldParticles } from './WorldDetail';

// Attach `three-mesh-bvh` spatial acceleration once for ultra-fast bullet/wall raycasting
const geoProto = THREE.BufferGeometry.prototype as unknown as {
  computeBoundsTree?: typeof computeBoundsTree;
  disposeBoundsTree?: typeof disposeBoundsTree;
};
if (!geoProto.computeBoundsTree) {
  geoProto.computeBoundsTree = computeBoundsTree;
  geoProto.disposeBoundsTree = disposeBoundsTree;
  (THREE.Mesh.prototype as unknown as { raycast: typeof acceleratedRaycast }).raycast = acceleratedRaycast;
}

export interface BuiltDoor {
  spec: DoorSpec;
  mesh: THREE.Group;
  collider: AABB;
  opened: boolean;
  openProgress: number;
  baseY: number;
}

export interface BuiltWindow {
  spec: WindowSpec;
  boards: THREE.Mesh[];
  boardCount: number; // 0..4
  repairedThisRound: number;
}

export interface BuiltLight {
  light: THREE.PointLight;
  bulbMat: THREE.MeshBasicMaterial;
  halo: THREE.Sprite;
  baseIntensity: number;
  baseColor: number;
  powerColor: number;
  flicker: boolean;
  requiresPower: boolean;
  phase: number;
}

export interface BuiltMysteryBox {
  group: THREE.Group;
  lid: THREE.Group;
  beam: THREE.Mesh;
  displayMount: THREE.Group;
  position: THREE.Vector3;
}

export interface BuiltPackAPunch {
  group: THREE.Group;
  coreMesh: THREE.Mesh;
  light: THREE.PointLight;
  position: THREE.Vector3;
}

export interface BuiltPowerSwitch {
  group: THREE.Group;
  lever: THREE.Group;
  light: THREE.PointLight;
  statusMat: THREE.MeshBasicMaterial;
  position: THREE.Vector3;
}

export interface BuiltTrap {
  arcGroup: THREE.Group;
  switchLever: THREE.Group;
  light: THREE.PointLight;
  active: boolean;
  timer: number;
  cooldown: number;
}

export interface BuiltPerkMachine {
  spec: PerkStationSpec;
  group: THREE.Group;
  light: THREE.PointLight;
  panelMat: THREE.MeshStandardMaterial;
}

export interface BuiltMap {
  root: THREE.Group;
  staticColliders: AABB[];
  bulletMeshes: THREE.Object3D[];
  doors: BuiltDoor[];
  windows: BuiltWindow[];
  wallBuys: { spec: WallBuySpec; pos: THREE.Vector3 }[];
  medkitPos: THREE.Vector3;
  grenadePos: THREE.Vector3;
  perkMachines: BuiltPerkMachine[];
  lights: BuiltLight[];
  mysteryBox: BuiltMysteryBox;
  packAPunch: BuiltPackAPunch;
  powerSwitch: BuiltPowerSwitch;
  trap: BuiltTrap;
  dustPoints: THREE.Points;
  updateDetail: (
    dt: number,
    worldTime: number,
    powerOn: boolean,
    fogBlend: number,
    powerDip: number,
    particles: LivingWorldParticles | null,
    enableFx: boolean,
    blackout?: number,
    silhouetteSlot?: number,
    silhouetteAlpha?: number
  ) => void;
  dispose: () => void;
}

/**
 * Constructs the full playable Three.js scene from a MapBlueprint.
 */
export function buildMap(blueprint: MapBlueprint, tex: TextureFactory, enableDust: boolean): BuiltMap {
  const root = new THREE.Group();
  const staticColliders: AABB[] = [];
  const bulletMeshes: THREE.Object3D[] = [];
  const ownedGeos: THREE.BufferGeometry[] = [];
  const ownedMats: THREE.Material[] = [];
  const ownedTextures: THREE.Texture[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => { ownedGeos.push(g); return g; };
  const trackMat = <T extends THREE.Material>(m: T): T => { ownedMats.push(m); return m; };
  const trackTex = <T extends THREE.Texture>(t: T): T => { ownedTextures.push(t); return t; };

  // 1) Floors & Ceilings (world-scaled UVs so textures never stretch!)
  for (const f of blueprint.floors) {
    const geo = applyWorldPlaneUVs(
      new THREE.PlaneGeometry(f.w, f.d),
      f.w,
      f.d,
      f.mat === 'trench' ? 4.4 : 3.4
    );
    const mat = f.mat === 'trench' ? tex.trenchGround : tex.concreteFloor;
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(f.x, f.y ?? 0, f.z);
    mesh.receiveShadow = true;
    root.add(mesh);
    bulletMeshes.push(mesh);

    if (f.hasCeiling) {
      const ceilGeo = applyWorldPlaneUVs(new THREE.PlaneGeometry(f.w, f.d), f.w, f.d, 3.6);
      const ceil = new THREE.Mesh(ceilGeo, tex.ceilingMat);
      ceil.rotation.x = Math.PI / 2;
      ceil.position.set(f.x, f.ceilingY ?? 4.6, f.z);
      root.add(ceil);

      // Exposed industrial ceiling steel rafters (shared geometry per floor patch!)
      const beamCount = Math.max(2, Math.floor(f.d / 4.5));
      const beamGeo = trackGeo(applyWorldBoxUVs(new THREE.BoxGeometry(f.w, 0.28, 0.26), f.w, 0.28, 0.26, 2.4));
      for (let i = 0; i < beamCount; i++) {
        const bz = f.z - f.d / 2 + ((i + 0.5) / beamCount) * f.d;
        const beam = new THREE.Mesh(beamGeo, tex.rustyMetal);
        beam.position.set(f.x, (f.ceilingY ?? 4.6) - 0.14, bz);
        root.add(beam);
      }
    }
  }

  // 2) Architectural Walls, Pillars & Sandbags (real-world meter box-projected UVs!)
  const matMap = {
    concrete: tex.concreteWall,
    dark: tex.darkConcreteWall,
    brick: tex.brickWall,
    steel: tex.rustyMetal,
    sandbag: tex.sandbagMat,
    wood: tex.woodPlankMat,
  };
  const tileMetersMap = {
    concrete: 3.1,
    dark: 3.0,
    brick: 2.5,
    steel: 2.2,
    sandbag: 1.4,
    wood: 1.9,
  };

  for (const w of blueprint.walls) {
    const isFreightBoxcar = Math.abs(w.z + 15.2) < 0.2 && w.w > 6;
    const isCentralCol = Math.abs(Math.abs(w.x) - 4.8) < 0.1 && Math.abs(w.z - 2.2) < 0.1;

    const geo = applyWorldBoxUVs(new THREE.BoxGeometry(w.w, w.h, w.d), w.w, w.h, w.d, tileMetersMap[w.mat]);
    const mesh = new THREE.Mesh(geo, matMap[w.mat]);
    mesh.position.set(w.x, w.y, w.z);
    if (isFreightBoxcar) {
      // Custom detailed railcar replaces bare box visually while keeping exact collider & raycast!
      mesh.visible = false;
    } else if (isCentralCol) {
      // Keep weathered dark steel core flush inside riveted H-beam column assembly
      mesh.material = tex.darkConcreteWall;
      mesh.castShadow = w.castShadow ?? false;
      mesh.receiveShadow = true;
    } else {
      mesh.castShadow = w.castShadow ?? false;
      mesh.receiveShadow = true;
    }
    root.add(mesh);
    bulletMeshes.push(mesh);

    if (w.collides !== false) {
      staticColliders.push({
        minX: w.x - w.w / 2,
        maxX: w.x + w.w / 2,
        minY: w.y - w.h / 2,
        maxY: w.y + w.h / 2,
        minZ: w.z - w.d / 2,
        maxZ: w.z + w.d / 2,
      });
    }
  }

  // 3) Buyable Doors & Debris Barricades
  const doors: BuiltDoor[] = [];
  for (const d of blueprint.doors) {
    const group = new THREE.Group();
    group.position.set(d.x, d.height / 2, d.z);
    if (d.kind === 'blast') {
      // Keep full 0..1 UVs on stenciled blast doors so "LOCKED SECTOR" never wraps/clips!
      const panel = new THREE.Mesh(new THREE.BoxGeometry(d.width, d.height, d.depth), tex.blastDoorMat);
      panel.castShadow = true;
      panel.receiveShadow = true;
      group.add(panel);
      bulletMeshes.push(panel);
    } else {
      // Grounded stacked timber/concrete debris barricade seated flush at floor y = 0!
      const baseH = d.height * 0.78;
      const base = new THREE.Mesh(
        applyWorldBoxUVs(new THREE.BoxGeometry(d.width * 0.96, baseH, d.depth), d.width, baseH, d.depth, 2.0),
        tex.debrisMat
      );
      base.position.y = baseH / 2 - d.height / 2;
      base.castShadow = true;
      base.receiveShadow = true;
      group.add(base);
      bulletMeshes.push(base);
      for (let i = 0; i < 6; i++) {
        const pw = d.width * (0.72 + (i % 3) * 0.1);
        const plank = new THREE.Mesh(
          applyWorldBoxUVs(new THREE.BoxGeometry(pw, 0.22, 0.16), pw, 0.22, 0.16, 1.8),
          tex.woodPlankMat
        );
        plank.position.set((Math.random() - 0.5) * 0.55, -d.height / 2 + 0.36 + i * 0.44, (Math.random() - 0.5) * 0.32);
        plank.rotation.z = (Math.random() - 0.5) * 0.24;
        plank.castShadow = true;
        group.add(plank);
      }
      // Subtle amber caution strip across debris
      const strip = new THREE.Mesh(new THREE.BoxGeometry(d.width * 0.88, 0.16, d.depth + 0.08), tex.hazardMat);
      strip.position.y = 0.28;
      group.add(strip);
    }
    root.add(group);
    doors.push({
      spec: d,
      mesh: group,
      baseY: d.height / 2,
      collider: {
        minX: d.x - d.width / 2,
        maxX: d.x + d.width / 2,
        minY: 0,
        maxY: d.height,
        minZ: d.z - d.depth / 2,
        maxZ: d.z + d.depth / 2,
      },
      opened: false,
      openProgress: 0,
    });
  }

  // 4) Barricaded Exterior Windows (4 wooden planks + eerie moonlit silhouette backlight + god-ray shafts!)
  const windows: BuiltWindow[] = [];
  const winGlowMat = new THREE.MeshBasicMaterial({
    color: 0x9b5a3a,
    transparent: true,
    opacity: 0.32,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  // Soft gradient alpha texture for volumetric window moonlight shafts (no hard cone edges!)
  const rayCanvas = document.createElement('canvas');
  rayCanvas.width = 128;
  rayCanvas.height = 256;
  const rctx = rayCanvas.getContext('2d')!;
  const rg = rctx.createLinearGradient(0, 0, 0, 256);
  rg.addColorStop(0, 'rgba(255,255,255,0.85)');
  rg.addColorStop(0.35, 'rgba(255,255,255,0.32)');
  rg.addColorStop(1, 'rgba(255,255,255,0)');
  rctx.fillStyle = rg;
  rctx.fillRect(0, 0, 128, 256);
  rctx.globalCompositeOperation = 'destination-in';
  const hg = rctx.createLinearGradient(0, 0, 128, 0);
  hg.addColorStop(0, 'rgba(255,255,255,0)');
  hg.addColorStop(0.25, 'rgba(255,255,255,1)');
  hg.addColorStop(0.75, 'rgba(255,255,255,1)');
  hg.addColorStop(1, 'rgba(255,255,255,0)');
  rctx.fillStyle = hg;
  rctx.fillRect(0, 0, 128, 256);
  const rayTex = new THREE.CanvasTexture(rayCanvas);
  rayTex.colorSpace = THREE.SRGBColorSpace;

  const rayMat = new THREE.MeshBasicMaterial({
    map: rayTex,
    color: 0xff9b66,
    transparent: true,
    opacity: 0.14,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  for (const win of blueprint.windows) {
    const boards: THREE.Mesh[] = [];
    const rotY = Math.atan2(win.dirX, win.dirZ);
    // Exterior fog glow plane behind planks for crisp zombie silhouettes
    const glowPlane = new THREE.Mesh(new THREE.PlaneGeometry(win.width + 0.5, 2.2), winGlowMat);
    glowPlane.position.set(win.x - win.dirX * 1.4, 1.9, win.z - win.dirZ * 1.4);
    glowPlane.rotation.y = rotY;
    root.add(glowPlane);

    // Soft feathered moonlight shaft slanting cleanly from the window into the dusty bunker floor
    if (enableDust) {
      const shaft = new THREE.Mesh(new THREE.PlaneGeometry(win.width * 0.92, 4.8), rayMat);
      shaft.position.set(win.x + win.dirX * 1.6, 1.35, win.z + win.dirZ * 1.6);
      shaft.rotation.order = 'YXZ';
      shaft.rotation.y = rotY;
      shaft.rotation.x = -0.82;
      root.add(shaft);
    }

    for (let i = 0; i < 4; i++) {
      const board = new THREE.Mesh(new THREE.BoxGeometry(win.width + 0.15, 0.24, 0.1), tex.woodPlankMat);
      const y = 1.2 + i * 0.42;
      board.position.set(win.x, y, win.z);
      board.rotation.y = rotY;
      board.rotation.z = (i % 2 === 0 ? 1 : -1) * 0.04;
      board.castShadow = true;
      root.add(board);
      boards.push(board);
    }
    windows.push({ spec: win, boards, boardCount: 4, repairedThisRound: 0 });
  }

  // 5) Wall-Buy Chalk Outlines
  const wallBuys: { spec: WallBuySpec; pos: THREE.Vector3 }[] = [];
  for (const wb of blueprint.wallBuys) {
    const chalkTex = tex.makeWallBuyTexture(wb.weaponId);
    const mat = new THREE.MeshBasicMaterial({
      map: chalkTex,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.88), mat);
    plane.position.set(wb.x, wb.y, wb.z);
    plane.rotation.y = wb.rotY;
    root.add(plane);
    wallBuys.push({ spec: wb, pos: new THREE.Vector3(wb.x, wb.y, wb.z) });
  }

  // 5b) Health Kit Chalk Wall-Buy (50 PTS)
  const mw = blueprint.medkitWallBuy;
  const medkitTex = tex.makeMedkitWallTexture(MEDKIT_COST);
  const medkitMat = new THREE.MeshBasicMaterial({
    map: medkitTex,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const medkitPlane = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.78), medkitMat);
  medkitPlane.position.set(mw.x, mw.y, mw.z);
  medkitPlane.rotation.y = mw.rotY;
  root.add(medkitPlane);
  const medkitPos = new THREE.Vector3(mw.x, mw.y, mw.z);

  // 5c) Frag Grenade Chalk Wall-Buy right beside Health Kit (50 PTS, max 5)
  const gw = blueprint.grenadeWallBuy;
  const grenadeTex = tex.makeGrenadeWallTexture(GRENADE_COST);
  const grenadeMat = new THREE.MeshBasicMaterial({
    map: grenadeTex,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const grenadePlane = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.78), grenadeMat);
  grenadePlane.position.set(gw.x, gw.y, gw.z);
  grenadePlane.rotation.y = gw.rotY;
  root.add(grenadePlane);
  const grenadePos = new THREE.Vector3(gw.x, gw.y, gw.z);

  // 6) Perk Machines (5 distinct glowing cabinets)
  const perkMachines: BuiltPerkMachine[] = [];
  for (const ps of blueprint.perks) {
    const def = PERKS[ps.perkId];
    const g = new THREE.Group();
    g.position.set(ps.x, 0, ps.z);
    g.rotation.y = ps.rotY;

    const cab = new THREE.Mesh(new THREE.BoxGeometry(1.05, 2.25, 0.78), tex.steelPlate);
    cab.position.y = 1.125;
    cab.castShadow = true;
    g.add(cab);

    const panelTex = tex.makePerkPanelTexture(def);
    const panelMat = new THREE.MeshStandardMaterial({
      map: panelTex,
      emissive: new THREE.Color(def.color),
      emissiveMap: panelTex,
      emissiveIntensity: 0.25, // lights up strongly when Power turns on!
      roughness: 0.3,
    });
    const front = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.95), panelMat);
    front.position.set(0, 1.15, 0.405);
    g.add(front);

    const light = new THREE.PointLight(def.color, 1.8, 6.5);
    light.position.set(0, 1.8, 0.9);
    g.add(light);

    root.add(g);
    bulletMeshes.push(cab);
    staticColliders.push({
      minX: ps.x - 0.65,
      maxX: ps.x + 0.65,
      minY: 0,
      maxY: 2.3,
      minZ: ps.z - 0.65,
      maxZ: ps.z + 0.65,
    });
    perkMachines.push({ spec: ps, group: g, light, panelMat });
  }

  // 7) Mystery Box (with animated lid, golden light pillar & floating weapon mount!)
  const mbGroup = new THREE.Group();
  mbGroup.position.set(blueprint.mysteryBox.x, 0, blueprint.mysteryBox.z);
  mbGroup.rotation.y = blueprint.mysteryBox.rotY;

  const boxBase = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.82, 0.96), tex.crateMat);
  boxBase.position.y = 0.41;
  boxBase.castShadow = true;
  mbGroup.add(boxBase);

  const lidPivot = new THREE.Group();
  lidPivot.position.set(0, 0.82, -0.48);
  const lidMesh = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.16, 1.0), tex.woodPlankMat);
  lidMesh.position.set(0, 0.08, 0.48);
  lidPivot.add(lidMesh);
  mbGroup.add(lidPivot);

  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xfbbf24,
    transparent: true,
    opacity: 0.14,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.52, 8.5, 10, 1, true), beamMat);
  beam.position.set(0, 4.4, 0);
  mbGroup.add(beam);

  const displayMount = new THREE.Group();
  displayMount.position.set(0, 1.15, 0);
  mbGroup.add(displayMount);

  const mbLight = new THREE.PointLight(0xf59e0b, 6.5, 8.5);
  mbLight.position.set(0, 1.5, 0.4);
  mbGroup.add(mbLight);

  root.add(mbGroup);
  staticColliders.push({
    minX: blueprint.mysteryBox.x - 1.0,
    maxX: blueprint.mysteryBox.x + 1.0,
    minY: 0,
    maxY: 1.0,
    minZ: blueprint.mysteryBox.z - 0.8,
    maxZ: blueprint.mysteryBox.z + 0.8,
  });

  // 8) Pack-a-Punch Forge Machine
  const papGroup = new THREE.Group();
  papGroup.position.set(blueprint.packAPunch.x, 0, blueprint.packAPunch.z);
  papGroup.rotation.y = blueprint.packAPunch.rotY;

  const papBody = new THREE.Mesh(new THREE.BoxGeometry(2.0, 2.2, 1.15), tex.steelPlate);
  papBody.position.y = 1.1;
  papBody.castShadow = true;
  papGroup.add(papBody);
  const papTrim = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.24, 1.24), tex.hazardMat);
  papTrim.position.y = 2.15;
  papGroup.add(papTrim);

  const papCoreMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.35,
    roughness: 0.15,
    metalness: 0.8,
  });
  const papCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), papCoreMat);
  papCore.position.set(0, 1.38, 0.65);
  papGroup.add(papCore);

  const papSign = new THREE.Mesh(
    new THREE.PlaneGeometry(1.75, 0.56),
    new THREE.MeshBasicMaterial({ map: tex.makeStencilSign('FORGE Mk-II', `UPGRADE ${PACK_A_PUNCH_COST}`, '#0c1220', '#38bdf8') })
  );
  papSign.position.set(0, 2.55, 0.58);
  papGroup.add(papSign);

  const papLight = new THREE.PointLight(0x38bdf8, 2.5, 9);
  papLight.position.set(0, 1.9, 1.2);
  papGroup.add(papLight);
  root.add(papGroup);
  staticColliders.push({
    minX: blueprint.packAPunch.x - 1.1,
    maxX: blueprint.packAPunch.x + 1.1,
    minY: 0,
    maxY: 2.3,
    minZ: blueprint.packAPunch.z - 0.7,
    maxZ: blueprint.packAPunch.z + 0.7,
  });

  // 9) Main Power Switch (mounted flush against the concrete divider face at z = -6.65!)
  const psGroup = new THREE.Group();
  psGroup.position.set(blueprint.powerSwitch.x, 1.55, blueprint.powerSwitch.z + 0.99);
  psGroup.rotation.y = blueprint.powerSwitch.rotY;
  const psBox = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.82, 0.24), tex.steelPlate);
  psGroup.add(psBox);
  const leverPivot = new THREE.Group();
  leverPivot.position.set(0, -0.05, 0.16);
  const leverBar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.44, 0.08), tex.hazardMat);
  leverBar.position.y = 0.2;
  leverPivot.add(leverBar);
  leverPivot.rotation.x = 0.65; // starts OFF (down)
  psGroup.add(leverPivot);

  const statusMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
  const statusBulb = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 10), statusMat);
  statusBulb.position.set(0, 0.52, 0.08);
  psGroup.add(statusBulb);
  const swLight = new THREE.PointLight(0xef4444, 4.0, 5.5);
  swLight.position.set(0, 0.5, 0.55);
  psGroup.add(swLight);
  root.add(psGroup);

  // 10) Electric Arc Trap (wall switch + door-frame mounted coil rails & plasma bars)
  const tr = blueprint.trap;
  const trapSwitch = new THREE.Group();
  trapSwitch.position.set(tr.switchX, 1.25, tr.switchZ);
  trapSwitch.rotation.y = tr.rotY;
  const tsBox = new THREE.Mesh(new THREE.BoxGeometry(0.52, 1.1, 0.4), tex.steelPlate);
  tsBox.position.y = -0.3;
  trapSwitch.add(tsBox);
  const tsLever = new THREE.Group();
  tsLever.position.set(0, 0.0, 0.24);
  tsLever.add(new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.36, 0.08), tex.hazardMat));
  tsLever.rotation.x = 0.6;
  trapSwitch.add(tsLever);
  const switchGlow = new THREE.PointLight(0x38bdf8, 1.4, 4.5);
  switchGlow.position.set(0, 0.5, 0.6);
  trapSwitch.add(switchGlow);
  root.add(trapSwitch);

  const trapCenterX = (tr.minX + tr.maxX) / 2;
  const trapCenterZ = (tr.minZ + tr.maxZ) / 2;
  const trapSpanX = tr.maxX - tr.minX;
  const trapFrameDepth = Math.max(0.32, tr.maxZ - tr.minZ);
  const barHeights = [0.65, 1.15, 1.65, 2.15, 2.65];

  // Static steel busbar rails & insulator collars bolted to the inner door jambs
  const frameGroup = new THREE.Group();
  const railHeight = 3.16;
  const railGeo = new THREE.BoxGeometry(0.11, railHeight, Math.min(trapFrameDepth, 0.42));
  const collarGeo = new THREE.CylinderGeometry(0.065, 0.075, 0.14, 10);
  const tipMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.9,
    metalness: 0.75,
    roughness: 0.25,
  });
  const tipGeo = new THREE.SphereGeometry(0.052, 8, 8);

  for (const side of [-1, 1]) {
    const railX = trapCenterX + side * (trapSpanX / 2 - 0.055);
    const rail = new THREE.Mesh(railGeo, tex.steelPlate);
    rail.position.set(railX, railHeight / 2, trapCenterZ);
    frameGroup.add(rail);

    for (const barY of barHeights) {
      const collar = new THREE.Mesh(collarGeo, tex.steelPlate);
      collar.rotation.z = Math.PI / 2;
      collar.position.set(trapCenterX + side * (trapSpanX / 2 - 0.12), barY, trapCenterZ);
      frameGroup.add(collar);

      const tip = new THREE.Mesh(tipGeo, tipMat);
      tip.position.set(trapCenterX + side * (trapSpanX / 2 - 0.19), barY, trapCenterZ);
      frameGroup.add(tip);
    }
  }
  // Overhead lintel conduit tying both jamb rails together
  const headerBar = new THREE.Mesh(
    new THREE.BoxGeometry(trapSpanX, 0.12, Math.min(trapFrameDepth, 0.42)),
    tex.hazardMat
  );
  headerBar.position.set(trapCenterX, 3.12, trapCenterZ);
  frameGroup.add(headerBar);
  root.add(frameGroup);

  const tsLight = new THREE.PointLight(0x38bdf8, 1.2, 7.5);
  tsLight.position.set(trapCenterX, 1.7, trapCenterZ);
  root.add(tsLight);

  // Active high-voltage electric bars spanning strictly inside the door frame
  const arcGroup = new THREE.Group();
  const arcMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const arcCoreMat = new THREE.MeshBasicMaterial({
    color: 0xe0f2fe,
    transparent: true,
    opacity: 0.95,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const barLength = Math.max(0.4, trapSpanX - 0.34);
  const sheathGeo = new THREE.CylinderGeometry(0.036, 0.036, barLength, 8);
  const coreGeo = new THREE.CylinderGeometry(0.015, 0.015, barLength, 6);

  for (let i = 0; i < barHeights.length; i++) {
    const barY = barHeights[i];
    const barZ = trapCenterZ + (i % 2 === 0 ? -0.02 : 0.02);

    const sheath = new THREE.Mesh(sheathGeo, arcMat);
    sheath.rotation.z = Math.PI / 2;
    sheath.position.set(trapCenterX, barY, barZ);
    arcGroup.add(sheath);

    const core = new THREE.Mesh(coreGeo, arcCoreMat);
    core.rotation.z = Math.PI / 2;
    core.position.set(trapCenterX, barY, barZ);
    arcGroup.add(core);
  }
  arcGroup.visible = false;
  root.add(arcGroup);

  // 11) Hanging Lamps & Dynamic Lighting (shared fixture geometries!)
  const lights: BuiltLight[] = [];
  const bulbGeo = trackGeo(new THREE.SphereGeometry(0.14, 8, 8));
  const shadeGeo = trackGeo(new THREE.CylinderGeometry(0.16, 0.34, 0.22, 10, 1, true));
  const rodGeo = trackGeo(new THREE.CylinderGeometry(0.025, 0.025, 0.52, 6));
  for (let i = 0; i < blueprint.lights.length; i++) {
    const ls = blueprint.lights[i];
    const pl = new THREE.PointLight(ls.color, ls.intensity, ls.distance, 1.25);
    pl.position.set(ls.x, ls.y, ls.z);
    root.add(pl);

    const bulbMat = trackMat(new THREE.MeshBasicMaterial({ color: ls.color }));
    const bulb = new THREE.Mesh(bulbGeo, bulbMat);
    bulb.position.set(ls.x, ls.y + 0.08, ls.z);
    root.add(bulb);

    // Industrial hanging cage shade + ceiling drop rod
    const shade = new THREE.Mesh(shadeGeo, tex.steelPlate);
    shade.position.set(ls.x, ls.y + 0.24, ls.z);
    root.add(shade);
    const rod = new THREE.Mesh(rodGeo, tex.steelPlate);
    rod.position.set(ls.x, ls.y + 0.52, ls.z);
    root.add(rod);

    const haloMat = trackMat(new THREE.SpriteMaterial({
      map: tex.glowSpriteTex,
      color: ls.color,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }));
    const halo = new THREE.Sprite(haloMat);
    halo.position.set(ls.x, ls.y, ls.z);
    halo.scale.setScalar(2.4);
    root.add(halo);

    lights.push({
      light: pl,
      bulbMat,
      halo,
      baseIntensity: ls.intensity,
      baseColor: ls.color,
      powerColor: ls.powerColor ?? ls.color,
      flicker: ls.flicker ?? false,
      requiresPower: ls.requiresPower ?? false,
      phase: i * 1.9,
    });
  }

  // 12) Stenciled Bunker Signage
  for (const s of blueprint.signs) {
    const signTex = trackTex(tex.makeStencilSign(s.text, s.subtext, '#15171a', s.accent ?? '#d97706'));
    const sign = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(s.w ?? 2.6, s.h ?? 0.8)),
      trackMat(new THREE.MeshBasicMaterial({ map: signTex }))
    );
    sign.position.set(s.x, s.y, s.z);
    sign.rotation.y = s.rotY;
    root.add(sign);
  }

  // 13) Subtle floating dust / ash motes for rich atmospheric depth
  const dustCount = enableDust ? 180 : 40;
  const positions = new Float32Array(dustCount * 3);
  const { minX, maxX, minZ, maxZ } = blueprint.bounds;
  for (let i = 0; i < dustCount; i++) {
    positions[i * 3] = minX + Math.random() * (maxX - minX);
    positions[i * 3 + 1] = 0.5 + Math.random() * 4.5;
    positions[i * 3 + 2] = minZ + Math.random() * (maxZ - minZ);
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const dustMat = new THREE.PointsMaterial({
    color: 0xd6cfc2,
    size: 0.09,
    map: tex.glowSpriteTex,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const dustPoints = new THREE.Points(dustGeo, dustMat);
  root.add(dustPoints);

  // 14) Keep exact static collision boxes for corner crates & invoke WorldDetail
  // (real CC0 Poly Haven GLB barrels, crates, shelves, breaker boxes, lamps, CCTV, barriers!)
  const crateSpots = [{ x: -9.2, z: -4.2 }, { x: 9.2, z: -4.2 }, { x: -12, z: -20 }];
  for (const cs of crateSpots) {
    staticColliders.push({
      minX: cs.x - 0.58,
      maxX: cs.x + 0.58,
      minY: 0,
      maxY: 1.15,
      minZ: cs.z - 0.58,
      maxZ: cs.z + 0.58,
    });
  }

  const detailHandles = buildWorldDetail(
    root,
    blueprint,
    tex,
    enableDust,
    staticColliders,
    bulletMeshes,
    trackGeo,
    trackMat,
    trackTex
  );

  // Track rayTex/rayMat/winGlowMat/pap/dust/trap materials for clean map disposal
  ownedTextures.push(rayTex);
  ownedMats.push(winGlowMat, rayMat, beamMat, papCoreMat, statusMat, tipMat, arcMat, arcCoreMat, dustMat);
  ownedGeos.push(dustGeo, railGeo, collarGeo, tipGeo, sheathGeo, coreGeo);

  // Bake `three-mesh-bvh` bounding trees on static bullet-testable meshes for O(log N) raycasts
  for (const bm of bulletMeshes) {
    if (bm instanceof THREE.Mesh && !(bm instanceof THREE.InstancedMesh)) {
      const geo = bm.geometry as THREE.BufferGeometry & { computeBoundsTree?: () => void };
      if (geo.attributes.position && typeof geo.computeBoundsTree === 'function') {
        geo.computeBoundsTree();
      }
    }
  }

  // Collect any remaining per-map geometries & per-map materials created on child meshes
  // (without touching shared TextureFactory materials!)
  const sharedTexFactoryMats = new Set<THREE.Material>([
    tex.concreteWall,
    tex.darkConcreteWall,
    tex.concreteFloor,
    tex.ceilingMat,
    tex.brickWall,
    tex.trenchGround,
    tex.steelPlate,
    tex.rustyMetal,
    tex.boxcarMetal,
    tex.blastDoorMat,
    tex.woodPlankMat,
    tex.sandbagMat,
    tex.debrisMat,
    tex.crateMat,
    tex.hazardMat,
  ]);
  const sharedTexFactoryTextures = new Set<THREE.Texture>([
    tex.papCamoTex,
    tex.glowSpriteTex,
    tex.smokeSpriteTex,
  ]);
  const dispose = (): void => {
    detailHandles.dispose();
    const seenGeo = new Set<THREE.BufferGeometry>();
    const seenMat = new Set<THREE.Material>();
    const seenTex = new Set<THREE.Texture>();
    root.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Points || obj instanceof THREE.Sprite) {
        const g = (obj as THREE.Mesh).geometry as (THREE.BufferGeometry & { disposeBoundsTree?: () => void }) | undefined;
        if (g && !seenGeo.has(g)) {
          seenGeo.add(g);
          if (typeof g.disposeBoundsTree === 'function') {
            try { g.disposeBoundsTree(); } catch { /* ignore */ }
          }
          g.dispose();
        }
        const m = obj.material;
        const mats = Array.isArray(m) ? m : [m];
        for (const mat of mats) {
          if (!mat || seenMat.has(mat) || sharedTexFactoryMats.has(mat)) continue;
          seenMat.add(mat);
          const sm = mat as THREE.MeshStandardMaterial | THREE.MeshBasicMaterial | THREE.SpriteMaterial;
          if (sm.map && !sharedTexFactoryTextures.has(sm.map) && !seenTex.has(sm.map)) {
            seenTex.add(sm.map);
            sm.map.dispose();
          }
          if ('emissiveMap' in sm && sm.emissiveMap && !sharedTexFactoryTextures.has(sm.emissiveMap) && !seenTex.has(sm.emissiveMap)) {
            seenTex.add(sm.emissiveMap);
            sm.emissiveMap.dispose();
          }
          mat.dispose();
        }
      }
    });
    for (const g of ownedGeos) { if (!seenGeo.has(g)) { seenGeo.add(g); g.dispose(); } }
    for (const m of ownedMats) { if (!seenMat.has(m) && !sharedTexFactoryMats.has(m)) { seenMat.add(m); m.dispose(); } }
    for (const t of ownedTextures) { if (!seenTex.has(t) && !sharedTexFactoryTextures.has(t)) { seenTex.add(t); t.dispose(); } }
  };

  return {
    root,
    staticColliders,
    bulletMeshes,
    doors,
    windows,
    wallBuys,
    medkitPos,
    grenadePos,
    perkMachines,
    lights,
    mysteryBox: {
      group: mbGroup,
      lid: lidPivot,
      beam,
      displayMount,
      position: new THREE.Vector3(blueprint.mysteryBox.x, 0.85, blueprint.mysteryBox.z),
    },
    packAPunch: {
      group: papGroup,
      coreMesh: papCore,
      light: papLight,
      position: new THREE.Vector3(blueprint.packAPunch.x, 1.2, blueprint.packAPunch.z),
    },
    powerSwitch: {
      group: psGroup,
      lever: leverPivot,
      light: swLight,
      statusMat,
      position: new THREE.Vector3(blueprint.powerSwitch.x, 1.55, blueprint.powerSwitch.z + 0.99),
    },
    trap: {
      arcGroup,
      switchLever: tsLever,
      light: tsLight,
      active: false,
      timer: 0,
      cooldown: 0,
    },
    dustPoints,
    updateDetail: detailHandles.update,
    dispose,
  };
}
