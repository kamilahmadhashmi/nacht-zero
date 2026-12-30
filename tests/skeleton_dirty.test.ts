import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { markRigSkeletonsDirty, setRigHitFlash, type ThrottledSkeleton, type ZombieRig } from '../src/game/ZombieModels';
import { computeZombieLodDivider, shouldTickZombieMixer, updateZombieAnimController } from '../src/game/ZombieAnimController';

function makeMockRig() {
  const skel = { __nzThrottled: true, __nzDirty: false, __nzUploadedOnce: true } as unknown as ThrottledSkeleton;
  let uploads = 0;
  const origUpdate = vi.fn(() => {
    uploads++;
  });
  skel.update = () => {
    if (skel.__nzUploadedOnce && !skel.__nzDirty) return;
    origUpdate();
    skel.__nzUploadedOnce = true;
    skel.__nzDirty = false;
  };
  const mixerUpdate = vi.fn();
  const root = new THREE.Group();
  const dummy = new THREE.Object3D();
  const makeAction = () => {
    const a: Record<string, unknown> = { timeScale: 1, clampWhenFinished: false };
    a.setLoop = () => a;
    a.reset = () => a;
    a.fadeIn = () => a;
    a.fadeOut = () => a;
    a.play = () => a;
    a.stop = () => a;
    return a as unknown as THREE.AnimationAction;
  };
  const rig: ZombieRig = {
    root,
    body: root,
    head: dummy,
    leftArm: dummy,
    rightArm: dummy,
    leftLeg: dummy,
    rightLeg: dummy,
    hitRadius: 0.44,
    headCenterY: 1.5,
    headRadius: 0.27,
    bodyMaxY: 1.8,
    bodyMaterials: [],
    isGlb: true,
    skinnedSkeletons: [skel],
    mixer: { update: mixerUpdate } as unknown as THREE.AnimationMixer,
    actions: { walk: makeAction(), death: makeAction(), run: makeAction(), attack: makeAction(), idle: makeAction() },
    currentActionName: 'walk',
  };
  return { rig, skel, mixerUpdate, getUploads: () => uploads };
}

describe('NZ-007B skeleton dirty-flag correctness', () => {
  it('marks skeleton dirty on offscreen mixer tick so re-entry uploads immediately', () => {
    const { rig, skel, mixerUpdate, getUploads } = makeMockRig();
    expect(computeZombieLodDivider(false, 12)).toBe(4);
    expect(shouldTickZombieMixer(0, 0, false, 12, false)).toBe(true);

    const { telemetry } = updateZombieAnimController(rig, 'walker', 0, {
      dt: 1 / 60,
      speed: 2.5,
      baseSpeed: 2.5,
      distToPlayer: 12,
      isAttacking: false,
      isCrawling: false,
      isVaulting: false,
      isDead: false,
      staggerTimer: 0,
      targetYaw: 0,
      currentYaw: 0,
      worldTime: 1,
      seed: 0,
      inView: false, // offscreen!
    });

    expect(telemetry.mixerTicked).toBe(true);
    expect(mixerUpdate).toHaveBeenCalledTimes(1);
    expect(skel.__nzDirty).toBe(true);

    // Re-entering view on the very next frame uploads fresh matrices once, then skips clean frames!
    skel.update();
    expect(getUploads()).toBe(1);
    expect(skel.__nzDirty).toBe(false);
    skel.update();
    expect(getUploads()).toBe(1);
  });

  it('always ticks & marks skeleton dirty for dying enemies regardless of LOD divider', () => {
    const { rig, skel, mixerUpdate, getUploads } = makeMockRig();
    for (let frame = 0; frame < 4; frame++) {
      const res = updateZombieAnimController(rig, 'walker', frame, {
        dt: 1 / 60,
        speed: 0,
        baseSpeed: 2.5,
        distToPlayer: 30,
        isAttacking: false,
        isCrawling: false,
        isVaulting: false,
        isDead: true,
        staggerTimer: 0,
        targetYaw: 0,
        currentYaw: 0,
        worldTime: 1 + frame * 0.016,
        seed: 3,
        inView: false,
      });
      expect(res.telemetry.mixerTicked).toBe(true);
      expect(skel.__nzDirty).toBe(true);
      skel.update();
    }
    expect(mixerUpdate).toHaveBeenCalledTimes(4);
    expect(getUploads()).toBe(4);
  });

  it('preserves LOD-2 upload throttling at mid-range (10-18m) without redundant uploads', () => {
    const { rig, skel, getUploads } = makeMockRig();
    for (let frame = 0; frame < 6; frame++) {
      updateZombieAnimController(rig, 'walker', frame, {
        dt: 1 / 60,
        speed: 2.5,
        baseSpeed: 2.5,
        distToPlayer: 14,
        isAttacking: false,
        isCrawling: false,
        isVaulting: false,
        isDead: false,
        staggerTimer: 0,
        targetYaw: 0,
        currentYaw: 0,
        worldTime: 2 + frame * 0.016,
        seed: 0,
        inView: true,
      });
      skel.update();
    }
    expect(getUploads()).toBe(3); // half-rate at 14m!
  });

  it('safely marks skeletons dirty via markRigSkeletonsDirty on direct mixer calls', () => {
    const { rig, skel, getUploads } = makeMockRig();
    markRigSkeletonsDirty(rig);
    expect(skel.__nzDirty).toBe(true);
    skel.update();
    expect(getUploads()).toBe(1);
    expect(() => markRigSkeletonsDirty(null)).not.toThrow();
  });

  it('deduplicates repeated dirty marks before a single upload', () => {
    const { rig, skel, getUploads } = makeMockRig();
    markRigSkeletonsDirty(rig);
    markRigSkeletonsDirty(rig);
    markRigSkeletonsDirty(rig);
    expect(skel.__nzDirty).toBe(true);
    skel.update();
    expect(getUploads()).toBe(1);
    expect(skel.__nzDirty).toBe(false);
    skel.update();
    expect(getUploads()).toBe(1);
  });

  it('respects shouldTickZombieMixer with negative or large seeds across LOD bands', () => {
    expect(computeZombieLodDivider(true, 5)).toBe(1);
    expect(computeZombieLodDivider(true, 12)).toBe(2);
    expect(computeZombieLodDivider(true, 25)).toBe(4);
    expect(computeZombieLodDivider(false, 2)).toBe(4);
    expect(shouldTickZombieMixer(0, -1, false, 5, false)).toBe(false);
    expect(shouldTickZombieMixer(3, -1, false, 5, false)).toBe(true);
  });

  it('swaps shared hit-flash materials without mutating base template material', () => {
    const baseMat = new THREE.MeshStandardMaterial({ color: 0x888888 });
    const flashMat = new THREE.MeshStandardMaterial({ color: 0x888888, emissive: 0x6b1414, emissiveIntensity: 0.9 });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(), baseMat);
    const { rig } = makeMockRig();
    rig.sharedSwaps = [{ mesh, base: baseMat, flash: flashMat }];
    rig.ownsMaterials = false;
    rig.isFlashing = false;

    setRigHitFlash(rig, true, false);
    expect(mesh.material).toBe(flashMat);
    expect(baseMat.emissive.getHex()).toBe(0x000000);
    expect(baseMat.emissiveIntensity).toBe(1);
    setRigHitFlash(rig, false, false);
    expect(mesh.material).toBe(baseMat);
    baseMat.dispose();
    flashMat.dispose();
    mesh.geometry.dispose();
  });
});
