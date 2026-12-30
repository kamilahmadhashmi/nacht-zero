import * as THREE from 'three';
import { MeshoptDecoder } from 'meshoptimizer';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { bindHeightFogToObject, copyHeightFogHooks } from '../render/HeightFogShader';
import { applyOrganicNightmareShader } from '../render/OrganicShader';
import type { MapId, WeaponId, ZombieArchetype } from './types';

export interface LoadedZombieAsset {
  scene: THREE.Object3D;
  clips: THREE.AnimationClip[];
  baseScale: number;
  minYOffset: number;
}

export interface LoadedWeaponAsset {
  scene: THREE.Object3D;
  length: number;
  muzzleZ: number;
  muzzleY: number;
}

export interface OperatorBones {
  spine02: THREE.Object3D | null;
  spine: THREE.Object3D | null;
  head: THREE.Object3D | null;
  rightArm: THREE.Object3D | null;
  rightForeArm: THREE.Object3D | null;
  rightHand: THREE.Object3D | null;
  leftArm: THREE.Object3D | null;
  leftForeArm: THREE.Object3D | null;
  leftHand: THREE.Object3D | null;
  leftUpLeg: THREE.Object3D | null;
  leftLeg: THREE.Object3D | null;
  rightUpLeg: THREE.Object3D | null;
  rightLeg: THREE.Object3D | null;
}

export interface LoadedOperatorAsset {
  root: THREE.Object3D;
  clips: THREE.AnimationClip[];
  rightHand: THREE.Object3D | null;
  bones: OperatorBones;
  height: number;
}

/**
 * Loads, caches, and auto-normalizes CC0 / CC-BY-4.0 3D `.glb` models:
 * - 13 gritty horror rigged & animated zombies from vinish.dev (CC BY 4.0)
 * - 1 realistic rigged male tactical operator from Grab3D (CC0 Public Domain)
 * - 7 sculpted Public Domain / CC-BY firearm models
 * Uses `SkeletonUtils.clone()` so every character owns an independent AnimationMixer.
 */
export class AssetLibrary {
  private readonly loader = new GLTFLoader();
  private readonly zombieAssets = new Map<string, LoadedZombieAsset>();
  private readonly zombieSharedMats = new Map<string, { base: THREE.MeshStandardMaterial; flash: THREE.MeshStandardMaterial }>();
  private readonly weaponAssets = new Map<string, THREE.Object3D>();
  private readonly graftAssets = new Map<string, THREE.Group>();
  public graftsEnabled = true;
  private graftMats: { flesh: THREE.MeshStandardMaterial; bone: THREE.MeshStandardMaterial; iron: THREE.MeshStandardMaterial } | null = null;
  private readonly graftTmpScale = new THREE.Vector3();
  private operatorAsset: LoadedZombieAsset | null = null;
  private readonly papMatCache = new Map<number, THREE.MeshStandardMaterial>();
  private readonly warmQueue: THREE.Object3D[] = [];
  private readonly failedUrls: string[] = [];
  private readonly inflight = new Map<string, Promise<void>>();
  private loadPromise: Promise<void> | null = null;
  private p0Done = false;
  private p1Done = false;
  private p2Done = false;
  private p0Resolvers: (() => void)[] = [];
  public ready = false;

  public getDiagnostics() {
    const zombies: Record<string, string[]> = {};
    for (const [k, v] of this.zombieAssets) {
      zombies[k] = v.clips.map((c) => c.name);
    }
    return {
      ready: this.ready,
      operatorLoaded: this.operatorAsset !== null,
      weaponKeys: Array.from(this.weaponAssets.keys()),
      zombieClips: zombies,
      failedUrls: [...this.failedUrls],
      pendingWarm: this.warmQueue.length,
      loadingStages: {
        p0Done: this.p0Done,
        p1Done: this.p1Done,
        p2Done: this.p2Done,
        inFlight: this.inflight.size,
      },
    };
  }

  /** Resolves once P0 critical spawn assets finish loading (safe gate for lazy map props/expansion). */
  public waitForP0(): Promise<void> {
    if (this.p0Done) return Promise.resolve();
    return new Promise((resolve) => this.p0Resolvers.push(resolve));
  }

  public hasPendingWarm(): boolean {
    return this.warmQueue.length > 0;
  }

  /**
   * Staggered non-blocking GPU pre-warm (1 template GLB per frame after preload).
   * Uploads PBR textures to VRAM and compiles skinned/height-fog GLSL programs
   * ahead of time so Rounds 1–5 never hitch on a new zombie archetype's first spawn!
   */
  public prewarmStep(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera): void {
    const template = this.warmQueue.shift();
    if (!template) return;

    template.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          const std = m as THREE.MeshStandardMaterial;
          if (std.map) renderer.initTexture(std.map);
          if (std.normalMap) renderer.initTexture(std.normalMap);
          if (std.roughnessMap) renderer.initTexture(std.roughnessMap);
          if (std.metalnessMap) renderer.initTexture(std.metalnessMap);
          if (std.emissiveMap) renderer.initTexture(std.emissiveMap);
        }
      }
    });

    const prevParent = template.parent;
    const prevPos = template.position.clone();
    const prevScale = template.scale.clone();
    try {
      template.position.set(0, -100, 0);
      template.scale.setScalar(0.0001);
      scene.add(template);
      renderer.compile(template, camera, scene);
    } finally {
      scene.remove(template);
      template.position.copy(prevPos);
      template.scale.copy(prevScale);
      if (prevParent) prevParent.add(template);
    }
  }

  private static readonly ASSET_ENTRIES: {
    key: string;
    url: string;
    kind: 'zombie' | 'weapon' | 'operator' | 'graft';
    targetSize: number;
    priority: 0 | 1 | 2;
  }[] = [
    // P0: Menu, spawn operator, starting weapon & core Round-1 enemies (fast playable frame!)
    { key: 'operator', url: './models/player_operator.glb', kind: 'operator', targetSize: 1.86, priority: 0 },
    { key: 'pistol', url: './models/pistol_2.glb', kind: 'weapon', targetSize: 0.28, priority: 0 },
    { key: 'walker', url: './models/zombie_walker.glb', kind: 'zombie', targetSize: 1.85, priority: 0 },
    { key: 'runner', url: './models/zombie_runner.glb', kind: 'zombie', targetSize: 1.8, priority: 0 },
    { key: 'soldier', url: './models/zombie_soldier.glb', kind: 'zombie', targetSize: 1.88, priority: 0 },
    // P1: Nearby rooms, early wallbuys, Extinction creature & common variants
    { key: 'antler_wraith', url: './models/monster_antler_wraith.glb', kind: 'zombie', targetSize: 2.55, priority: 1 },
    { key: 'shotgun_a', url: './models/shotgun_1.glb', kind: 'weapon', targetSize: 0.84, priority: 1 },
    { key: 'smg', url: './models/smg_1.glb', kind: 'weapon', targetSize: 0.62, priority: 1 },
    { key: 'rifle_a', url: './models/rifle_1.glb', kind: 'weapon', targetSize: 0.84, priority: 1 },
    { key: 'brute', url: './models/zombie_brute.glb', kind: 'zombie', targetSize: 2.24, priority: 1 },
    { key: 'rotten', url: './models/zombie_rotten.glb', kind: 'zombie', targetSize: 1.84, priority: 1 },
    { key: 'worker', url: './models/zombie_worker.glb', kind: 'zombie', targetSize: 1.88, priority: 1 },
    { key: 'prisoner', url: './models/zombie_prisoner.glb', kind: 'zombie', targetSize: 1.86, priority: 1 },
    { key: 'nurse', url: './models/zombie_nurse.glb', kind: 'zombie', targetSize: 1.76, priority: 1 },
    { key: 'woman', url: './models/zombie_woman.glb', kind: 'zombie', targetSize: 1.74, priority: 1 },
    { key: 'office', url: './models/zombie_office.glb', kind: 'zombie', targetSize: 1.85, priority: 1 },
    // P2: Later-round special creatures & heavy/box weapons
    { key: 'hound', url: './models/zombie_hound.glb', kind: 'zombie', targetSize: 1.56, priority: 2 },
    { key: 'crawler', url: './models/zombie_crawler.glb', kind: 'zombie', targetSize: 0.96, priority: 2 },
    { key: 'bloated', url: './models/zombie_bloated.glb', kind: 'zombie', targetSize: 1.96, priority: 2 },
    { key: 'shotgun_b', url: './models/shotgun_2.glb', kind: 'weapon', targetSize: 0.94, priority: 2 },
    { key: 'smg_buzzsaw', url: './models/smg_buzzsaw.glb', kind: 'weapon', targetSize: 0.74, priority: 2 },
    { key: 'rifle_b', url: './models/rifle_2.glb', kind: 'weapon', targetSize: 0.96, priority: 2 },
    // NZ-005 / NZ-005B: Shared bespoke Blender 4.2.9 LTS anatomical horror reconstructions
    { key: 'var_walker_splitjaw', url: './models/infected/var_walker_splitjaw.glb', kind: 'graft', targetSize: 1.0, priority: 0 },
    { key: 'var_runner_tendon', url: './models/infected/var_runner_tendon.glb', kind: 'graft', targetSize: 1.0, priority: 0 },
    { key: 'var_brute_juggernaut', url: './models/infected/var_brute_juggernaut.glb', kind: 'graft', targetSize: 1.0, priority: 1 },
    { key: 'var_nurse_restraint', url: './models/infected/var_nurse_restraint.glb', kind: 'graft', targetSize: 1.0, priority: 1 },
    { key: 'var_crawler_parasite', url: './models/infected/var_crawler_parasite.glb', kind: 'graft', targetSize: 1.0, priority: 1 },
    { key: 'var_stalker_apex', url: './models/infected/var_stalker_apex.glb', kind: 'graft', targetSize: 1.0, priority: 2 },
    { key: 'mut_stalker_head', url: './models/infected/mut_stalker_head.glb', kind: 'graft', targetSize: 1.0, priority: 2 },
    { key: 'mut_stalker_spine', url: './models/infected/mut_stalker_spine.glb', kind: 'graft', targetSize: 1.0, priority: 2 },
    { key: 'mut_cranial_growth', url: './models/infected/mut_cranial_growth.glb', kind: 'graft', targetSize: 1.0, priority: 1 },
  ];

  private loadEntry(e: (typeof AssetLibrary.ASSET_ENTRIES)[number]): Promise<void> {
    if (e.kind === 'operator' && this.operatorAsset) return Promise.resolve();
    if (e.kind === 'zombie' && this.zombieAssets.has(e.key)) return Promise.resolve();
    if (e.kind === 'weapon' && this.weaponAssets.has(e.key)) return Promise.resolve();
    if (e.kind === 'graft' && this.graftAssets.has(e.key)) return Promise.resolve();
    const existing = this.inflight.get(e.key);
    if (existing) return existing;

    const p = (async () => {
      try {
        const gltf = await this.loadGlb(e.url);
        if (e.kind === 'zombie') this.prepareZombie(e.key, gltf, e.targetSize);
        else if (e.kind === 'operator') this.prepareOperator(gltf, e.targetSize);
        else if (e.kind === 'graft') this.prepareGraft(e.key, gltf);
        else this.prepareWeapon(e.key, gltf, e.targetSize);
      } catch (err) {
        if (!this.failedUrls.includes(e.url)) this.failedUrls.push(e.url);
        console.warn(`[AssetLibrary] Failed to load ${e.url}:`, err);
      } finally {
        this.inflight.delete(e.key);
      }
    })();
    this.inflight.set(e.key, p);
    return p;
  }

  private async runPool(
    entries: (typeof AssetLibrary.ASSET_ENTRIES)[number][],
    concurrency: number,
    onDoneOne?: (key: string) => void
  ): Promise<void> {
    let idx = 0;
    const workers = Array.from({ length: Math.min(concurrency, entries.length) }, async () => {
      while (idx < entries.length) {
        const cur = entries[idx++];
        await this.loadEntry(cur);
        onDoneOne?.(cur.key);
      }
    });
    await Promise.all(workers);
  }

  /** On-demand deduplicated loader for a specific zombie/creature GLB. */
  public ensureZombie(key: string): Promise<void> {
    this.loader.setMeshoptDecoder(MeshoptDecoder);
    const entry = AssetLibrary.ASSET_ENTRIES.find((e) => e.kind === 'zombie' && e.key === key);
    return entry ? this.loadEntry(entry) : Promise.resolve();
  }

  private static readonly WEAPON_KEY_MAP: Partial<Record<WeaponId, string>> = {
    ironhand: 'pistol',
    stahl: 'rifle_b',
    viper: 'smg',
    trencher: 'shotgun_a',
    valkyrie: 'rifle_a',
    buzzsaw: 'smg_buzzsaw',
    wraith: 'shotgun_b',
  };

  /** True if the firearm's GLB model is loaded (or has no GLB override). */
  public hasWeapon(id: WeaponId): boolean {
    const key = AssetLibrary.WEAPON_KEY_MAP[id];
    return !key || this.weaponAssets.has(key);
  }

  /** On-demand deduplicated loader for a specific firearm GLB. */
  public ensureWeaponById(id: WeaponId): Promise<void> {
    this.loader.setMeshoptDecoder(MeshoptDecoder);
    const key = AssetLibrary.WEAPON_KEY_MAP[id];
    const entry = key ? AssetLibrary.ASSET_ENTRIES.find((e) => e.kind === 'weapon' && e.key === key) : undefined;
    return entry ? this.loadEntry(entry) : Promise.resolve();
  }

  /**
   * Progressive P0 → P1 → P2 asset loader with bounded concurrency and request deduplication.
   * Resolves immediately once P0 spawn-critical assets complete so initial playable transfer stays tiny,
   * then streams P1 and P2 quietly in the background.
   */
  public preload(onProgress?: (pct: number, label: string) => void): Promise<void> {
    if (this.loadPromise) return this.loadPromise;
    this.loader.setMeshoptDecoder(MeshoptDecoder);

    const p0 = AssetLibrary.ASSET_ENTRIES.filter((e) => e.priority === 0);
    const p1 = AssetLibrary.ASSET_ENTRIES.filter((e) => e.priority === 1);
    const p2 = AssetLibrary.ASSET_ENTRIES.filter((e) => e.priority === 2);
    let done = 0;

    this.loadPromise = this.runPool(p0, 3, (key) => {
      done++;
      onProgress?.(Math.round((done / p0.length) * 100), key.toUpperCase());
    }).then(() => {
      this.p0Done = true;
      this.ready = true;
      for (const r of this.p0Resolvers.splice(0)) r();
      // Background P1 → P2 streaming with bounded concurrency (zero startup hitch!)
      void this.runPool(p1, 3).then(() => {
        this.p1Done = true;
        return this.runPool(p2, 2).then(() => {
          this.p2Done = true;
        });
      });
    });

    return this.loadPromise;
  }

  private loadGlb(url: string): Promise<GLTF> {
    return new Promise((resolve, reject) => {
      this.loader.load(url, resolve, undefined, reject);
    });
  }

  private prepareOperator(gltf: GLTF, targetHeight: number): void {
    const root = gltf.scene;
    root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(root);
    const size = new THREE.Vector3();
    box.getSize(size);
    const safeH = Math.max(0.001, size.y);
    const scale = targetHeight / safeH;

    // Grounded, weathered military finish — zero plastic sheen inside dark horror lighting!
    root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
        obj.frustumCulled = false;
        const mat = obj.material;
        if (mat instanceof THREE.MeshStandardMaterial) {
          if (mat instanceof THREE.MeshPhysicalMaterial && mat.transmission > 0) {
            mat.transmission = 0;
            mat.transparent = true;
            mat.opacity = Math.min(mat.opacity, 0.36);
            mat.depthWrite = false;
          }
          mat.color.multiplyScalar(0.86);
          mat.roughness = Math.max(0.62, mat.roughness);
          mat.metalness = Math.min(0.24, mat.metalness);
          mat.envMapIntensity = 0.68;
        }
      }
    });
    bindHeightFogToObject(root);
    this.warmQueue.push(root);

    this.operatorAsset = {
      scene: root,
      clips: gltf.animations ?? [],
      baseScale: scale,
      minYOffset: -box.min.y * scale,
    };
  }

  public cloneOperator(): LoadedOperatorAsset | null {
    const asset = this.operatorAsset;
    if (!asset) return null;
    const cloned = SkeletonUtils.clone(asset.scene);
    cloned.scale.setScalar(asset.baseScale);
    cloned.position.y = asset.minYOffset;
    // Rotate +Z model forward to match NACHT ZERO's -Z camera aim direction
    cloned.rotation.y = Math.PI;

    const bones: OperatorBones = {
      spine02: null,
      spine: null,
      head: null,
      rightArm: null,
      rightForeArm: null,
      rightHand: null,
      leftArm: null,
      leftForeArm: null,
      leftHand: null,
      leftUpLeg: null,
      leftLeg: null,
      rightUpLeg: null,
      rightLeg: null,
    };
    cloned.traverse((obj) => {
      switch (obj.name) {
        case 'Spine02': bones.spine02 = obj; break;
        case 'Spine': bones.spine = obj; break;
        case 'Head': bones.head = obj; break;
        case 'RightArm': bones.rightArm = obj; break;
        case 'RightForeArm': bones.rightForeArm = obj; break;
        case 'RightHand': bones.rightHand = obj; break;
        case 'LeftArm': bones.leftArm = obj; break;
        case 'LeftForeArm': bones.leftForeArm = obj; break;
        case 'LeftHand': bones.leftHand = obj; break;
        case 'LeftUpLeg': bones.leftUpLeg = obj; break;
        case 'LeftLeg': bones.leftLeg = obj; break;
        case 'RightUpLeg': bones.rightUpLeg = obj; break;
        case 'RightLeg': bones.rightLeg = obj; break;
      }
      if (obj instanceof THREE.Mesh && obj.material instanceof THREE.MeshStandardMaterial) {
        copyHeightFogHooks(obj.material, obj.material);
      }
    });

    const holder = new THREE.Group();
    holder.rotation.order = 'YXZ';
    holder.add(cloned);
    return {
      root: holder,
      clips: asset.clips,
      rightHand: bones.rightHand,
      bones,
      height: 1.86,
    };
  }

  private prepareZombie(key: string, gltf: GLTF, targetHeight: number): void {
    const root = gltf.scene;
    root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(root);
    const size = new THREE.Vector3();
    box.getSize(size);
    const safeH = Math.max(0.001, size.y);
    const scale = targetHeight / safeH;

    // Preserve vinish.dev's vertex colors (`COLOR_0`), blood, dirt & PBR maps verbatim!
    root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
        obj.frustumCulled = false; // prevent skinned animation culling pop
        const mat = obj.material;
        if (mat instanceof THREE.MeshStandardMaterial) {
          const hasVC = Boolean(obj.geometry.attributes.color);
          if (hasVC) mat.vertexColors = true;
          const mName = (mat.name || '').toLowerCase();
          // Clouded dead cataract eyes — muted ash-amber, zero glowing marbles!
          if (mName.includes('eye')) {
            mat.color.setHex(0x454440);
            mat.roughness = 0.62;
            mat.metalness = 0.0;
            mat.envMapIntensity = 0.18;
            mat.emissive.setHex(0x000000);
            mat.emissiveIntensity = 0;
            return;
          }
          // Grimy matte deteriorated clothing / hair
          const isCloth = /shirt|denim|pant|suit|dress|uniform|coat|cloth|vest|jacket|boot|shoe|sneaker|lace|hair|cap|helm/.test(mName);
          if (isCloth) {
            mat.roughness = Math.max(0.92, mat.roughness);
            mat.metalness = 0.0;
            mat.envMapIntensity = 0.24;
            mat.color.multiplyScalar(0.72);
          } else {
            // Matte cadaverous diseased flesh (kills ALL unnatural chest/shoulder hotspots!)
            mat.roughness = key === 'brute' || key === 'bloated' || key === 'crawler' ? 0.94 : Math.max(0.84, mat.roughness);
            mat.metalness = 0.0;
            mat.envMapIntensity = key === 'brute' ? 0.16 : 0.24;
            if (key === 'antler_wraith') {
              mat.color.multiply(new THREE.Color(0x888488));
              mat.envMapIntensity = 0.36;
            } else if (key === 'brute') {
              mat.color.multiply(new THREE.Color(0x685250));
            } else if (key === 'bloated') {
              mat.color.multiply(new THREE.Color(0x686c6a));
            } else if (key === 'crawler') {
              mat.color.multiply(new THREE.Color(0x705c58));
            } else if (key === 'hound') {
              mat.color.multiply(new THREE.Color(0x6b676e));
            } else if (key === 'nurse') {
              mat.color.multiply(new THREE.Color(0x726c66));
            } else if (key === 'rotten') {
              mat.color.multiply(new THREE.Color(0x6e5854));
            } else {
              mat.color.multiply(new THREE.Color(0x726c68));
            }
          }
          // Eliminate any glowing arcade emissive baked into source GLB textures
          if (mat.emissiveIntensity > 0 && !mat.emissiveMap) {
            mat.emissive.setHex(0x000000);
            mat.emissiveIntensity = 0;
          }
          applyOrganicNightmareShader(mat, {
            pulseAmp: key === 'brute' ? 0.012 : key === 'bloated' ? 0.010 : key === 'hound' ? 0.008 : 0.006,
            pulseFreq: key === 'brute' ? 2.2 : key === 'hound' ? 2.8 : 1.75,
            wetSheen: key === 'rotten' ? 0.09 : key === 'brute' ? 0.03 : 0.05,
            crimsonWrap: key === 'brute' ? 0.16 : key === 'rotten' ? 0.22 : key === 'hound' ? 0.08 : 0.12,
            key: `nm_tex_${key}`,
          });
        }
      }
    });
    // Patch height-fog shader hooks ONCE on the template (clones inherit without needsUpdate!)
    bindHeightFogToObject(root);
    this.warmQueue.push(root);

    this.zombieAssets.set(key, {
      scene: root,
      clips: gltf.animations ?? [],
      baseScale: scale,
      minYOffset: -box.min.y * scale,
    });
  }

  private prepareGraft(key: string, gltf: GLTF): void {
    if (!this.graftMats) {
      // Single shared weathered necrotic PBR material trio across ALL 24 enemies (zero per-zombie clones, +0 shadow pass!)
      this.graftMats = {
        flesh: new THREE.MeshStandardMaterial({
          color: 0x2c0e10,
          roughness: 0.78,
          metalness: 0.0,
          envMapIntensity: 0.22,
        }),
        bone: new THREE.MeshStandardMaterial({
          color: 0x3e352e,
          roughness: 0.86,
          metalness: 0.0,
          envMapIntensity: 0.16,
        }),
        iron: new THREE.MeshStandardMaterial({
          color: 0x2c1c16,
          roughness: 0.72,
          metalness: 0.58,
          envMapIntensity: 0.28,
        }),
      };
      applyOrganicNightmareShader(this.graftMats.flesh, {
        pulseAmp: 0.006,
        pulseFreq: 2.1,
        wetSheen: 0.24,
        crimsonWrap: 0.28,
      });
    }
    const g = new THREE.Group();
    gltf.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.castShadow = false; // Zero shadow-map overhead for tiny attached grafts!
        obj.receiveShadow = true;
        obj.frustumCulled = false;
        const mn = (obj.material as THREE.Material)?.name?.toLowerCase() ?? '';
        obj.material = mn.includes('bone')
          ? this.graftMats!.bone
          : mn.includes('iron')
            ? this.graftMats!.iron
            : this.graftMats!.flesh;
      }
    });
    bindHeightFogToObject(gltf.scene);
    g.add(gltf.scene);
    this.graftAssets.set(key, g);
  }

  private attachGraftToBone(
    bone: THREE.Object3D | null,
    graftKey: string,
    targetMeterScale: number,
    ox = 0,
    oy = 0,
    oz = 0,
    rx = 0,
    ry = 0,
    rz = 0,
    flipX = false
  ): void {
    if (!this.graftsEnabled || !bone) return;
    const tpl = this.graftAssets.get(graftKey);
    if (!tpl) return;
    bone.updateWorldMatrix(true, false);
    bone.getWorldScale(this.graftTmpScale);
    const inv = 1.0 / Math.max(0.001, (Math.abs(this.graftTmpScale.x) + Math.abs(this.graftTmpScale.y) + Math.abs(this.graftTmpScale.z)) / 3);
    const inst = tpl.clone(true);
    inst.scale.set(flipX ? -targetMeterScale * inv : targetMeterScale * inv, targetMeterScale * inv, targetMeterScale * inv);
    inst.position.set(ox * inv, oy * inv, oz * inv);
    inst.rotation.set(rx, ry, rz);
    bone.add(inst);
  }

  private prepareWeapon(key: string, gltf: GLTF, targetLength: number): void {
    const wrapper = new THREE.Group();
    const model = gltf.scene;
    model.updateMatrixWorld(true);

    const rawBox = new THREE.Box3().setFromObject(model);
    const rawSize = new THREE.Vector3();
    rawBox.getSize(rawSize);

    if (rawSize.x > rawSize.z) {
      model.rotation.y = Math.PI / 2;
      model.updateMatrixWorld(true);
    }

    const box = new THREE.Box3().setFromObject(model);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    const maxLen = Math.max(0.001, Math.max(size.x, size.z));
    const scale = targetLength / maxLen;
    model.scale.multiplyScalar(scale);
    model.position.set(-center.x * scale, -center.y * scale, -center.z * scale);

    model.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.castShadow = false;
        obj.receiveShadow = false;
        if (obj.material instanceof THREE.MeshStandardMaterial) {
          obj.material.roughness = Math.max(0.4, obj.material.roughness);
          obj.material.metalness = Math.min(0.74, obj.material.metalness);
          obj.material.envMapIntensity = 0.52;
        }
      }
    });
    bindHeightFogToObject(model);

    wrapper.add(model);
    this.weaponAssets.set(key, wrapper);
    this.warmQueue.push(wrapper);
  }

  public cloneZombie(
    archetype: ZombieArchetype,
    variantSeed: number,
    _mapId: MapId = 'depot',
    overrideKey?: string
  ): {
    root: THREE.Group;
    clips: THREE.AnimationClip[];
    materials: THREE.MeshStandardMaterial[];
    sharedSwaps?: { mesh: THREE.Mesh; base: THREE.MeshStandardMaterial; flash: THREE.MeshStandardMaterial }[];
    ownsMaterials?: boolean;
    jawBone: THREE.Object3D | null;
    vaultBones: {
      spine: THREE.Object3D | null;
      leftUpLeg: THREE.Object3D | null;
      rightUpLeg: THREE.Object3D | null;
      leftLeg: THREE.Object3D | null;
      rightLeg: THREE.Object3D | null;
      leftArm: THREE.Object3D | null;
      rightArm: THREE.Object3D | null;
    };
    animBones: {
      head: THREE.Object3D | null;
      neck: THREE.Object3D | null;
      spine: THREE.Object3D | null;
      spine2: THREE.Object3D | null;
      leftShoulder: THREE.Object3D | null;
      rightShoulder: THREE.Object3D | null;
      leftHand: THREE.Object3D | null;
      rightHand: THREE.Object3D | null;
    };
    height: number;
  } | null {
    let key: string;
    if (overrideKey) {
      key = overrideKey;
    } else if (archetype === 'hound') key = 'hound';
    else if (archetype === 'brute') key = 'brute';
    else if (archetype === 'crawler') key = 'crawler';
    else if (archetype === 'bloated') key = this.zombieAssets.has('antler_wraith') ? 'antler_wraith' : 'bloated';
    else if (archetype === 'runner') {
      // Alternate fast runner & exposed-ribcage Mimic sprinter!
      key = variantSeed % 2 === 0 ? 'rotten' : 'runner';
    } else {
      // Rich bloody horror horde mix
      const depotPool = ['rotten', 'worker', 'prisoner', 'nurse', 'woman', 'walker', 'office', 'soldier'];
      key = depotPool[variantSeed % depotPool.length];
    }

    const asset =
      this.zombieAssets.get(key) ??
      (void this.ensureZombie(key), this.zombieAssets.get('soldier') ?? this.zombieAssets.get('walker') ?? this.zombieAssets.get('runner'));
    if (!asset) return null;

    const cloned = SkeletonUtils.clone(asset.scene);
    const jitter = archetype === 'brute' ? 1.0 : 0.96 + (variantSeed % 4) * 0.025;
    cloned.scale.setScalar(asset.baseScale * jitter);
    cloned.position.y = asset.minYOffset * jitter;

    let jawBone: THREE.Object3D | null = null;
    const vaultBones: {
      spine: THREE.Object3D | null;
      leftUpLeg: THREE.Object3D | null;
      rightUpLeg: THREE.Object3D | null;
      leftLeg: THREE.Object3D | null;
      rightLeg: THREE.Object3D | null;
      leftArm: THREE.Object3D | null;
      rightArm: THREE.Object3D | null;
    } = {
      spine: null,
      leftUpLeg: null,
      rightUpLeg: null,
      leftLeg: null,
      rightLeg: null,
      leftArm: null,
      rightArm: null,
    };
    const animBones: {
      head: THREE.Object3D | null;
      neck: THREE.Object3D | null;
      spine: THREE.Object3D | null;
      spine2: THREE.Object3D | null;
      leftShoulder: THREE.Object3D | null;
      rightShoulder: THREE.Object3D | null;
      leftHand: THREE.Object3D | null;
      rightHand: THREE.Object3D | null;
    } = {
      head: null,
      neck: null,
      spine: null,
      spine2: null,
      leftShoulder: null,
      rightShoulder: null,
      leftHand: null,
      rightHand: null,
    };
    const materials: THREE.MeshStandardMaterial[] = [];
    const sharedSwaps: { mesh: THREE.Mesh; base: THREE.MeshStandardMaterial; flash: THREE.MeshStandardMaterial }[] = [];
    const ownsMaterials = archetype === 'hound';
    cloned.traverse((obj) => {
      // Normalize Mixamo colons (GLTFLoader strips ':' via PropertyBinding.sanitizeNodeName!)
      const nl = obj.name.toLowerCase().replace(/[^a-z0-9_]/g, '');
      if (nl.includes('jaw')) jawBone = obj;
      else if (nl === 'mixamorigspine1' || nl === 'spine') { vaultBones.spine = obj; animBones.spine = obj; }
      else if (nl === 'mixamorigspine2' || nl === 'chest') animBones.spine2 = obj;
      else if (nl === 'mixamorigneck' || nl === 'neck') animBones.neck = obj;
      else if (nl === 'mixamorighead' || nl === 'head') animBones.head = obj;
      else if (nl === 'mixamorigleftshoulder' || nl === 'shoulder_l') animBones.leftShoulder = obj;
      else if (nl === 'mixamorigrightshoulder' || nl === 'shoulder_r') animBones.rightShoulder = obj;
      else if (nl === 'mixamoriglefthand' || nl === 'hand_l') animBones.leftHand = obj;
      else if (nl === 'mixamorigrighthand' || nl === 'hand_r') animBones.rightHand = obj;
      else if (nl === 'mixamorigleftupleg' || nl === 'thigh_l') vaultBones.leftUpLeg = obj;
      else if (nl === 'mixamorigrightupleg' || nl === 'thigh_r') vaultBones.rightUpLeg = obj;
      else if (nl === 'mixamorigleftleg' || nl === 'shin_l') vaultBones.leftLeg = obj;
      else if (nl === 'mixamorigrightleg' || nl === 'shin_r') vaultBones.rightLeg = obj;
      else if (nl === 'mixamorigleftarm' || nl === 'arm_l') vaultBones.leftArm = obj;
      else if (nl === 'mixamorigrightarm' || nl === 'arm_r') vaultBones.rightArm = obj;
      if (obj instanceof THREE.Mesh) {
        obj.frustumCulled = false;
        // NZ-007: Throttle SkinnedMesh skeleton.update() (`multiplyMatrices` + `texSubImage2D` boneTexture upload!)
        // Only recompute 66-bone GPU texture when the animation mixer actually ticked this frame!
        if (obj instanceof THREE.SkinnedMesh && obj.skeleton && !(obj.skeleton as unknown as { __nzThrottled?: boolean }).__nzThrottled) {
          const skel = obj.skeleton as THREE.Skeleton & { __nzThrottled?: boolean; __nzDirty?: boolean; __nzUploadedOnce?: boolean };
          skel.__nzThrottled = true;
          skel.__nzDirty = true;
          skel.__nzUploadedOnce = false;
          const origUpdate = skel.update.bind(skel);
          skel.update = () => {
            if (skel.__nzUploadedOnce && !skel.__nzDirty) return;
            origUpdate();
            skel.__nzUploadedOnce = true;
            skel.__nzDirty = false;
          };
        }
        if (obj.material instanceof THREE.MeshStandardMaterial) {
          if (ownsMaterials) {
            // Blind Stalker keeps per-instance materials for individualized lunge telegraph emissive pulses
            const m = obj.material.clone();
            copyHeightFogHooks(obj.material, m);
            m.roughness = Math.max(0.68, m.roughness);
            m.envMapIntensity = 0.36;
            obj.material = m;
            materials.push(m);
          } else {
            // NZ-007B: Share template base + hit-flash materials per model primitive across the horde!
            // Eliminates ~240 cloned materials & redundant uniform/texture uploads while preserving identical visuals!
            const srcMat = obj.material;
            let pair = this.zombieSharedMats.get(srcMat.uuid);
            if (!pair) {
              const flashMat = srcMat.clone();
              copyHeightFogHooks(srcMat, flashMat);
              flashMat.emissive.setHex(0x6b1414);
              flashMat.emissiveIntensity = 0.9;
              pair = { base: srcMat, flash: flashMat };
              this.zombieSharedMats.set(srcMat.uuid, pair);
            }
            obj.material = pair.base;
            sharedSwaps.push({ mesh: obj, base: pair.base, flash: pair.flash });
          }
        }
      }
    });

    const holder = new THREE.Group();
    holder.rotation.order = 'YXZ';
    holder.add(cloned);
    holder.updateMatrixWorld(true);

    // NZ-005B: INDIVIDUALLY DESIGNED infection pattern per creature variant!
    // Every priority variant (Walker, Runner, Nurse, Crawler, Brute, Blind Stalker) carries ONLY its bespoke anatomy (zero repetitive ear-tumors!).
    const flip = variantSeed % 2 === 0;
    if (key === 'hound') {
      // BLIND STALKER APEX: sleek scarred blind brow ridges + 7 lower raked dorsal fins & FLUSH collarbone scythe hooks!
      this.attachGraftToBone(animBones.head, 'mut_stalker_head', 0.62, 0, 0.06, -0.02, 0.08, 0, 0, false);
      this.attachGraftToBone(animBones.spine2 ?? animBones.spine, 'var_stalker_apex', 0.90, 0, -0.02, -0.01, -0.18, 0, 0, false);
    } else if (key === 'brute') {
      // BRUTE JUGGERNAUT: crooked bolted steel shoulder plate + diagonal containment chest harness + twin rusted rebar rods
      this.attachGraftToBone(animBones.spine2 ?? animBones.spine, 'var_brute_juggernaut', 1.06, 0, 0.06, 0.02, 0, 0, 0, false);
    } else if (key === 'soldier') {
      this.attachGraftToBone(animBones.spine2 ?? animBones.spine, 'var_brute_juggernaut', 0.86, 0, 0.06, -0.01, 0, 0.12, 0, true);
    } else if (key === 'walker') {
      // WALKER: shattered exposed clavicle, flesh-cuffed sternum ribs, hanging flesh ribbon & low dorsal vertebra spikes!
      this.attachGraftToBone(animBones.spine2 ?? animBones.spine, 'var_walker_splitjaw', 1.04, 0, 0.05, 0.0, 0, 0, 0, flip);
    } else if (key === 'runner') {
      // RUNNER: gaunt stretched neck-to-shoulder sinew cords & sleek swept-back scapular bone blades!
      this.attachGraftToBone(animBones.spine2 ?? animBones.spine, 'var_runner_tendon', 1.06, 0, 0.06, -0.02, 0, 0, 0, flip);
    } else if (key === 'nurse') {
      // NURSE: tight surgical iron neck brace, ruptured IV shoulder needle manifold & drooping dried-blood tubing!
      this.attachGraftToBone(animBones.spine2 ?? animBones.spine, 'var_nurse_restraint', 1.00, 0, 0.04, 0.0, 0, 0, 0, false);
    } else if (key === 'crawler') {
      // CRAWLER: bulbous spinal dorsal abscess ridge, tightly tucked backward rib hooks & dragging flesh ribbons!
      this.attachGraftToBone(animBones.spine2 ?? animBones.spine, 'var_crawler_parasite', 1.04, 0, 0.04, -0.02, 0, 0, 0, flip);
    } else if (key === 'rotten') {
      this.attachGraftToBone(animBones.spine2 ?? animBones.spine, 'var_walker_splitjaw', 1.04, 0, 0.04, 0.01, 0, 0, 0, !flip);
      this.attachGraftToBone(animBones.spine, 'var_crawler_parasite', 0.84, 0, 0.05, -0.05, 0, 0, 0, flip);
    } else if (key === 'antler_wraith') {
      this.attachGraftToBone(animBones.spine2 ?? animBones.spine, 'var_stalker_apex', 1.02, 0, 0.04, -0.06, 0.10, 0, 0, false);
    } else if (key === 'bloated') {
      this.attachGraftToBone(animBones.spine2 ?? animBones.spine, 'var_crawler_parasite', 1.08, 0, 0.05, -0.02, 0, 0, 0, flip);
    } else if (key === 'woman' || key === 'office') {
      this.attachGraftToBone(animBones.spine2 ?? animBones.spine, 'var_nurse_restraint', 0.94, 0, 0.04, 0.0, 0, 0, 0, flip);
    } else {
      // worker, prisoner
      this.attachGraftToBone(animBones.spine2 ?? animBones.spine, 'var_runner_tendon', 0.98, 0, 0.04, -0.02, 0, 0, 0, flip);
    }

    const height =
      archetype === 'hound'
        ? 1.56
        : archetype === 'brute'
          ? 2.24
          : archetype === 'crawler'
            ? 0.96
            : archetype === 'bloated'
              ? 1.96
              : 1.85 * jitter;
    return { root: holder, clips: asset.clips, materials, sharedSwaps, ownsMaterials, jawBone, vaultBones, animBones, height };
  }

  public cloneWeapon(id: WeaponId, upgraded: boolean, papCamoTex: THREE.Texture, papColor: number): LoadedWeaponAsset | null {
    const map: Partial<Record<WeaponId, string>> = {
      ironhand: 'pistol',
      stahl: 'rifle_b',
      viper: 'smg',
      trencher: 'shotgun_a',
      valkyrie: 'rifle_a',
      buzzsaw: 'smg_buzzsaw',
      wraith: 'shotgun_b',
    };
    const key = map[id];
    if (!key) return null;
    const base = this.weaponAssets.get(key);
    if (!base) return null;

    const clone = base.clone(true);
    if (upgraded) {
      let papMat = this.papMatCache.get(papColor);
      if (!papMat) {
        papMat = new THREE.MeshStandardMaterial({
          map: papCamoTex,
          emissive: new THREE.Color(papColor),
          emissiveIntensity: 0.55,
          roughness: 0.25,
          metalness: 0.85,
        });
        this.papMatCache.set(papColor, papMat);
      }
      clone.traverse((obj) => {
        if (obj instanceof THREE.Mesh && obj.material instanceof THREE.MeshStandardMaterial) {
          obj.material = papMat;
        }
      });
    }

    const box = new THREE.Box3().setFromObject(clone);
    const size = new THREE.Vector3();
    box.getSize(size);

    // Exact bore-axis muzzle heights measured from each normalized weapon profile
    const muzzleYRatio: Record<string, number> = {
      pistol: 0.317,
      rifle_a: 0.221,
      rifle_b: 0.211,
      shotgun_a: 0.20,
      shotgun_b: 0.213,
      smg: 0.254,
      smg_buzzsaw: 0.155,
    };

    return {
      scene: clone,
      length: Math.max(size.x, size.z),
      muzzleZ: box.min.z - 0.025,
      muzzleY: size.y * (muzzleYRatio[key] ?? 0.34),
    };
  }
}

export const assetLibrary = new AssetLibrary();
