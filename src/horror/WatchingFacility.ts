import * as THREE from 'three';

export interface DisplaceablePropDef {
  id: string;
  zoneId: string;
  posA: [number, number, number];
  rotA: number;
  posB: [number, number, number];
  rotB: number;
  color: number;
  kind: 'drum' | 'crate' | 'cart';
}

export interface PhantomDoorDef {
  id: string;
  zoneId: string;
  /** Rooms from which this phantom door is physically suitable to creak open behind the player */
  allowedZones: readonly string[];
  x: number;
  z: number;
  baseYaw: number;
  openSign: 1 | -1;
}

function makePropBox(pos: [number, number, number], kind: DisplaceablePropDef['kind']): THREE.Box3 {
  const hw = kind === 'drum' ? 0.30 : kind === 'cart' ? 0.42 : 0.40;
  const hh = kind === 'drum' ? 0.86 : kind === 'cart' ? 0.82 : 0.58;
  const hd = kind === 'drum' ? 0.30 : kind === 'cart' ? 0.26 : 0.38;
  return new THREE.Box3(
    new THREE.Vector3(pos[0] - hw, 0, pos[2] - hd),
    new THREE.Vector3(pos[0] + hw, hh, pos[2] + hd)
  );
}

function makeDoorBox(def: PhantomDoorDef): THREE.Box3 {
  if (def.baseYaw === 0) {
    return new THREE.Box3(new THREE.Vector3(def.x, 0, def.z - 0.55), new THREE.Vector3(def.x + 1.0, 2.12, def.z + 0.55));
  }
  return new THREE.Box3(new THREE.Vector3(def.x - 0.55, 0, def.z - 1.0), new THREE.Vector3(def.x + 0.55, 2.12, def.z));
}

export class WatchingFacility {
  public readonly root = new THREE.Group();
  public readonly displacedProps = new Map<
    string,
    { mesh: THREE.Object3D; def: DisplaceablePropDef; boxA: THREE.Box3; boxB: THREE.Box3; shifted: boolean }
  >();
  public readonly phantomDoors = new Map<
    string,
    { pivot: THREE.Group; def: PhantomDoorDef; box: THREE.Box3; angle: number }
  >();

  public displacementCount = 0;
  public trailPlacedCount = 0;
  public lastDisplacedId: string | null = null;

  private readonly trailMeshes: THREE.Mesh[] = [];
  private trailCursor = 0;
  private trailTex: THREE.CanvasTexture | null = null;
  private sharedMats: THREE.Material[] = [];
  private sharedGeos: THREE.BufferGeometry[] = [];
  private readonly crumbs: Array<{ x: number; z: number; yaw: number; zoneId: string }> = [];
  private lastCrumbX = 0;
  private lastCrumbZ = 0;

  private static readonly PROP_DEFS: readonly DisplaceablePropDef[] = [
    { id: 'bay_crate', zoneId: 'bay', posA: [-4.6, 0, 5.4], rotA: 0.14, posB: [-2.6, 0, 4.0], rotB: -0.68, color: 0x3b4036, kind: 'crate' },
    { id: 'ward_drum', zoneId: 'ward', posA: [-8.6, 0, 1.8], rotA: 0.0, posB: [-7.4, 0, 3.2], rotB: 0.85, color: 0x4b2a26, kind: 'drum' },
    { id: 'admin_cart', zoneId: 'admin', posA: [8.4, 0, 1.6], rotA: 0.18, posB: [6.8, 0, 2.9], rotB: -0.45, color: 0x3e4449, kind: 'cart' },
    { id: 'power_drum', zoneId: 'power', posA: [3.6, 0, -2.2], rotA: 0.0, posB: [2.1, 0, -1.2], rotB: 1.1, color: 0x523b26, kind: 'drum' },
  ];

  // Solid brick/concrete wall locations verified clear of ALL wall-buys, windows & progression gates!
  // dw_west: z=0.2..3.8 | dwb_stahl: (-10.55, 7.4) | dwb_viper: (10.55, 7.4) | depot_east_gate: x=2.6..7.4, z=-7
  private static readonly DOOR_DEFS: readonly PhantomDoorDef[] = [
    { id: 'ward_closet', zoneId: 'ward', allowedZones: ['bay', 'ward'], x: -10.56, z: -2.4, baseYaw: Math.PI / 2, openSign: 1 },
    { id: 'admin_records', zoneId: 'admin', allowedZones: ['bay', 'admin'], x: 10.56, z: -2.4, baseYaw: -Math.PI / 2, openSign: -1 },
    { id: 'power_cage', zoneId: 'power', allowedZones: ['bay', 'power'], x: 8.75, z: -6.58, baseYaw: 0, openSign: -1 },
  ];

  constructor() {
    this.root.name = 'nz006_watching_facility';
    this.buildProps();
    this.buildPhantomDoors();
    this.buildTrailPool();
  }

  private buildProps(): void {
    const crateGeo = new THREE.BoxGeometry(0.72, 0.58, 0.66);
    const drumGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.86, 12);
    const cartGeo = new THREE.BoxGeometry(0.76, 0.82, 0.44);
    this.sharedGeos.push(crateGeo, drumGeo, cartGeo);

    for (const def of WatchingFacility.PROP_DEFS) {
      const mat = new THREE.MeshStandardMaterial({ color: def.color, roughness: 0.86, metalness: def.kind === 'drum' ? 0.42 : 0.14 });
      this.sharedMats.push(mat);
      const geo = def.kind === 'drum' ? drumGeo : def.kind === 'cart' ? cartGeo : crateGeo;
      const halfH = def.kind === 'drum' ? 0.43 : def.kind === 'cart' ? 0.41 : 0.29;
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(def.posA[0], halfH, def.posA[2]);
      mesh.rotation.y = def.rotA;
      mesh.castShadow = false;
      mesh.receiveShadow = true;
      this.root.add(mesh);
      this.displacedProps.set(def.id, {
        mesh,
        def,
        boxA: makePropBox(def.posA, def.kind),
        boxB: makePropBox(def.posB, def.kind),
        shifted: false,
      });
    }
  }

  private buildPhantomDoors(): void {
    const panelGeo = new THREE.BoxGeometry(0.96, 2.08, 0.08);
    panelGeo.translate(0.48, 1.04, 0);
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x26292d, roughness: 0.82, metalness: 0.55 });
    const handleGeo = new THREE.BoxGeometry(0.06, 0.06, 0.18);
    handleGeo.translate(0.84, 0.98, 0.08);
    const handleMat = new THREE.MeshStandardMaterial({ color: 0x5c5348, roughness: 0.58, metalness: 0.72 });
    this.sharedGeos.push(panelGeo, handleGeo);
    this.sharedMats.push(frameMat, handleMat);

    for (const def of WatchingFacility.DOOR_DEFS) {
      const voidGeo = new THREE.PlaneGeometry(0.98, 2.10);
      const voidMat = new THREE.MeshBasicMaterial({ color: 0x030304 });
      this.sharedGeos.push(voidGeo);
      this.sharedMats.push(voidMat);
      const back = new THREE.Mesh(voidGeo, voidMat);
      if (def.baseYaw === 0) {
        back.position.set(def.x + 0.48, 1.05, def.z - 0.04);
      } else if (def.baseYaw > 0) {
        back.position.set(def.x - 0.02, 1.05, def.z - 0.48);
      } else {
        back.position.set(def.x + 0.02, 1.05, def.z - 0.48);
      }
      back.rotation.y = def.baseYaw;
      this.root.add(back);

      const pivot = new THREE.Group();
      pivot.position.set(def.x, 0, def.z);
      pivot.rotation.y = def.baseYaw;
      const leaf = new THREE.Mesh(panelGeo, frameMat);
      leaf.receiveShadow = true;
      leaf.castShadow = false;
      const handle = new THREE.Mesh(handleGeo, handleMat);
      pivot.add(leaf, handle);
      this.root.add(pivot);
      this.phantomDoors.set(def.id, { pivot, def, box: makeDoorBox(def), angle: 0 });
    }
  }

  private buildTrailPool(): void {
    let tex: THREE.CanvasTexture | null = null;
    if (typeof document !== 'undefined') {
      const c = document.createElement('canvas');
      c.width = 64;
      c.height = 64;
      const ctx = c.getContext('2d');
      if (ctx) {
        ctx.clearRect(0, 0, 64, 64);
        ctx.fillStyle = 'rgba(18, 9, 8, 0.94)';
        ctx.strokeStyle = 'rgba(82, 18, 18, 0.72)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(32, 20, 12, 15, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = 'rgba(6, 3, 3, 0.8)';
        ctx.lineWidth = 1.8;
        for (const ry of [13, 18, 23, 28]) {
          ctx.beginPath();
          ctx.moveTo(22, ry);
          ctx.lineTo(42, ry);
          ctx.stroke();
        }
        ctx.fillStyle = 'rgba(18, 9, 8, 0.92)';
        ctx.strokeStyle = 'rgba(82, 18, 18, 0.62)';
        ctx.beginPath();
        ctx.ellipse(32, 48, 9, 9, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      tex = new THREE.CanvasTexture(c);
      this.trailTex = tex;
    }

    const geo = new THREE.PlaneGeometry(0.42, 0.56);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      ...(tex ? { map: tex } : {}),
      transparent: true,
      opacity: 0.96,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
    });
    this.sharedGeos.push(geo);
    this.sharedMats.push(mat);

    for (let i = 0; i < 12; i++) {
      const m = new THREE.Mesh(geo, mat);
      m.visible = false;
      m.position.set(0, 0.025, 0);
      this.root.add(m);
      this.trailMeshes.push(m);
    }
  }

  public recordPlayerCrumb(x: number, z: number, yaw: number, zoneId: string): void {
    const dx = x - this.lastCrumbX;
    const dz = z - this.lastCrumbZ;
    if (dx * dx + dz * dz < 1.35) return;
    this.lastCrumbX = x;
    this.lastCrumbZ = z;
    this.crumbs.push({ x, z, yaw, zoneId });
    if (this.crumbs.length > 20) this.crumbs.shift();
  }

  /**
   * NZ-007: Full Box3 bounding-volume visibility checks!
   * Rejects ANY prop whose source OR target bounding volume intersects the camera frustum.
   */
  public findUnobservedDisplacementZone(
    curZone: string,
    visitedZones: ReadonlySet<string>,
    isBoxVisible: (box: THREE.Box3) => boolean
  ): string | null {
    for (const entry of this.displacedProps.values()) {
      const z = entry.def.zoneId;
      if (z === curZone) continue;
      if (!visitedZones.has(z)) continue;
      if (isBoxVisible(entry.boxA)) continue;
      if (isBoxVisible(entry.boxB)) continue;
      return z;
    }
    return null;
  }

  public displaceZonePropSafe(
    zoneId: string,
    curZone: string,
    isBoxVisible: (box: THREE.Box3) => boolean
  ): boolean {
    if (zoneId === curZone) return false;
    for (const entry of this.displacedProps.values()) {
      if (entry.def.zoneId !== zoneId) continue;
      if (isBoxVisible(entry.boxA)) return false;
      if (isBoxVisible(entry.boxB)) return false;
      entry.shifted = !entry.shifted;
      const p = entry.shifted ? entry.def.posB : entry.def.posA;
      const r = entry.shifted ? entry.def.rotB : entry.def.rotA;
      const halfH = entry.def.kind === 'drum' ? 0.43 : entry.def.kind === 'cart' ? 0.41 : 0.29;
      entry.mesh.position.set(p[0], halfH, p[2]);
      entry.mesh.rotation.y = r;
      this.displacementCount++;
      this.lastDisplacedId = entry.def.id;
      return true;
    }
    return false;
  }

  /**
   * NZ-007: Validates room suitability (`allowedZones`), behind-player dot (< -0.15),
   * distance (`2.5..14.0m`), AND full `THREE.Box3` frustum intersection!
   */
  public pickPhantomDoorBehindPlayer(
    px: number,
    pz: number,
    yaw: number,
    isBoxVisible: (box: THREE.Box3) => boolean,
    minDist = 2.5,
    maxDist = 14.0,
    curZone?: string
  ): string | null {
    const fwdX = -Math.sin(yaw);
    const fwdZ = -Math.cos(yaw);
    let bestId: string | null = null;
    let bestDist = Infinity;

    for (const [id, entry] of this.phantomDoors.entries()) {
      if (curZone && !entry.def.allowedZones.includes(curZone)) continue;
      const dx = entry.def.x - px;
      const dz = entry.def.z - pz;
      const dist = Math.hypot(dx, dz);
      if (dist < minDist || dist > maxDist) continue;
      const dot = (dx * fwdX + dz * fwdZ) / Math.max(0.001, dist);
      if (dot > -0.15) continue;
      if (isBoxVisible(entry.box)) continue;
      if (dist < bestDist) {
        bestDist = dist;
        bestId = id;
      }
    }
    return bestId;
  }

  public updatePhantomDoor(doorId: string | null, progress: number, dt: number): void {
    for (const [id, entry] of this.phantomDoors.entries()) {
      const target = id === doorId ? progress * 0.68 * entry.def.openSign : entry.angle * Math.max(0, 1 - dt * 0.10);
      entry.angle = id === doorId ? THREE.MathUtils.lerp(entry.angle, target, Math.min(1, dt * 3.5)) : target;
      entry.pivot.rotation.y = entry.def.baseYaw + entry.angle;
    }
  }

  public revealStalkerTrail(px: number, pz: number, yaw: number): number {
    const nearby = this.crumbs.filter((c) => Math.hypot(c.x - px, c.z - pz) < 6.0);
    const chosen = nearby.length >= 2
      ? nearby.slice(-4)
      : [
          { x: px + Math.sin(yaw) * 1.4, z: pz + Math.cos(yaw) * 1.4, yaw, zoneId: 'bay' },
          { x: px + Math.sin(yaw) * 2.15, z: pz + Math.cos(yaw) * 2.15, yaw, zoneId: 'bay' },
          { x: px + Math.sin(yaw) * 2.9, z: pz + Math.cos(yaw) * 2.9, yaw, zoneId: 'bay' },
          { x: px + Math.sin(yaw) * 3.65, z: pz + Math.cos(yaw) * 3.65, yaw, zoneId: 'bay' },
        ];
    let added = 0;
    for (let i = 0; i < chosen.length; i++) {
      const c = chosen[i];
      const m = this.trailMeshes[this.trailCursor % this.trailMeshes.length];
      this.trailCursor++;
      const lat = (i % 2 === 0 ? -1 : 1) * 0.17;
      m.position.set(c.x + Math.cos(c.yaw) * lat, 0.025, c.z - Math.sin(c.yaw) * lat);
      m.rotation.y = c.yaw;
      m.visible = true;
      added++;
      this.trailPlacedCount++;
    }
    return added;
  }

  public getDiagnostics() {
    return {
      displacementCount: this.displacementCount,
      lastDisplacedId: this.lastDisplacedId,
      trailPlacedCount: this.trailPlacedCount,
      displacedStates: Object.fromEntries([...this.displacedProps.entries()].map(([k, v]) => [k, v.shifted])),
      phantomDoorAngles: Object.fromEntries([...this.phantomDoors.entries()].map(([k, v]) => [k, Math.round(v.angle * 100) / 100])),
    };
  }

  public dispose(): void {
    for (const g of this.sharedGeos) g.dispose();
    for (const m of this.sharedMats) m.dispose();
    this.trailTex?.dispose();
    this.sharedGeos = [];
    this.sharedMats = [];
    this.trailTex = null;
  }
}
