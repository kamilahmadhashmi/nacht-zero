import type RAPIER_TYPES from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import type { AABB } from './types';

interface DynamicBodyEntry {
  body: RAPIER_TYPES.RigidBody;
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
}

/**
 * Real rigid-body physics engine powered by `@dimforge/rapier3d-compat` (WASM).
 * Initializes asynchronously so the game boots instantly and falls back gracefully
 * if WASM is blocked. Drives flying shattered barricade planks, tumbling gore gibs,
 * and physically bouncing frag grenades against actual bunker walls and crates.
 */
export class PhysicsWorld {
  private readonly scene: THREE.Scene;
  private rapier: typeof RAPIER_TYPES | null = null;
  private world: RAPIER_TYPES.World | null = null;
  private staticHandles: RAPIER_TYPES.RigidBody[] = [];
  private dynamicEntries: DynamicBodyEntry[] = [];
  private pendingColliders: AABB[] = [];
  private initStarted = false;

  private readonly plankGeo = new THREE.BoxGeometry(1.15, 0.14, 0.08);
  private readonly plankMat = new THREE.MeshStandardMaterial({ color: 0x6b4d32, roughness: 0.92, metalness: 0.04 });
  private readonly gibGeo = new THREE.DodecahedronGeometry(0.08, 0);
  private readonly gibMat = new THREE.MeshStandardMaterial({ color: 0x5c0a0d, roughness: 0.45, metalness: 0.08 });
  private readonly boneMat = new THREE.MeshStandardMaterial({ color: 0xd9cbb8, roughness: 0.65, metalness: 0.04 });

  constructor(scene: THREE.Scene) {
    this.scene = scene;
  }

  public get ready(): boolean {
    return this.world !== null && this.rapier !== null;
  }

  public async init(): Promise<void> {
    if (this.initStarted) return;
    this.initStarted = true;
    try {
      const mod = await import('@dimforge/rapier3d-compat');
      const RAPIER = mod.default ?? mod;
      await RAPIER.init();
      this.rapier = RAPIER;
      this.world = new RAPIER.World({ x: 0, y: -18.5, z: 0 });

      // Ground plane at y = 0
      const ground = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
      this.world.createCollider(RAPIER.ColliderDesc.cuboid(60, 0.25, 60).setTranslation(0, -0.25, 0), ground);

      if (this.pendingColliders.length > 0) {
        this.rebuildStaticColliders(this.pendingColliders);
      }
    } catch (err) {
      console.warn('[PhysicsWorld] Rapier init failed, using kinematic fallback:', err);
    }
  }

  public rebuildStaticColliders(boxes: AABB[]): void {
    this.pendingColliders = boxes;
    if (!this.world || !this.rapier) return;

    for (const h of this.staticHandles) {
      this.world.removeRigidBody(h);
    }
    this.staticHandles = [];

    for (const b of boxes) {
      const hx = Math.max(0.05, (b.maxX - b.minX) * 0.5);
      const hy = Math.max(0.05, (b.maxY - b.minY) * 0.5);
      const hz = Math.max(0.05, (b.maxZ - b.minZ) * 0.5);
      const cx = (b.minX + b.maxX) * 0.5;
      const cy = (b.minY + b.maxY) * 0.5;
      const cz = (b.minZ + b.maxZ) * 0.5;
      const rb = this.world.createRigidBody(this.rapier.RigidBodyDesc.fixed().setTranslation(cx, cy, cz));
      this.world.createCollider(this.rapier.ColliderDesc.cuboid(hx, hy, hz).setRestitution(0.32).setFriction(0.65), rb);
      this.staticHandles.push(rb);
    }
  }

  /**
   * Spawns a physical tumbling wooden barricade plank that blasts inward and
   * bounces off walls and floor when a zombie rips a board off a window.
   */
  public spawnFlyingPlank(pos: THREE.Vector3, dirX: number, dirZ: number): void {
    if (!this.world || !this.rapier) return;
    if (this.dynamicEntries.length > 36) this.evictOldest();

    const mesh = new THREE.Mesh(this.plankGeo, this.plankMat);
    mesh.position.copy(pos);
    mesh.castShadow = false;
    this.scene.add(mesh);

    const body = this.world.createRigidBody(
      this.rapier.RigidBodyDesc.dynamic()
        .setTranslation(pos.x, pos.y, pos.z)
        .setLinvel(dirX * (2.6 + Math.random() * 2.2) + (Math.random() - 0.5) * 1.4, 2.2 + Math.random() * 1.8, dirZ * (2.6 + Math.random() * 2.2) + (Math.random() - 0.5) * 1.4)
        .setAngvel({ x: (Math.random() - 0.5) * 12, y: (Math.random() - 0.5) * 12, z: (Math.random() - 0.5) * 12 })
        .setLinearDamping(0.45)
        .setAngularDamping(0.35)
    );
    this.world.createCollider(
      this.rapier.ColliderDesc.cuboid(0.55, 0.07, 0.04).setRestitution(0.28).setFriction(0.72),
      body
    );
    this.dynamicEntries.push({ body, mesh, life: 5.5, maxLife: 5.5 });
  }

  /**
   * Spawns physical tumbling bone/viscera gore chunks driven by Rapier gravity & wall bounces.
   */
  public spawnGoreChunks(pos: THREE.Vector3, count: number, impulseDir?: THREE.Vector3): void {
    if (!this.world || !this.rapier) return;
    const n = Math.min(count, 8);
    for (let i = 0; i < n; i++) {
      if (this.dynamicEntries.length > 38) this.evictOldest();
      const isBone = i % 3 === 0;
      const mesh = new THREE.Mesh(this.gibGeo, isBone ? this.boneMat : this.gibMat);
      const s = isBone ? 0.65 + Math.random() * 0.45 : 0.8 + Math.random() * 0.6;
      mesh.scale.set(s, s * 0.85, s * 1.2);
      mesh.position.copy(pos);
      this.scene.add(mesh);

      const bx = impulseDir ? impulseDir.x * 3.8 : 0;
      const bz = impulseDir ? impulseDir.z * 3.8 : 0;
      const body = this.world.createRigidBody(
        this.rapier.RigidBodyDesc.dynamic()
          .setTranslation(pos.x + (Math.random() - 0.5) * 0.25, pos.y + Math.random() * 0.2, pos.z + (Math.random() - 0.5) * 0.25)
          .setLinvel(bx + (Math.random() - 0.5) * 4.5, 2.2 + Math.random() * 3.4, bz + (Math.random() - 0.5) * 4.5)
          .setAngvel({ x: (Math.random() - 0.5) * 18, y: (Math.random() - 0.5) * 18, z: (Math.random() - 0.5) * 18 })
          .setLinearDamping(0.35)
      );
      this.world.createCollider(
        this.rapier.ColliderDesc.ball(0.08 * s).setRestitution(0.35).setFriction(0.6),
        body
      );
      this.dynamicEntries.push({ body, mesh, life: 4.5 + Math.random() * 1.5, maxLife: 6.0 });
    }
  }

  public createGrenadeBody(pos: THREE.Vector3, vx: number, vy: number, vz: number): RAPIER_TYPES.RigidBody | null {
    if (!this.world || !this.rapier) return null;
    const body = this.world.createRigidBody(
      this.rapier.RigidBodyDesc.dynamic()
        .setTranslation(pos.x, pos.y, pos.z)
        .setLinvel(vx, vy, vz)
        .setAngvel({ x: 6, y: 2, z: -5 })
        .setLinearDamping(0.22)
        .setAngularDamping(0.25)
        .setCcdEnabled(true)
    );
    this.world.createCollider(
      this.rapier.ColliderDesc.ball(0.11).setRestitution(0.48).setFriction(0.55).setDensity(2.2),
      body
    );
    return body;
  }

  public removeBody(body: RAPIER_TYPES.RigidBody | null | undefined): void {
    if (!body || !this.world) return;
    try {
      this.world.removeRigidBody(body);
    } catch {
      // Already removed during reset
    }
  }

  private evictOldest(): void {
    const old = this.dynamicEntries.shift();
    if (!old) return;
    this.scene.remove(old.mesh);
    this.removeBody(old.body);
  }

  public clearDynamic(): void {
    while (this.dynamicEntries.length > 0) this.evictOldest();
  }

  public step(dt: number): void {
    if (!this.world) return;
    this.world.timestep = Math.min(0.05, Math.max(0.008, dt));
    this.world.step();

    for (let i = this.dynamicEntries.length - 1; i >= 0; i--) {
      const e = this.dynamicEntries[i];
      e.life -= dt;
      if (e.life <= 0) {
        this.scene.remove(e.mesh);
        this.removeBody(e.body);
        this.dynamicEntries.splice(i, 1);
        continue;
      }
      const t = e.body.translation();
      const r = e.body.rotation();
      e.mesh.position.set(t.x, t.y, t.z);
      e.mesh.quaternion.set(r.x, r.y, r.z, r.w);
    }
  }

  public dispose(): void {
    this.clearDynamic();
    for (const h of this.staticHandles) this.removeBody(h);
    this.staticHandles = [];
    this.plankGeo.dispose();
    this.plankMat.dispose();
    this.gibGeo.dispose();
    this.gibMat.dispose();
    this.boneMat.dispose();
    this.world?.free();
    this.world = null;
  }
}
