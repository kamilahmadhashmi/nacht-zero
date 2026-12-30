import * as THREE from 'three';
import { assetLibrary } from './AssetLibrary';
import type { MapId, ZombieArchetype } from './types';

export type ThrottledSkeleton = THREE.Skeleton & {
  __nzThrottled?: boolean;
  __nzDirty?: boolean;
  __nzUploadedOnce?: boolean;
};

/** Marks deduplicated SkinnedMesh skeletons on a rig dirty so the next visible render uploads fresh bone matrices. */
export function markRigSkeletonsDirty(rig: Pick<ZombieRig, 'skinnedSkeletons'> | null | undefined): void {
  const skels = rig?.skinnedSkeletons;
  if (!skels) return;
  for (let i = 0; i < skels.length; i++) {
    skels[i].__nzDirty = true;
  }
}

export interface ZombieRig {
  root: THREE.Group;
  body: THREE.Group;
  head: THREE.Object3D;
  leftArm: THREE.Object3D;
  rightArm: THREE.Object3D;
  leftLeg: THREE.Object3D;
  rightLeg: THREE.Object3D;
  hitRadius: number;
  headCenterY: number;
  headRadius: number;
  bodyMaxY: number;
  bodyMaterials: THREE.MeshStandardMaterial[];
  sharedSwaps?: { mesh: THREE.Mesh; base: THREE.MeshStandardMaterial; flash: THREE.MeshStandardMaterial }[];
  ownsMaterials?: boolean;
  isFlashing?: boolean;
  isGlb: boolean;
  jawBone?: THREE.Object3D | null;
  jawBaseX?: number;
  vaultBones?: {
    spine: THREE.Object3D | null;
    leftUpLeg: THREE.Object3D | null;
    rightUpLeg: THREE.Object3D | null;
    leftLeg: THREE.Object3D | null;
    rightLeg: THREE.Object3D | null;
    leftArm: THREE.Object3D | null;
    rightArm: THREE.Object3D | null;
  };
  animBones?: {
    head: THREE.Object3D | null;
    neck: THREE.Object3D | null;
    spine: THREE.Object3D | null;
    spine2: THREE.Object3D | null;
    leftShoulder: THREE.Object3D | null;
    rightShoulder: THREE.Object3D | null;
    leftHand: THREE.Object3D | null;
    rightHand: THREE.Object3D | null;
  };
  deathVariant?: 0 | 1 | 2 | 3;
  skinnedSkeletons?: ThrottledSkeleton[];
  mixer?: THREE.AnimationMixer;
  actions?: Record<string, THREE.AnimationAction>;
  currentActionName?: string;
}

export interface VaultPose {
  /** Horizontal progress 0 (window exterior) -> 1 (interior floor landing) */
  horiz: number;
  /** World height (m) lifting zombie feet over the 1.0m sandbag window sill */
  y: number;
  /** Forward torso pitch (radians, + = leaning forward over sill) */
  pitch: number;
  /** Hip/shoulder roll (radians) for swinging a leg over the ledge */
  roll: number;
  /** Vertical landing squash factor (1 = normal, <1 = crouched impact) */
  scaleY: number;
  /** Additive skeletal tuck weight 0..1 for Mixamo limb posing */
  tuck: number;
  /** Left/right leg climb alternation phase */
  legSwing: number;
}

/**
 * Pure 3-phase window climb/vault choreography so zombies heave up onto the 1.0m sill,
 * tuck their legs over the ledge while bowing below the 2.8m lintel, and drop to the floor.
 */
export function sampleVaultPose(tRaw: number, archetype: ZombieArchetype): VaultPose {
  const t = Math.min(1, Math.max(0, tRaw));
  const isCrawler = archetype === 'crawler';
  const isHound = archetype === 'hound';
  const peakY = isCrawler ? 0.92 : isHound ? 0.78 : 0.94;
  const smooth = (u: number) => u * u * (3 - 2 * u);

  if (t < 0.38) {
    // Phase 1: Climb UP in front of the sill first (keeps legs outside the sandbag wall!)
    const u = smooth(t / 0.38);
    return {
      horiz: u * 0.18,
      y: u * (peakY * 0.92),
      pitch: u * (isCrawler ? 0.36 : 0.52),
      roll: Math.sin(u * Math.PI) * 0.08,
      scaleY: 1 - Math.sin(u * Math.PI) * 0.04,
      tuck: u * 0.8,
      legSwing: Math.sin(u * Math.PI),
    };
  }
  if (t < 0.74) {
    // Phase 2: Heave forward & vault tucked legs cleanly across the top of the 1.0m sill
    const u = (t - 0.38) / 0.36;
    const su = smooth(u);
    const arc = Math.sin(u * Math.PI);
    return {
      horiz: 0.18 + su * 0.56,
      y: peakY * 0.92 + arc * (peakY * 0.14),
      pitch: (isCrawler ? 0.36 : 0.52) + arc * (isCrawler ? 0.24 : 0.42) - su * 0.06,
      roll: Math.sin(u * Math.PI * 2) * (isCrawler ? 0.06 : 0.16),
      scaleY: 1.0,
      tuck: 0.8 + arc * 0.2,
      legSwing: Math.cos(u * Math.PI),
    };
  }
  // Phase 3: Drop off sill onto interior floor with a quick landing squash
  const u = (t - 0.74) / 0.26;
  const drop = 1 - u * u;
  const landBounce = u > 0.65 ? Math.sin(((u - 0.65) / 0.35) * Math.PI) * 0.11 : 0;
  return {
    horiz: 0.74 + smooth(u) * 0.26,
    y: Math.max(0, drop * (peakY * 0.88)),
    pitch: (isCrawler ? 0.3 : 0.46) * (1 - smooth(u)),
    roll: 0,
    scaleY: 1 - landBounce,
    tuck: (1 - smooth(u)) * 0.8,
    legSwing: 0,
  };
}

export type ZombieAnimState = 'walk' | 'run' | 'attack' | 'bite' | 'scream' | 'hit' | 'death' | 'crawl' | 'idle';

/** Switches a zombie rig between normal and hit-flash states with zero per-zombie material cloning. */
export function setRigHitFlash(rig: ZombieRig, flashing: boolean, isCrawler: boolean): void {
  if (rig.sharedSwaps && rig.sharedSwaps.length > 0) {
    if (Boolean(rig.isFlashing) === flashing) return;
    rig.isFlashing = flashing;
    for (let i = 0; i < rig.sharedSwaps.length; i++) {
      const s = rig.sharedSwaps[i];
      s.mesh.material = flashing ? s.flash : s.base;
    }
    return;
  }
  const emHex = flashing ? 0x6b1414 : isCrawler ? 0x284b0f : 0x000000;
  const emInt = flashing ? 0.9 : isCrawler ? 0.55 : 0;
  for (let i = 0; i < rig.bodyMaterials.length; i++) {
    const m = rig.bodyMaterials[i];
    m.emissive.setHex(emHex);
    m.emissiveIntensity = emInt;
  }
}

export function playZombieAnim(rig: ZombieRig, desired: ZombieAnimState): void {
  if (!rig.actions || !rig.mixer || rig.currentActionName === desired) return;
  const action = rig.actions[desired] ?? rig.actions.walk ?? rig.actions.idle;
  if (!action) return;
  const prev = rig.currentActionName ? rig.actions[rig.currentActionName] : undefined;
  if (prev && prev !== action) prev.fadeOut(0.18);

  if (desired === 'death' || desired === 'hit') {
    action.setLoop(THREE.LoopOnce, 1);
    action.clampWhenFinished = desired === 'death';
    action.reset().fadeIn(0.14).play();
  } else {
    action.setLoop(THREE.LoopRepeat, Infinity);
    action.reset();
    // Desynchronize horde gait cycles so zombies never march in robotic lockstep!
    if (desired === 'walk' || desired === 'run' || desired === 'crawl' || desired === 'idle') {
      const dur = action.getClip().duration;
      if (dur > 0.2) action.time = Math.random() * dur;
    }
    action.fadeIn(0.2).play();
  }
  rig.currentActionName = desired;
}

function findClip(clips: THREE.AnimationClip[], patterns: string[]): THREE.AnimationClip | undefined {
  for (const pat of patterns) {
    const exact = clips.find((c) => c.name.toLowerCase() === pat.toLowerCase());
    if (exact) return exact;
    const partial = clips.find((c) => c.name.toLowerCase().includes(pat.toLowerCase()));
    if (partial) return partial;
  }
  return undefined;
}

// Shared geometry pool for fast horde instantiation and minimal GC
const sharedGeo = {
  torso: new THREE.BoxGeometry(0.56, 0.72, 0.3),
  head: new THREE.BoxGeometry(0.36, 0.38, 0.36),
  arm: new THREE.BoxGeometry(0.18, 0.62, 0.18),
  leg: new THREE.BoxGeometry(0.22, 0.72, 0.22),
  eye: new THREE.BoxGeometry(0.06, 0.045, 0.04),
  helmet: new THREE.CylinderGeometry(0.24, 0.28, 0.18, 10),
  houndBody: new THREE.BoxGeometry(0.42, 0.34, 0.92),
  houndHead: new THREE.BoxGeometry(0.28, 0.26, 0.36),
  houndLeg: new THREE.BoxGeometry(0.11, 0.42, 0.11),
};

let zombieSpawnSeq = 0;

export function createZombieRig(archetype: ZombieArchetype, mapId: MapId = 'depot', overrideKey?: string): ZombieRig {
  zombieSpawnSeq++;

  // Prefer REAL gritty horror rigged & animated vinish.dev CC BY 4.0 `.glb` zombies & corrupted hound!
  if (assetLibrary.ready) {
    const glb = assetLibrary.cloneZombie(archetype, zombieSpawnSeq, mapId, overrideKey);
    if (glb) {
      const mixer = new THREE.AnimationMixer(glb.root);
      const actions: Record<string, THREE.AnimationAction> = {};
      const isHound = archetype === 'hound';
      const isAntlerWraith = archetype === 'bloated';
      const map: Record<ZombieAnimState, string[]> = isHound || isAntlerWraith
        ? {
            walk: ['Walk'],
            run: ['Run', 'Walk'],
            crawl: ['Walk'],
            attack: ['Attack'],
            bite: ['Attack'],
            scream: ['Roar', 'Idle'],
            hit: ['Roar', 'Idle'],
            death: ['Die', 'Death'],
            idle: ['Idle'],
          }
        : {
            walk: ['Walk'],
            run: ['Run', 'Walk'],
            crawl: ['Crawl', 'Walk'],
            attack: ['Attack', 'Bite'],
            bite: ['Bite', 'Attack'],
            scream: ['Scream', 'Idle'],
            hit: ['Hit'],
            death: ['Death'],
            idle: ['Idle'],
          };
      for (const [k, pats] of Object.entries(map)) {
        const clip = findClip(glb.clips, pats);
        if (clip) actions[k] = mixer.clipAction(clip);
      }

      const isBrute = archetype === 'brute';
      const isCrawler = archetype === 'crawler';
      const isBloated = archetype === 'bloated';

      const dummy = new THREE.Object3D();
      const skelSet = new Set<ThrottledSkeleton>();
      glb.root.traverse((o) => {
        if (o instanceof THREE.SkinnedMesh && o.skeleton) {
          skelSet.add(o.skeleton as ThrottledSkeleton);
        }
      });
      const skinnedSkeletons = Array.from(skelSet);
      const rig: ZombieRig = {
        root: glb.root,
        body: glb.root,
        head: dummy,
        leftArm: dummy,
        rightArm: dummy,
        leftLeg: dummy,
        rightLeg: dummy,
        hitRadius: isBrute ? 0.64 : isBloated ? 0.56 : isHound ? 0.5 : 0.44,
        headCenterY: isHound ? glb.height * 0.88 : isCrawler ? 0.56 : glb.height * 0.87,
        headRadius: isBrute ? 0.34 : isHound ? 0.26 : 0.27,
        bodyMaxY: glb.height,
        bodyMaterials: glb.materials,
        sharedSwaps: glb.sharedSwaps,
        ownsMaterials: glb.ownsMaterials ?? true,
        isFlashing: false,
        isGlb: true,
        jawBone: glb.jawBone,
        jawBaseX: glb.jawBone ? glb.jawBone.rotation.x : 0,
        vaultBones: glb.vaultBones,
        animBones: glb.animBones,
        deathVariant: (zombieSpawnSeq % 4) as 0 | 1 | 2 | 3,
        skinnedSkeletons,
        mixer,
        actions,
      };
      playZombieAnim(rig, isHound ? 'run' : isCrawler ? 'crawl' : archetype === 'runner' ? 'run' : 'walk');
      return rig;
    }
  }

  const root = new THREE.Group();
  root.rotation.order = 'YXZ';
  const body = new THREE.Group();
  root.add(body);

  const bodyMaterials: THREE.MeshStandardMaterial[] = [];

  if (archetype === 'hound') {
    const coat = new THREE.MeshStandardMaterial({ color: 0x241715, roughness: 0.85, emissive: 0x3b0f0c, emissiveIntensity: 0.35 });
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xff6b1a });
    bodyMaterials.push(coat);

    const torso = new THREE.Mesh(sharedGeo.houndBody, coat);
    torso.position.set(0, 0.56, 0);
    torso.castShadow = true;
    body.add(torso);

    const head = new THREE.Group();
    head.position.set(0, 0.66, 0.52);
    const skull = new THREE.Mesh(sharedGeo.houndHead, coat);
    skull.castShadow = true;
    head.add(skull);
    const eL = new THREE.Mesh(sharedGeo.eye, eyeMat);
    eL.position.set(-0.08, 0.05, 0.19);
    const eR = eL.clone();
    eR.position.x = 0.08;
    head.add(eL, eR);
    body.add(head);

    const mkLeg = (x: number, z: number): THREE.Mesh => {
      const l = new THREE.Mesh(sharedGeo.houndLeg, coat);
      l.position.set(x, 0.24, z);
      body.add(l);
      return l;
    };
    const leftLeg = mkLeg(-0.15, 0.32);
    const rightLeg = mkLeg(0.15, 0.32);
    const leftArm = mkLeg(-0.15, -0.32);
    const rightArm = mkLeg(0.15, -0.32);

    return {
      root,
      body,
      head,
      leftArm,
      rightArm,
      leftLeg,
      rightLeg,
      hitRadius: 0.52,
      headCenterY: 0.68,
      headRadius: 0.28,
      bodyMaxY: 0.92,
      bodyMaterials,
      isGlb: false,
    };
  }

  const isBrute = archetype === 'brute';
  const isCrawler = archetype === 'crawler';

  const scale = isBrute ? 1.28 : isCrawler ? 0.88 : 1.0;
  body.scale.setScalar(scale);

  const skinColor = isBrute ? 0x525c53 : isCrawler ? 0x596b47 : 0x6c7a62;
  const uniformColor = isBrute ? 0x26292e : isCrawler ? 0x363b2d : 0x3d4138;
  const eyeColor = isBrute ? 0xff2d2d : isCrawler ? 0x84cc16 : 0xffaa22;

  const skinMat = new THREE.MeshStandardMaterial({
    color: skinColor,
    roughness: 0.86,
    emissive: isCrawler ? 0x284b0f : 0x000000,
    emissiveIntensity: isCrawler ? 0.55 : 0,
  });
  const uniformMat = new THREE.MeshStandardMaterial({ color: uniformColor, roughness: 0.92 });
  const bloodMat = new THREE.MeshStandardMaterial({ color: 0x5a0d0f, roughness: 0.72 });
  const eyeMat = new THREE.MeshBasicMaterial({ color: eyeColor });
  bodyMaterials.push(skinMat, uniformMat, bloodMat);

  if (isCrawler) {
    body.position.y = -0.32;
    body.rotation.x = 0.75;
  }

  const torso = new THREE.Mesh(sharedGeo.torso, uniformMat);
  torso.position.set(0, 1.08, 0);
  torso.castShadow = true;
  body.add(torso);

  // Tactical web belt, ammo pouches & tattered collar for authentic WW2 soldier silhouette
  const gearMat = new THREE.MeshStandardMaterial({ color: 0x201c17, roughness: 0.92 });
  bodyMaterials.push(gearMat);
  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.1, 0.34), gearMat);
  belt.position.set(0, 0.78, 0);
  body.add(belt);
  const pouchL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.08), gearMat);
  pouchL.position.set(-0.16, 0.82, 0.19);
  const pouchR = pouchL.clone();
  pouchR.position.x = 0.16;
  body.add(pouchL, pouchR);
  const shoulderCollar = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.14, 0.34), uniformMat);
  shoulderCollar.position.set(0, 1.38, 0);
  body.add(shoulderCollar);

  // Chest blood gore patch
  const gore = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.03), bloodMat);
  gore.position.set(0.05, 1.13, 0.155);
  gore.rotation.z = 0.18;
  body.add(gore);

  // Head pivot
  const head = new THREE.Group();
  head.position.set(0, 1.54, 0.02);
  const skull = new THREE.Mesh(sharedGeo.head, skinMat);
  skull.position.y = 0.12;
  skull.castShadow = true;
  head.add(skull);

  // Brow ridge & darkened jaw for deeper horror silhouette
  const brow = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.08, 0.14), uniformMat);
  brow.position.set(0, 0.22, 0.13);
  head.add(brow);
  const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.1, 0.08), bloodMat);
  jaw.position.set(0, 0.01, 0.155);
  head.add(jaw);

  const eyeL = new THREE.Mesh(sharedGeo.eye, eyeMat);
  eyeL.position.set(-0.085, 0.15, 0.195);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.085;
  head.add(eyeL, eyeR);

  // Brute steel helmet & shoulder armor
  if (isBrute) {
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x3b424c, roughness: 0.4, metalness: 0.78 });
    bodyMaterials.push(steelMat);
    const helm = new THREE.Mesh(sharedGeo.helmet, steelMat);
    helm.position.set(0, 0.26, 0);
    helm.castShadow = true;
    head.add(helm);

    const padL = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.2, 0.34), steelMat);
    padL.position.set(-0.36, 1.38, 0);
    const padR = padL.clone();
    padR.position.x = 0.36;
    body.add(padL, padR);

    // Gas-mask respirator canister & glowing red chest core
    const mask = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.14, 8), steelMat);
    mask.rotation.x = Math.PI / 2;
    mask.position.set(0, 0.04, 0.21);
    head.add(mask);
    const core = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.16, 0.05),
      new THREE.MeshBasicMaterial({ color: 0xff3b2f })
    );
    core.position.set(0, 1.18, 0.17);
    body.add(core);
  }
  if (isCrawler) {
    // Glowing volatile toxic spine pods on back
    const podMat = new THREE.MeshBasicMaterial({ color: 0x84cc16 });
    for (let i = 0; i < 3; i++) {
      const pod = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 8), podMat);
      pod.position.set(0, 0.96 + i * 0.18, -0.17);
      body.add(pod);
    }
  }
  body.add(head);

  // Outstretched menacing arms
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.38, 1.36, 0.02);
  const laMesh = new THREE.Mesh(sharedGeo.arm, skinMat);
  laMesh.position.set(0, -0.22, 0.18);
  laMesh.rotation.x = -1.2;
  laMesh.castShadow = true;
  leftArm.add(laMesh);
  body.add(leftArm);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.38, 1.36, 0.02);
  const raMesh = new THREE.Mesh(sharedGeo.arm, skinMat);
  raMesh.position.set(0, -0.22, 0.18);
  raMesh.rotation.x = -1.2;
  raMesh.castShadow = true;
  rightArm.add(raMesh);
  body.add(rightArm);

  // Legs
  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.15, 0.72, 0);
  const llMesh = new THREE.Mesh(sharedGeo.leg, uniformMat);
  llMesh.position.y = -0.36;
  llMesh.castShadow = true;
  leftLeg.add(llMesh);
  body.add(leftLeg);

  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.15, 0.72, 0);
  const rlMesh = new THREE.Mesh(sharedGeo.leg, uniformMat);
  rlMesh.position.y = -0.36;
  rlMesh.castShadow = true;
  rightLeg.add(rlMesh);
  body.add(rightLeg);

  return {
    root,
    body,
    head,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    hitRadius: isBrute ? 0.62 : 0.44,
    headCenterY: isCrawler ? 0.72 : 1.66 * scale,
    headRadius: isBrute ? 0.34 : 0.28,
    bodyMaxY: isCrawler ? 1.0 : 1.92 * scale,
    bodyMaterials,
    isGlb: false,
  };
}
