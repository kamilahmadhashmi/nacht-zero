import * as THREE from 'three';
import { DecalGeometry } from 'three/examples/jsm/geometries/DecalGeometry.js';
import { QuarksVfx } from './QuarksVfx';

interface Particle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  gravity: number;
  shrink: boolean;
  rotSpeed: number;
}

interface PuffSprite {
  sprite: THREE.Sprite;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  startScale: number;
  endScale: number;
  rise: number;
}

interface BeamFx {
  obj: THREE.Object3D;
  mat: THREE.Material;
  life: number;
  maxLife: number;
}

interface RingFx {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  maxScale: number;
}

/**
 * High-performance pooled VFX engine:
 * - Soft additive billboard puffs for gunsmoke, blood mist, fireballs & toxic gas
 * - 3D glowing bolt tracer meshes (visible at any width on Windows WebGL2/ANGLE!)
 * - Jagged chain-lightning arcs for Tesla-9 / Electric Trap
 * - Pooled brass casings, wood splinters, bullet hole decals & zombie blood pools
 */
export class ParticleSystem {
  private readonly scene: THREE.Scene;
  private readonly particles: Particle[] = [];
  private readonly puffs: PuffSprite[] = [];
  private readonly beams: BeamFx[] = [];
  private readonly rings: RingFx[] = [];
  private readonly decals: THREE.Mesh[] = [];
  private readonly projectedDecals: THREE.Mesh[] = [];
  private readonly bloodPools: THREE.Mesh[] = [];
  private readonly tracerPool: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; life: number; maxLife: number }[] = [];
  private readonly ringPool: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; life: number; maxLife: number; maxScale: number }[] = [];
  private particleCursor = 0;
  private puffCursor = 0;
  private tracerCursor = 0;
  private ringCursor = 0;
  private decalCursor = 0;
  private bloodPoolCursor = 0;
  private readonly quarks: QuarksVfx;
  private readonly bloodDecalMat: THREE.MeshBasicMaterial;
  private readonly scorchDecalMat: THREE.MeshBasicMaterial;

  private readonly boxGeo = new THREE.BoxGeometry(0.06, 0.06, 0.06);
  private readonly splinterGeo = new THREE.BoxGeometry(0.24, 0.05, 0.03);
  private readonly casingGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.048, 5);
  private readonly tracerGeo = new THREE.CylinderGeometry(0.018, 0.018, 1.0, 5);
  private readonly ringGeo = new THREE.RingGeometry(0.3, 0.48, 28);
  private readonly decalGeo = new THREE.PlaneGeometry(0.11, 0.11);
  private readonly poolGeo = new THREE.CircleGeometry(0.65, 16);

  private readonly matCache = new Map<number, THREE.MeshBasicMaterial>();
  private readonly glowTex: THREE.Texture | null;
  private readonly smokeTex: THREE.Texture | null;

  private readonly decalMat = new THREE.MeshBasicMaterial({
    color: 0x090a0c,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

  private readonly metalDecalMat = new THREE.MeshBasicMaterial({
    color: 0x1b2028,
    transparent: true,
    opacity: 0.84,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

  private readonly woodDecalMat = new THREE.MeshBasicMaterial({
    color: 0x26170d,
    transparent: true,
    opacity: 0.8,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

  private readonly bloodPoolMat = new THREE.MeshBasicMaterial({
    color: 0x3b0709,
    transparent: true,
    opacity: 0.62,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });

  private readonly tmpUp = new THREE.Vector3(0, 1, 0);
  private readonly tmpDir = new THREE.Vector3();
  private readonly tmpDummy = new THREE.Object3D();
  private readonly tmpScale = new THREE.Vector3();
  private readonly tmpArcPts: THREE.Vector3[] = Array.from({ length: 7 }, () => new THREE.Vector3());

  constructor(
    scene: THREE.Scene,
    maxParticles = 220,
    glowTex: THREE.Texture | null = null,
    smokeTex: THREE.Texture | null = null
  ) {
    this.scene = scene;
    this.glowTex = glowTex;
    this.smokeTex = smokeTex;
    this.quarks = new QuarksVfx(scene);
    this.bloodDecalMat = new THREE.MeshBasicMaterial({
      color: 0x4c090b,
      map: smokeTex ?? undefined,
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
    });
    this.scorchDecalMat = new THREE.MeshBasicMaterial({
      color: 0x0a0908,
      map: smokeTex ?? undefined,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
    });
    this.tracerGeo.rotateX(Math.PI / 2);

    for (let i = 0; i < maxParticles; i++) {
      const m = new THREE.Mesh(this.boxGeo, this.getBasicMat(0xffffff));
      m.visible = false;
      m.frustumCulled = false;
      scene.add(m);
      this.particles.push({
        mesh: m,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
        gravity: 9.8,
        shrink: true,
        rotSpeed: 0,
      });
    }

    const puffCount = Math.min(90, Math.floor(maxParticles * 0.42));
    for (let i = 0; i < puffCount; i++) {
      const sm = new THREE.SpriteMaterial({
        map: smokeTex ?? undefined,
        color: 0xffffff,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const sp = new THREE.Sprite(sm);
      sp.visible = false;
      sp.frustumCulled = false;
      scene.add(sp);
      this.puffs.push({
        sprite: sp,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
        startScale: 0.3,
        endScale: 1.0,
        rise: 0.5,
      });
    }

    for (let i = 0; i < 48; i++) {
      const d = new THREE.Mesh(this.decalGeo, this.decalMat);
      d.visible = false;
      scene.add(d);
      this.decals.push(d);
    }

    for (let i = 0; i < 24; i++) {
      const b = new THREE.Mesh(this.poolGeo, this.bloodPoolMat);
      b.rotation.x = -Math.PI / 2;
      b.visible = false;
      scene.add(b);
      this.bloodPools.push(b);
    }

    for (let i = 0; i < 28; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const mesh = new THREE.Mesh(this.tracerGeo, mat);
      mesh.visible = false;
      mesh.frustumCulled = false;
      scene.add(mesh);
      this.tracerPool.push({ mesh, mat, life: 0, maxLife: 0.08 });
    }

    for (let i = 0; i < 8; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xff7b29,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const mesh = new THREE.Mesh(this.ringGeo, mat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.visible = false;
      scene.add(mesh);
      this.ringPool.push({ mesh, mat, life: 0, maxLife: 0.42, maxScale: 1 });
    }
  }

  private getBasicMat(color: number): THREE.MeshBasicMaterial {
    let m = this.matCache.get(color);
    if (!m) {
      m = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 1 });
      this.matCache.set(color, m);
    }
    return m;
  }

  private spawn(
    pos: THREE.Vector3,
    vx: number,
    vy: number,
    vz: number,
    color: number,
    life: number,
    scale: number,
    gravity = 11,
    geo: THREE.BufferGeometry = this.boxGeo,
    rotSpeed = 6
  ): void {
    let slot: Particle | undefined;
    for (let i = 0; i < this.particles.length; i++) {
      const idx = (this.particleCursor + i) % this.particles.length;
      if (this.particles[idx].life <= 0) {
        slot = this.particles[idx];
        this.particleCursor = (idx + 1) % this.particles.length;
        break;
      }
    }
    if (!slot) return;
    slot.mesh.geometry = geo;
    slot.mesh.material = this.getBasicMat(color);
    slot.mesh.position.copy(pos);
    slot.mesh.scale.setScalar(scale);
    slot.mesh.visible = true;
    slot.vx = vx;
    slot.vy = vy;
    slot.vz = vz;
    slot.life = life;
    slot.maxLife = life;
    slot.gravity = gravity;
    slot.shrink = true;
    slot.rotSpeed = rotSpeed;
  }

  private spawnPuff(
    pos: THREE.Vector3,
    vx: number,
    vy: number,
    vz: number,
    color: number,
    life: number,
    startScale: number,
    endScale: number,
    rise = 0.6,
    additive = false
  ): void {
    let slot: PuffSprite | undefined;
    for (let i = 0; i < this.puffs.length; i++) {
      const idx = (this.puffCursor + i) % this.puffs.length;
      if (this.puffs[idx].life <= 0) {
        slot = this.puffs[idx];
        this.puffCursor = (idx + 1) % this.puffs.length;
        break;
      }
    }
    if (!slot) return;
    const mat = slot.sprite.material as THREE.SpriteMaterial;
    mat.map = additive ? (this.glowTex ?? this.smokeTex) : (this.smokeTex ?? this.glowTex);
    mat.color.setHex(color);
    mat.blending = additive ? THREE.AdditiveBlending : THREE.NormalBlending;
    mat.opacity = 0.72;
    slot.sprite.position.copy(pos);
    slot.sprite.scale.setScalar(startScale);
    slot.sprite.visible = true;
    slot.vx = vx;
    slot.vy = vy;
    slot.vz = vz;
    slot.life = life;
    slot.maxLife = life;
    slot.startScale = startScale;
    slot.endScale = endScale;
    slot.rise = rise;
  }

  public burstMuzzleSmoke(pos: THREE.Vector3): void {
    this.quarks.burstMuzzleSparks(pos, 0xffd180);
    this.spawnPuff(
      pos,
      (Math.random() - 0.5) * 0.45,
      0.3 + Math.random() * 0.4,
      (Math.random() - 0.5) * 0.45,
      0x9ca3af,
      0.42,
      0.16,
      0.65,
      0.55,
      false
    );
  }

  public burstBlood(pos: THREE.Vector3, headshot: boolean): void {
    this.burstBloodDirectional(pos, null, headshot, false, false);
  }

  /**
   * Restrained, direction-dependent fictional blood impact burst along the projectile trajectory.
   * Respects `reducedEffects` accessibility by stripping mist/aerosol and capping droplet count.
   */
  public burstBloodDirectional(
    pos: THREE.Vector3,
    shotDir: THREE.Vector3 | null,
    headshot: boolean,
    heavy: boolean,
    reducedEffects = false
  ): void {
    if (!reducedEffects) this.quarks.burstBloodMist(pos, headshot);
    const dx = shotDir ? shotDir.x : 0;
    const dy = shotDir ? shotDir.y : 0;
    const dz = shotDir ? shotDir.z : 0;
    const hasDir = shotDir !== null && dx * dx + dy * dy + dz * dz > 0.01;
    const baseCount = headshot ? (heavy ? 12 : 9) : heavy ? 8 : 5;
    const count = reducedEffects ? Math.max(2, Math.ceil(baseCount * 0.45)) : baseCount;
    for (let i = 0; i < count; i++) {
      const col = i % 3 === 0 ? 0x5c0c0e : i % 2 === 0 ? 0x3f0809 : 0x260506;
      const spd = (headshot ? 3.2 : 2.1) + Math.random() * (heavy ? 2.4 : 1.6);
      const vx = (hasDir ? dx * spd * 0.78 : 0) + (Math.random() - 0.5) * (headshot ? 2.4 : 1.8);
      const vy = (hasDir ? dy * spd * 0.55 : 0.7) + 0.5 + Math.random() * (headshot ? 1.8 : 1.2);
      const vz = (hasDir ? dz * spd * 0.78 : 0) + (Math.random() - 0.5) * (headshot ? 2.4 : 1.8);
      this.spawn(
        pos,
        vx,
        vy,
        vz,
        col,
        headshot ? 0.24 + Math.random() * 0.2 : 0.2 + Math.random() * 0.16,
        headshot ? 0.72 : 0.55,
        15
      );
    }
    if (reducedEffects) return;
    const mistCount = headshot ? 3 : 2;
    for (let i = 0; i < mistCount; i++) {
      this.spawnPuff(
        pos,
        (hasDir ? dx * 1.15 : 0) + (Math.random() - 0.5) * 0.9,
        (hasDir ? dy * 0.75 : 0.15) + (Math.random() - 0.2) * 0.7,
        (hasDir ? dz * 1.15 : 0) + (Math.random() - 0.5) * 0.9,
        headshot ? 0x6f1315 : 0x4b0d0f,
        headshot ? 0.34 + Math.random() * 0.16 : 0.26 + Math.random() * 0.14,
        headshot ? 0.24 : 0.18,
        headshot ? 0.85 : 0.62,
        -0.32,
        false
      );
    }
  }

  /**
   * Surface-dependent ballistic impact VFX: concrete dust/chips, metal sparks, wood fragments, or damp trench soil.
   */
  public burstSurfaceImpact(
    pos: THREE.Vector3,
    normal: THREE.Vector3,
    surface: 'concrete' | 'metal' | 'wood' | 'dirt',
    reducedEffects = false
  ): void {
    const scale = reducedEffects ? 0.55 : 1.0;
    if (surface === 'metal') {
      const n = Math.max(2, Math.round(6 * scale));
      this.burstSparks(pos, normal, 0xffd27d, n);
      if (!reducedEffects) {
        this.spawnPuff(pos, normal.x * 0.35, normal.y * 0.35, normal.z * 0.35, 0x9ca3af, 0.22, 0.08, 0.34, 0.3, false);
      }
    } else if (surface === 'wood') {
      const n = Math.max(2, Math.round(5 * scale));
      for (let i = 0; i < n; i++) {
        this.spawn(
          pos,
          normal.x * (1.8 + Math.random() * 2.1) + (Math.random() - 0.5) * 2.2,
          normal.y * (1.2 + Math.random() * 1.6) + Math.random() * 1.4,
          normal.z * (1.8 + Math.random() * 2.1) + (Math.random() - 0.5) * 2.2,
          i % 2 === 0 ? 0x7c5333 : 0x4b2f1c,
          0.32 + Math.random() * 0.22,
          0.78,
          14,
          this.splinterGeo,
          12
        );
      }
      this.spawnPuff(pos, normal.x * 0.45, normal.y * 0.45 + 0.15, normal.z * 0.45, 0xa89275, 0.38, 0.14, 0.55, 0.25, false);
    } else if (surface === 'dirt') {
      const n = Math.max(2, Math.round(4 * scale));
      for (let i = 0; i < n; i++) {
        this.spawn(
          pos,
          normal.x * (1.4 + Math.random() * 1.8) + (Math.random() - 0.5) * 1.8,
          normal.y * (1.4 + Math.random() * 1.8) + 0.8 + Math.random() * 1.2,
          normal.z * (1.4 + Math.random() * 1.8) + (Math.random() - 0.5) * 1.8,
          i % 2 === 0 ? 0x3b3127 : 0x241d16,
          0.35 + Math.random() * 0.2,
          0.65,
          15
        );
      }
      this.spawnPuff(pos, normal.x * 0.3, normal.y * 0.35 + 0.12, normal.z * 0.3, 0x574c41, 0.42, 0.16, 0.62, 0.15, false);
    } else {
      // Concrete dust plume + dark angular aggregate chips (no bright arcade sparks on stone!)
      const n = Math.max(2, Math.round(5 * scale));
      for (let i = 0; i < n; i++) {
        this.spawn(
          pos,
          normal.x * (1.6 + Math.random() * 2.2) + (Math.random() - 0.5) * 2.1,
          normal.y * (1.0 + Math.random() * 1.5) + Math.random() * 1.2,
          normal.z * (1.6 + Math.random() * 2.2) + (Math.random() - 0.5) * 2.1,
          i % 2 === 0 ? 0x73706a : 0x45433f,
          0.26 + Math.random() * 0.18,
          0.52,
          15
        );
      }
      this.spawnPuff(pos, normal.x * 0.5, normal.y * 0.5 + 0.12, normal.z * 0.5, 0xb8b2a6, 0.48, 0.14, 0.68, 0.22, false);
    }
  }

  public burstGoreGibs(pos: THREE.Vector3, heavy: boolean): void {
    const count = heavy ? 14 : 6;
    for (let i = 0; i < count; i++) {
      const col = i % 4 === 0 ? 0xe5d8c8 : i % 2 === 0 ? 0x5c0b0b : 0x991b1b; // bone shards + dark viscera!
      this.spawn(
        pos,
        (Math.random() - 0.5) * (heavy ? 6.8 : 4.2),
        2.0 + Math.random() * (heavy ? 4.4 : 2.6),
        (Math.random() - 0.5) * (heavy ? 6.8 : 4.2),
        col,
        heavy ? 0.58 + Math.random() * 0.42 : 0.44 + Math.random() * 0.28,
        heavy ? 1.45 : 1.05,
        17
      );
    }
    this.burstBlood(pos, heavy);
  }

  public addBloodPool(x: number, z: number): void {
    const b = this.bloodPools[this.bloodPoolCursor];
    this.bloodPoolCursor = (this.bloodPoolCursor + 1) % this.bloodPools.length;
    b.position.set(x, 0.025, z);
    const s = 0.95 + Math.random() * 0.85;
    b.scale.set(s, s * (0.78 + Math.random() * 0.48), 1);
    b.rotation.z = Math.random() * Math.PI * 2;
    b.visible = true;
  }

  public burstSparks(pos: THREE.Vector3, normal: THREE.Vector3, color = 0xffc864, count = 6): void {
    for (let i = 0; i < count; i++) {
      this.spawn(
        pos,
        normal.x * (2 + Math.random() * 3.0) + (Math.random() - 0.5) * 3.0,
        normal.y * (1.8 + Math.random() * 2.5) + Math.random() * 2.2,
        normal.z * (2 + Math.random() * 3.0) + (Math.random() - 0.5) * 3.0,
        color,
        0.15 + Math.random() * 0.14,
        0.38,
        12
      );
    }
    this.spawnPuff(pos, normal.x * 0.4, normal.y * 0.4, normal.z * 0.4, 0xd1d5db, 0.34, 0.12, 0.45, 0.35, false);
  }

  public burstWoodSplinters(pos: THREE.Vector3, count = 8): void {
    for (let i = 0; i < count; i++) {
      this.spawn(
        pos,
        (Math.random() - 0.5) * 4.2,
        1.4 + Math.random() * 3.0,
        (Math.random() - 0.5) * 4.2,
        i % 2 === 0 ? 0x7c5333 : 0x4e321d,
        0.45 + Math.random() * 0.35,
        1.1,
        14,
        this.splinterGeo,
        11
      );
    }
    this.spawnPuff(pos, 0, 0.5, 0, 0xa89f91, 0.5, 0.35, 1.35, 0.4, false);
  }

  public burstExplosion(pos: THREE.Vector3, color = 0xff7b29, radius = 3.5): void {
    // Glowing fireball core + billowing dark smoke puffs (zero blocky cubes!)
    for (let i = 0; i < 6; i++) {
      this.spawnPuff(
        pos,
        (Math.random() - 0.5) * radius * 0.9,
        0.4 + Math.random() * 1.4,
        (Math.random() - 0.5) * radius * 0.9,
        i % 2 === 0 ? 0xfef08a : color,
        0.34 + Math.random() * 0.22,
        0.65,
        radius * 0.95,
        1.2,
        true
      );
    }
    for (let i = 0; i < 8; i++) {
      this.spawnPuff(
        pos,
        (Math.random() - 0.5) * radius * 1.1,
        0.5 + Math.random() * 1.8,
        (Math.random() - 0.5) * radius * 1.1,
        0x272421,
        0.85 + Math.random() * 0.5,
        0.55,
        radius * 1.25,
        1.6,
        false
      );
    }
    for (let i = 0; i < 12; i++) {
      this.spawn(
        pos,
        (Math.random() - 0.5) * radius * 3.5,
        1.8 + Math.random() * radius * 2.0,
        (Math.random() - 0.5) * radius * 3.5,
        i % 2 === 0 ? color : 0xfde047,
        0.32 + Math.random() * 0.28,
        0.75,
        13
      );
    }
    const rSlot = this.ringPool[this.ringCursor];
    this.ringCursor = (this.ringCursor + 1) % this.ringPool.length;
    rSlot.mat.color.setHex(color);
    rSlot.mat.opacity = 0.9;
    rSlot.mesh.position.set(pos.x, Math.max(0.18, pos.y), pos.z);
    rSlot.mesh.scale.setScalar(0.5);
    rSlot.mesh.visible = true;
    rSlot.life = 0.42;
    rSlot.maxLife = 0.42;
    rSlot.maxScale = radius * 2.4;
  }

  public ejectCasing(pos: THREE.Vector3, right: THREE.Vector3, up: THREE.Vector3): void {
    this.spawn(
      pos,
      right.x * (1.8 + Math.random() * 1.1) + up.x * 1.4,
      up.y * (1.6 + Math.random() * 0.9),
      right.z * (1.8 + Math.random() * 1.1) + up.z * 1.4,
      0xd4a44d,
      0.55,
      1.0,
      16,
      this.casingGeo,
      18
    );
  }

  /**
   * 3D glowing additive cylindrical bolt tracer — clearly visible on Windows WebGL2/ANGLE
   * (unlike WebGL LineBasicMaterial which caps linewidth at 1px).
   */
  public addTracer(start: THREE.Vector3, end: THREE.Vector3, color: number, duration = 0.08): void {
    this.tmpDir.subVectors(end, start);
    const dist = this.tmpDir.length();
    if (dist < 0.2) return;
    const slot = this.tracerPool[this.tracerCursor];
    this.tracerCursor = (this.tracerCursor + 1) % this.tracerPool.length;
    slot.mat.color.setHex(color);
    slot.mat.opacity = 0.9;
    slot.mesh.position.lerpVectors(start, end, 0.5);
    slot.mesh.lookAt(end);
    slot.mesh.scale.set(duration > 0.1 ? 1.85 : 0.95, duration > 0.1 ? 1.85 : 0.95, dist);
    slot.mesh.visible = true;
    slot.life = duration;
    slot.maxLife = duration;
  }

  public addLightningArc(start: THREE.Vector3, end: THREE.Vector3, color = 0x38bdf8): void {
    const segments = 6;
    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const p = this.tmpArcPts[i];
      p.lerpVectors(start, end, t);
      if (i > 0 && i < segments) {
        p.x += (Math.random() - 0.5) * 0.52;
        p.y += (Math.random() - 0.5) * 0.52;
        p.z += (Math.random() - 0.5) * 0.52;
      }
    }
    const geo = new THREE.BufferGeometry().setFromPoints(this.tmpArcPts);
    const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 1 });
    const line = new THREE.Line(geo, mat);
    this.scene.add(line);
    this.beams.push({ obj: line, mat, life: 0.24, maxLife: 0.24 });
    // Add bright additive glow core beam along lightning path
    this.addTracer(start, end, color, 0.18);
  }

  public addBulletDecal(
    pos: THREE.Vector3,
    normal: THREE.Vector3,
    surface: 'concrete' | 'metal' | 'wood' | 'dirt' = 'concrete'
  ): void {
    const nLen = normal.length();
    if (nLen < 0.5) return; // avoid degenerate / floating decals on grazing hits
    const d = this.decals[this.decalCursor];
    this.decalCursor = (this.decalCursor + 1) % this.decals.length;
    d.material = surface === 'metal' ? this.metalDecalMat : surface === 'wood' ? this.woodDecalMat : this.decalMat;
    // Tighter radii avoid corner overhang on narrow beams/doorframes
    d.scale.setScalar(surface === 'metal' ? 0.58 : surface === 'wood' ? 0.74 : 0.82);
    d.position.copy(pos).addScaledVector(normal, 0.012 / nLen);
    d.lookAt(pos.x + normal.x, pos.y + normal.y, pos.z + normal.z);
    d.rotation.z = Math.random() * Math.PI * 2;
    d.visible = true;
    void this.tmpUp;
  }

  public getPoolStats(): {
    activeParticles: number;
    maxParticles: number;
    activePuffs: number;
    maxPuffs: number;
    visibleDecals: number;
    maxDecals: number;
    projectedDecals: number;
    maxProjectedDecals: number;
    visibleBloodPools: number;
    maxBloodPools: number;
  } {
    let activeParticles = 0;
    for (let i = 0; i < this.particles.length; i++) if (this.particles[i].life > 0) activeParticles++;
    let activePuffs = 0;
    for (let i = 0; i < this.puffs.length; i++) if (this.puffs[i].life > 0) activePuffs++;
    let visibleDecals = 0;
    for (let i = 0; i < this.decals.length; i++) if (this.decals[i].visible) visibleDecals++;
    let visibleBloodPools = 0;
    for (let i = 0; i < this.bloodPools.length; i++) if (this.bloodPools[i].visible) visibleBloodPools++;
    return {
      activeParticles,
      maxParticles: this.particles.length,
      activePuffs,
      maxPuffs: this.puffs.length,
      visibleDecals,
      maxDecals: this.decals.length,
      projectedDecals: this.projectedDecals.length,
      maxProjectedDecals: 36,
      visibleBloodPools,
      maxBloodPools: this.bloodPools.length,
    };
  }

  public resetAftermath(): void {
    for (let i = 0; i < this.decals.length; i++) this.decals[i].visible = false;
    for (let i = 0; i < this.bloodPools.length; i++) this.bloodPools[i].visible = false;
    for (let i = 0; i < this.particles.length; i++) {
      this.particles[i].life = 0;
      this.particles[i].mesh.visible = false;
    }
    for (let i = 0; i < this.puffs.length; i++) {
      this.puffs[i].life = 0;
      this.puffs[i].sprite.visible = false;
    }
    while (this.projectedDecals.length > 0) {
      const old = this.projectedDecals.pop()!;
      this.scene.remove(old);
      old.geometry.dispose();
    }
    this.decalCursor = 0;
    this.bloodPoolCursor = 0;
  }

  /**
   * Projects a conformed `DecalGeometry` splatter or scorch mark onto an actual world mesh
   * so marks wrap cleanly around pillars, crates, walls, and floors without floating corners.
   */
  public addProjectedDecal(
    target: THREE.Mesh,
    pos: THREE.Vector3,
    normal: THREE.Vector3,
    kind: 'blood' | 'scorch',
    size = 0.9
  ): void {
    try {
      if (normal.lengthSq() < 0.25) return;
      this.tmpDummy.position.copy(pos);
      this.tmpDummy.lookAt(pos.x + normal.x, pos.y + normal.y, pos.z + normal.z);
      this.tmpDummy.rotateZ(Math.random() * Math.PI * 2);
      // Shallow 0.22m depth prevents decal bleed-through onto back sides of thin walls & partitions
      this.tmpScale.set(size, size, 0.22);
      const geo = new DecalGeometry(target, pos, this.tmpDummy.rotation, this.tmpScale);
      const mesh = new THREE.Mesh(geo, kind === 'blood' ? this.bloodDecalMat : this.scorchDecalMat);
      this.scene.add(mesh);
      this.projectedDecals.push(mesh);
      if (this.projectedDecals.length > 36) {
        const old = this.projectedDecals.shift()!;
        this.scene.remove(old);
        old.geometry.dispose();
      }
    } catch {
      // Non-indexed/incompatible geometry falls back gracefully without crashing
    }
  }

  public burstQuarksExplosion(pos: THREE.Vector3, scale = 1): void {
    this.quarks.burstExplosion(pos, scale);
  }

  public update(dt: number): void {
    this.quarks.update(dt);
    for (const p of this.particles) {
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.mesh.visible = false;
        continue;
      }
      p.vy -= p.gravity * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      if (p.mesh.position.y < 0.04) {
        p.mesh.position.y = 0.04;
        p.vy *= -0.35;
        p.vx *= 0.65;
        p.vz *= 0.65;
      }
      p.mesh.rotation.x += p.rotSpeed * dt;
      p.mesh.rotation.y += p.rotSpeed * 0.7 * dt;
      if (p.shrink) {
        const k = Math.max(0.05, p.life / p.maxLife);
        p.mesh.scale.multiplyScalar(0.96 + 0.04 * k);
      }
    }

    for (const pf of this.puffs) {
      if (pf.life <= 0) continue;
      pf.life -= dt;
      if (pf.life <= 0) {
        pf.sprite.visible = false;
        continue;
      }
      const t = 1 - pf.life / pf.maxLife;
      pf.vy += pf.rise * dt;
      pf.sprite.position.x += pf.vx * dt;
      pf.sprite.position.y += pf.vy * dt;
      pf.sprite.position.z += pf.vz * dt;
      pf.vx *= 0.96;
      pf.vz *= 0.96;
      const scale = THREE.MathUtils.lerp(pf.startScale, pf.endScale, t);
      pf.sprite.scale.setScalar(scale);
      (pf.sprite.material as THREE.SpriteMaterial).opacity = (1 - t) * 0.68;
    }

    for (const tr of this.tracerPool) {
      if (tr.life <= 0) continue;
      tr.life -= dt;
      if (tr.life <= 0) {
        tr.mesh.visible = false;
      } else {
        tr.mat.opacity = (tr.life / tr.maxLife) * 0.9;
      }
    }

    for (const rp of this.ringPool) {
      if (rp.life <= 0) continue;
      rp.life -= dt;
      if (rp.life <= 0) {
        rp.mesh.visible = false;
      } else {
        const t = 1 - rp.life / rp.maxLife;
        rp.mesh.scale.setScalar(0.5 + t * rp.maxScale);
        rp.mat.opacity = (1 - t) * 0.88;
      }
    }

    for (let i = this.beams.length - 1; i >= 0; i--) {
      const b = this.beams[i];
      b.life -= dt;
      if (b.life <= 0) {
        this.scene.remove(b.obj);
        if (b.obj instanceof THREE.Line) b.obj.geometry.dispose();
        b.mat.dispose();
        this.beams.splice(i, 1);
      } else {
        (b.mat as THREE.MeshBasicMaterial | THREE.LineBasicMaterial).opacity = b.life / b.maxLife;
      }
    }

    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life -= dt;
      if (r.life <= 0) {
        this.scene.remove(r.mesh);
        (r.mesh.material as THREE.Material).dispose();
        this.rings.splice(i, 1);
      } else {
        const t = 1 - r.life / r.maxLife;
        r.mesh.scale.setScalar(0.5 + t * r.maxScale);
        (r.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.88;
      }
    }
  }

  public dispose(): void {
    for (const p of this.particles) this.scene.remove(p.mesh);
    for (const pf of this.puffs) {
      this.scene.remove(pf.sprite);
      (pf.sprite.material as THREE.Material).dispose();
    }
    for (const d of this.decals) this.scene.remove(d);
    for (const pd of this.projectedDecals) {
      this.scene.remove(pd);
      pd.geometry.dispose();
    }
    this.projectedDecals.length = 0;
    this.quarks.dispose();
    this.bloodDecalMat.dispose();
    this.scorchDecalMat.dispose();
    for (const bp of this.bloodPools) this.scene.remove(bp);
    for (const tr of this.tracerPool) {
      this.scene.remove(tr.mesh);
      tr.mat.dispose();
    }
    for (const rp of this.ringPool) {
      this.scene.remove(rp.mesh);
      rp.mat.dispose();
    }
    for (const b of this.beams) {
      this.scene.remove(b.obj);
      if (b.obj instanceof THREE.Line) b.obj.geometry.dispose();
      b.mat.dispose();
    }
    for (const r of this.rings) {
      this.scene.remove(r.mesh);
      (r.mesh.material as THREE.Material).dispose();
    }
    this.boxGeo.dispose();
    this.splinterGeo.dispose();
    this.casingGeo.dispose();
    this.tracerGeo.dispose();
    this.ringGeo.dispose();
    this.decalGeo.dispose();
    this.poolGeo.dispose();
    this.decalMat.dispose();
    this.bloodPoolMat.dispose();
    this.matCache.forEach((m) => m.dispose());
  }
}
