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
  private readonly weaponAssets = new Map<string, THREE.Object3D>();
  private operatorAsset: LoadedZombieAsset | null = null;
  private readonly papMatCache = new Map<number, THREE.MeshStandardMaterial>();
  private readonly warmQueue: THREE.Object3D[] = [];
  private readonly failedUrls: string[] = [];
  private loadPromise: Promise<void> | null = null;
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
    };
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

  public preload(onProgress?: (pct: number, label: string) => void): Promise<void> {
    if (this.loadPromise) return this.loadPromise;
    this.loader.setMeshoptDecoder(MeshoptDecoder);

    const entries: { key: string; url: string; kind: 'zombie' | 'weapon' | 'operator'; targetSize: number }[] = [
      { key: 'operator', url: './models/player_operator.glb', kind: 'operator', targetSize: 1.86 },
      { key: 'antler_wraith', url: './models/monster_antler_wraith.glb', kind: 'zombie', targetSize: 2.55 },
      { key: 'soldier', url: './models/zombie_soldier.glb', kind: 'zombie', targetSize: 1.88 },
      { key: 'walker', url: './models/zombie_walker.glb', kind: 'zombie', targetSize: 1.85 },
      { key: 'runner', url: './models/zombie_runner.glb', kind: 'zombie', targetSize: 1.8 },
      { key: 'crawler', url: './models/zombie_crawler.glb', kind: 'zombie', targetSize: 0.96 },
      { key: 'brute', url: './models/zombie_brute.glb', kind: 'zombie', targetSize: 2.24 },
      { key: 'bloated', url: './models/zombie_bloated.glb', kind: 'zombie', targetSize: 1.96 },
      { key: 'rotten', url: './models/zombie_rotten.glb', kind: 'zombie', targetSize: 1.84 },
      { key: 'nurse', url: './models/zombie_nurse.glb', kind: 'zombie', targetSize: 1.76 },
      { key: 'woman', url: './models/zombie_woman.glb', kind: 'zombie', targetSize: 1.74 },
      { key: 'worker', url: './models/zombie_worker.glb', kind: 'zombie', targetSize: 1.88 },
      { key: 'prisoner', url: './models/zombie_prisoner.glb', kind: 'zombie', targetSize: 1.86 },
      { key: 'office', url: './models/zombie_office.glb', kind: 'zombie', targetSize: 1.85 },
      { key: 'hound', url: './models/zombie_hound.glb', kind: 'zombie', targetSize: 1.56 },
      { key: 'pistol', url: './models/pistol_2.glb', kind: 'weapon', targetSize: 0.28 },
      { key: 'shotgun_a', url: './models/shotgun_1.glb', kind: 'weapon', targetSize: 0.84 },
      { key: 'shotgun_b', url: './models/shotgun_2.glb', kind: 'weapon', targetSize: 0.94 },
      { key: 'smg', url: './models/smg_1.glb', kind: 'weapon', targetSize: 0.62 },
      { key: 'smg_buzzsaw', url: './models/smg_buzzsaw.glb', kind: 'weapon', targetSize: 0.74 },
      { key: 'rifle_a', url: './models/rifle_1.glb', kind: 'weapon', targetSize: 0.84 },
      { key: 'rifle_b', url: './models/rifle_2.glb', kind: 'weapon', targetSize: 0.96 },
    ];

    let done = 0;
    this.loadPromise = Promise.all(
      entries.map(async (e) => {
        try {
          const gltf = await this.loadGlb(e.url);
          if (e.kind === 'zombie') {
            this.prepareZombie(e.key, gltf, e.targetSize);
          } else if (e.kind === 'operator') {
            this.prepareOperator(gltf, e.targetSize);
          } else {
            this.prepareWeapon(e.key, gltf, e.targetSize);
          }
        } catch (err) {
          this.failedUrls.push(e.url);
          console.warn(`[AssetLibrary] Failed to load ${e.url}:`, err);
        } finally {
          done++;
          onProgress?.(Math.round((done / entries.length) * 100), e.key.toUpperCase());
        }
      })
    ).then(() => {
      this.ready = true;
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
          mat.roughness = key === 'brute' ? 0.42 : key === 'hound' ? 0.56 : 0.48;
          mat.envMapIntensity = key === 'hound' ? 0.88 : 0.76;
          // Push textured creatures toward cold cadaverous pallor / deep bruised flesh (zero bright cartoons!)
          if (key === 'antler_wraith') {
            mat.roughness = Math.max(0.45, mat.roughness);
            mat.envMapIntensity = 0.9;
          } else if (key === 'brute') {
            mat.color.multiply(new THREE.Color(0x886262));
          } else if (key === 'bloated') {
            mat.color.multiply(new THREE.Color(0x7c8086));
          } else if (key === 'crawler') {
            mat.color.multiply(new THREE.Color(0x8a7470));
          } else if (key === 'hound') {
            mat.color.multiply(new THREE.Color(0x9a9290));
          } else {
            mat.color.multiplyScalar(0.8);
          }
          applyOrganicNightmareShader(mat, {
            pulseAmp: key === 'brute' ? 0.011 : key === 'bloated' ? 0.008 : 0.005,
            pulseFreq: key === 'brute' ? 2.4 : 1.7,
            wetSheen: key === 'brute' ? 0.34 : 0.22,
            crimsonWrap: key === 'brute' ? 0.35 : key === 'hound' ? 0.18 : 0.14,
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
    _mapId: MapId = 'depot'
  ): {
    root: THREE.Group;
    clips: THREE.AnimationClip[];
    materials: THREE.MeshStandardMaterial[];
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
    height: number;
  } | null {
    let key: string;
    if (archetype === 'hound') key = 'hound';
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

    const asset = this.zombieAssets.get(key) ?? this.zombieAssets.get('soldier') ?? this.zombieAssets.get('walker');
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
    const materials: THREE.MeshStandardMaterial[] = [];
    cloned.traverse((obj) => {
      if (/jaw/i.test(obj.name)) jawBone = obj;
      else if (obj.name === 'mixamorig:Spine1') vaultBones.spine = obj;
      else if (obj.name === 'mixamorig:LeftUpLeg') vaultBones.leftUpLeg = obj;
      else if (obj.name === 'mixamorig:RightUpLeg') vaultBones.rightUpLeg = obj;
      else if (obj.name === 'mixamorig:LeftLeg') vaultBones.leftLeg = obj;
      else if (obj.name === 'mixamorig:RightLeg') vaultBones.rightLeg = obj;
      else if (obj.name === 'mixamorig:LeftArm') vaultBones.leftArm = obj;
      else if (obj.name === 'mixamorig:RightArm') vaultBones.rightArm = obj;
      if (obj instanceof THREE.Mesh) {
        obj.frustumCulled = false;
        if (obj.material instanceof THREE.MeshStandardMaterial) {
          // Clone per zombie so hit-flash tinting never flashes the entire horde,
          // while copying pre-patched height-fog hooks so Three.js reuses the cached GPU program!
          const m = obj.material.clone();
          copyHeightFogHooks(obj.material, m);
          if (archetype === 'hound') {
            // Preserve the Blind Stalker's pale ribbed horror texture & dark claws verbatim!
            m.roughness = Math.max(0.58, m.roughness);
            m.envMapIntensity = 0.85;
          }
          obj.material = m;
          materials.push(m);
        }
      }
    });

    const holder = new THREE.Group();
    holder.rotation.order = 'YXZ';
    holder.add(cloned);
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
    return { root: holder, clips: asset.clips, materials, jawBone, vaultBones, height };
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
