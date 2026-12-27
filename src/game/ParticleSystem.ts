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
    this.quarks.burstBloodMist(pos, headshot);
    const count = headshot ? 24 : 11;
    for (let i = 0; i < count; i++) {
      const col = headshot && i % 3 === 0 ? 0xef4444 : i % 2 === 0 ? 0x8a1010 : 0x3f0808;
      this.spawn(
        pos,
        (Math.random() - 0.5) * (headshot ? 7.2 : 4.6),
        1.4 + Math.random() * (headshot ? 4.6 : 2.8),
        (Math.random() - 0.5) * (headshot ? 7.2 : 4.6),
        col,
        headshot ? 0.34 + Math.random() * 0.32 : 0.28 + Math.random() * 0.24,
        headshot ? 1.15 : 0.85,
        15
      );
    }
    // Thick volumetric arterial blood mist cloud
    for (let i = 0; i < (headshot ? 6 : 3); i++) {
      this.spawnPuff(
        pos,
        (Math.random() - 0.5) * (headshot ? 2.1 : 1.5),
        (Math.random() - 0.15) * (headshot ? 1.5 : 1.1),
        (Math.random() - 0.5) * (headshot ? 2.1 : 1.5),
        headshot ? 0xb91c1c : 0x6b1214,
        headshot ? 0.48 + Math.random() * 0.26 : 0.38 + Math.random() * 0.2,
        headshot ? 0.36 : 0.28,
        headshot ? 1.45 : 0.9,
        -0.35,
        false
      );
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

  public addBulletDecal(pos: THREE.Vector3, normal: THREE.Vector3): void {
    const d = this.decals[this.decalCursor];
    this.decalCursor = (this.decalCursor + 1) % this.decals.length;
    d.position.copy(pos).addScaledVector(normal, 0.016);
    d.lookAt(pos.x + normal.x, pos.y + normal.y, pos.z + normal.z);
    d.rotation.z = Math.random() * Math.PI * 2;
    d.visible = true;
    void this.tmpUp;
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
      this.tmpDummy.position.copy(pos);
      this.tmpDummy.lookAt(pos.x + normal.x, pos.y + normal.y, pos.z + normal.z);
      this.tmpDummy.rotateZ(Math.random() * Math.PI * 2);
      this.tmpScale.set(size, size, 0.35);
      const geo = new DecalGeometry(target, pos, this.tmpDummy.rotation, this.tmpScale);
      const mesh = new THREE.Mesh(geo, kind === 'blood' ? this.bloodDecalMat : this.scorchDecalMat);
      this.scene.add(mesh);
      this.projectedDecals.push(mesh);
      if (this.projectedDecals.length > 48) {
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
