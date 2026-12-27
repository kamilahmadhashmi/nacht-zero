import * as THREE from 'three';
import { getArmMaterialPack } from './ArmTextures';
import { assetLibrary } from './AssetLibrary';
import { WEAPONS } from './constants';
import type { WeaponId } from './types';

export interface BuiltWeaponModel {
  root: THREE.Group;
  muzzlePoint: THREE.Object3D;
  flashMesh: THREE.Object3D;
  magMesh?: THREE.Object3D;
  adsOffset: THREE.Vector3;
  hipOffset: THREE.Vector3;
  adsRot: THREE.Euler;
  hipRot: THREE.Euler;
}

type LeftGripMode = 'cup_pistol' | 'under_forend' | 'mag_hold';

interface WeaponHoldSpec {
  rightGrip: [number, number, number];
  leftSupport: [number, number, number];
  leftMode: LeftGripMode;
  hipOffset: [number, number, number];
  hipRot: [number, number, number];
  adsOffset: [number, number, number];
  /** Offset of the player's right/left wrist behind the palm in weapon-local space */
  rightWristDelta?: [number, number, number];
  leftWristDelta?: [number, number, number];
  /** Anchors where forearms recede toward the player's shoulders (weapon-local space) */
  rightShoulder?: [number, number, number];
  leftShoulder?: [number, number, number];
  /** Width of the gun at the right grip / left handguard so fingers hug the surface cleanly */
  gripHalfWidth?: number;
  foreHalfWidth?: number;
}

/**
 * Calibrated per-weapon grip, support-hand, hipfire framing, and ADS iron-sight alignment.
 * Coordinates are measured in normalized weapon-local space (-Z forward, +Y up, +X right).
 */
const GLB_HOLD_SPECS: Record<WeaponId, WeaponHoldSpec> = {
  // pistol_2.glb (pistol_ph, CC0, length 0.28): wood grip z=+0.098 y=-0.025, bore y=+0.044, sight y=+0.068
  ironhand: {
    rightGrip: [0.002, -0.024, 0.098],
    leftSupport: [-0.008, -0.030, 0.086],
    leftMode: 'cup_pistol',
    hipOffset: [0.185, -0.165, -0.37],
    hipRot: [0.01, 0.042, -0.018],
    adsOffset: [0, -0.066, -0.27],
    gripHalfWidth: 0.018,
    foreHalfWidth: 0.020,
    rightWristDelta: [0.012, -0.020, 0.036],
    leftWristDelta: [-0.016, -0.020, 0.036],
    rightShoulder: [0.17, -0.22, 0.42],
    leftShoulder: [-0.22, -0.22, 0.42],
  },
  // rifle_2.glb (sniper_ph, CC0, length 0.96): stock wrist z=+0.205 y=-0.015, forend z=-0.085 y=+0.010, bore y=+0.034, scope y=+0.072
  stahl: {
    rightGrip: [0.002, -0.014, 0.205],
    leftSupport: [-0.002, 0.010, -0.085],
    leftMode: 'under_forend',
    hipOffset: [0.215, -0.168, -0.45],
    hipRot: [0.01, 0.038, -0.015],
    adsOffset: [0, -0.068, -0.34],
    gripHalfWidth: 0.017,
    foreHalfWidth: 0.021,
    rightWristDelta: [0.010, -0.018, 0.038],
    leftWristDelta: [-0.016, -0.022, 0.034],
    rightShoulder: [0.20, -0.23, 0.56],
    leftShoulder: [-0.26, -0.23, 0.48],
  },
  // smg_1.glb (MP5-A2, CC BY 4.0, length 0.62): grip z=+0.095 y=-0.032, handguard z=-0.115 y=+0.018, bore y=+0.062, sight y=+0.110
  viper: {
    rightGrip: [0.002, -0.030, 0.095],
    leftSupport: [-0.002, 0.018, -0.115],
    leftMode: 'under_forend',
    hipOffset: [0.21, -0.195, -0.44],
    hipRot: [0.01, 0.04, -0.015],
    adsOffset: [0, -0.106, -0.34],
    gripHalfWidth: 0.017,
    foreHalfWidth: 0.022,
    rightWristDelta: [0.010, -0.018, 0.036],
    leftWristDelta: [-0.016, -0.022, 0.034],
    rightShoulder: [0.20, -0.23, 0.48],
    leftShoulder: [-0.25, -0.23, 0.42],
  },
  // shotgun_1.glb (Remington 870, CC BY 4.0, length 0.84): grip z=+0.178 y=-0.036, wood pump z=-0.102 y=+0.008, bore y=+0.036, sight y=+0.066
  trencher: {
    rightGrip: [0.002, -0.036, 0.178],
    leftSupport: [-0.002, 0.008, -0.102],
    leftMode: 'under_forend',
    hipOffset: [0.215, -0.165, -0.44],
    hipRot: [0.01, 0.036, -0.015],
    adsOffset: [0, -0.064, -0.32],
    gripHalfWidth: 0.017,
    foreHalfWidth: 0.021,
    rightWristDelta: [0.010, -0.018, 0.038],
    leftWristDelta: [-0.016, -0.022, 0.034],
    rightShoulder: [0.20, -0.23, 0.54],
    leftShoulder: [-0.26, -0.23, 0.46],
  },
  // rifle_1.glb (AK-47, CC0, length 0.84): pistol grip z=+0.175 y=-0.044, wood handguard z=-0.125 y=+0.024, bore y=+0.056, sight y=+0.095
  valkyrie: {
    rightGrip: [0.002, -0.040, 0.175],
    leftSupport: [-0.002, 0.024, -0.125],
    leftMode: 'under_forend',
    hipOffset: [0.215, -0.190, -0.46],
    hipRot: [0.01, 0.038, -0.015],
    adsOffset: [0, -0.094, -0.33],
    gripHalfWidth: 0.018,
    foreHalfWidth: 0.024,
    rightWristDelta: [0.010, -0.018, 0.038],
    leftWristDelta: [-0.016, -0.022, 0.034],
    rightShoulder: [0.20, -0.24, 0.54],
    leftShoulder: [-0.27, -0.23, 0.46],
  },
  // smg_buzzsaw.glb (length 0.74, CC BY 4.0 drum-mag auto):
  // pistol grip z=+0.165 y=-0.042, drum z=+0.028..+0.080, vertical foregrip z=-0.112 y=-0.056, bore y=+0.032, sight y=+0.092
  buzzsaw: {
    rightGrip: [0.002, -0.038, 0.165],
    leftSupport: [-0.002, -0.052, -0.112],
    leftMode: 'mag_hold',
    hipOffset: [0.215, -0.172, -0.45],
    hipRot: [0.01, 0.038, -0.012],
    adsOffset: [0, -0.092, -0.35],
    gripHalfWidth: 0.017,
    foreHalfWidth: 0.017,
    rightWristDelta: [0.010, -0.018, 0.038],
    leftWristDelta: [-0.018, -0.020, 0.034],
    rightShoulder: [0.20, -0.23, 0.56],
    leftShoulder: [-0.26, -0.24, 0.44],
  },
  // shotgun_2.glb (PKP Pecheneg LMG, CC BY 4.0, length 0.94): grip z=+0.182 y=-0.030, forend z=-0.145 y=+0.026, bore y=+0.055, sight y=+0.105
  wraith: {
    rightGrip: [0.002, -0.028, 0.182],
    leftSupport: [-0.002, 0.026, -0.145],
    leftMode: 'under_forend',
    hipOffset: [0.23, -0.195, -0.48],
    hipRot: [0.012, 0.038, -0.016],
    adsOffset: [0, -0.104, -0.36],
    gripHalfWidth: 0.019,
    foreHalfWidth: 0.028,
    rightWristDelta: [0.010, -0.018, 0.038],
    leftWristDelta: [-0.016, -0.022, 0.034],
    rightShoulder: [0.21, -0.24, 0.56],
    leftShoulder: [-0.27, -0.23, 0.46],
  },
  // Procedural Solaris Ray-X
  solaris: {
    rightGrip: [0.004, -0.056, 0.008],
    leftSupport: [-0.004, -0.018, -0.175],
    leftMode: 'under_forend',
    hipOffset: [0.215, -0.192, -0.42],
    hipRot: [0.01, 0.04, -0.016],
    adsOffset: [0, -0.142, -0.32],
    gripHalfWidth: 0.026,
    foreHalfWidth: 0.042,
    rightWristDelta: [0.010, -0.016, 0.036],
    leftWristDelta: [-0.016, -0.020, 0.034],
    rightShoulder: [0.19, -0.23, 0.48],
    leftShoulder: [-0.26, -0.23, 0.42],
  },
  // Procedural Tesla-9 Volt
  volt: {
    rightGrip: [0.004, -0.058, 0.022],
    leftSupport: [-0.004, -0.030, -0.245],
    leftMode: 'under_forend',
    hipOffset: [0.22, -0.20, -0.44],
    hipRot: [0.01, 0.038, -0.016],
    adsOffset: [0, -0.144, -0.34],
    gripHalfWidth: 0.028,
    foreHalfWidth: 0.044,
    rightWristDelta: [0.010, -0.016, 0.036],
    leftWristDelta: [-0.016, -0.020, 0.034],
    rightShoulder: [0.20, -0.24, 0.50],
    leftShoulder: [-0.27, -0.24, 0.44],
  },
};

/**
 * Builds bespoke, articulated multi-part 3D first-person viewmodels for all 9 weapons.
 * Upgraded (Pack-a-Punch) weapons receive glowing circuit camo and bright emissive trim.
 */
export function buildWeaponModel(
  id: WeaponId,
  upgraded: boolean,
  papCamoTex: THREE.Texture,
  forShowcase = false,
  glowSpriteTex?: THREE.Texture
): BuiltWeaponModel {
  const def = WEAPONS[id];
  const root = new THREE.Group();

  const bodyMat = upgraded
    ? new THREE.MeshStandardMaterial({
        map: papCamoTex,
        emissive: new THREE.Color(def.papTracerColor),
        emissiveIntensity: 0.42,
        roughness: 0.25,
        metalness: 0.88,
      })
    : new THREE.MeshStandardMaterial({
        color: def.bodyColor,
        roughness: 0.42,
        metalness: 0.78,
      });

  const accentMat = new THREE.MeshStandardMaterial({
    color: upgraded ? def.papTracerColor : def.accentColor,
    emissive: upgraded ? new THREE.Color(def.papTracerColor) : new THREE.Color(0x000000),
    emissiveIntensity: upgraded ? 0.65 : 0,
    roughness: def.category === 'wonder' || upgraded ? 0.28 : 0.76,
    metalness: def.category === 'wonder' || upgraded ? 0.65 : 0.14,
  });

  const metalDark = new THREE.MeshStandardMaterial({ color: 0x16181c, roughness: 0.35, metalness: 0.85 });
  const armPack = getArmMaterialPack();
  const gloveMat = armPack.gloveMat;
  const glovePadMat = armPack.glovePadMat;
  const skinMat = armPack.skinMat;
  const sleeveMat = armPack.sleeveMat;
  const cuffMat = armPack.cuffMat;
  const tritiumMat = new THREE.MeshBasicMaterial({ color: upgraded ? def.papTracerColor : 0x4ade80 });

  const attachForearm = (
    palmPos: THREE.Vector3,
    wrist: THREE.Vector3,
    shoulder: THREE.Vector3,
    side: 'left' | 'right',
    radiusWrist = 0.032,
    radiusElbow = 0.056
  ): void => {
    const dir = new THREE.Vector3().subVectors(shoulder, wrist);
    const len = dir.length();
    if (len < 0.02) return;
    const norm = dir.clone().normalize();
    const up = new THREE.Vector3(0, 1, 0);
    const quat = new THREE.Quaternion().setFromUnitVectors(up, norm);

    // Tactical glove cuff + wrist Velcro strap with brass buckle linking palm cleanly to wrist
    const bridgeDir = new THREE.Vector3().subVectors(wrist, palmPos);
    const bridgeLen = Math.max(0.015, bridgeDir.length());
    const bridge = new THREE.Mesh(
      new THREE.CylinderGeometry(radiusWrist * 0.92, radiusWrist * 0.86, bridgeLen + 0.026, 12),
      gloveMat
    );
    bridge.position.addVectors(palmPos, wrist).multiplyScalar(0.5);
    bridge.quaternion.setFromUnitVectors(up, bridgeDir.normalize());
    root.add(bridge);

    const velcroStrap = new THREE.Mesh(
      new THREE.CylinderGeometry(radiusWrist * 0.99, radiusWrist * 0.97, 0.014, 12),
      armPack.glovePadMat
    );
    velcroStrap.position.copy(wrist).addScaledVector(norm, -0.004);
    velcroStrap.quaternion.copy(quat);
    root.add(velcroStrap);

    // Exposed battle-scarred bare forearm (visible lacerations, veins, grime & dried blood)
    const bareLen = 0.072;
    const skinForearm = new THREE.Mesh(
      new THREE.CylinderGeometry(radiusWrist * 1.05, radiusWrist * 0.92, bareLen, 14),
      skinMat
    );
    skinForearm.position.copy(wrist).addScaledVector(norm, bareLen * 0.5 - 0.004);
    skinForearm.quaternion.copy(quat);
    root.add(skinForearm);

    // Left arm: matte gunmetal military field watch with glowing tritium dial & olive NATO strap
    if (side === 'left') {
      const watchPos = wrist.clone().addScaledVector(norm, 0.022);
      const strap = new THREE.Mesh(
        new THREE.CylinderGeometry(radiusWrist * 1.08, radiusWrist * 1.06, 0.017, 14),
        armPack.strapMat
      );
      strap.position.copy(watchPos);
      strap.quaternion.copy(quat);
      root.add(strap);

      const caseGroup = new THREE.Group();
      caseGroup.position.copy(watchPos);
      caseGroup.quaternion.copy(quat);
      const watchCase = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0175, 0.018, 0.011, 16),
        armPack.watchMetalMat
      );
      watchCase.rotation.z = Math.PI / 2;
      watchCase.position.set(-radiusWrist * 1.04, 0.002, 0.004);
      caseGroup.add(watchCase);
      const watchFace = new THREE.Mesh(new THREE.CircleGeometry(0.0145, 16), armPack.watchDialMat);
      watchFace.rotation.y = -Math.PI / 2;
      watchFace.position.set(-radiusWrist * 1.04 - 0.0062, 0.002, 0.004);
      caseGroup.add(watchFace);
      const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.005, 8), armPack.brassMat);
      crown.position.set(-radiusWrist * 1.04, 0.018, 0.004);
      caseGroup.add(crown);
      root.add(caseGroup);
    } else {
      // Right arm: blood-soaked combat field bandage wrapped tightly around the scarred forearm
      const bandPos = wrist.clone().addScaledVector(norm, 0.040);
      const bandage = new THREE.Mesh(
        new THREE.CylinderGeometry(radiusWrist * 1.12, radiusWrist * 1.04, 0.044, 14),
        armPack.bandageMat
      );
      bandage.position.copy(bandPos);
      bandage.quaternion.copy(quat);
      root.add(bandage);

      // Slight overlapping angled gauze strip for authentic wrapped silhouette
      const bandWrap = new THREE.Mesh(
        new THREE.CylinderGeometry(radiusWrist * 1.14, radiusWrist * 1.11, 0.016, 14),
        armPack.bandageMat
      );
      bandWrap.position.copy(wrist).addScaledVector(norm, 0.026);
      bandWrap.quaternion.copy(quat);
      bandWrap.rotateZ(0.08);
      root.add(bandWrap);
    }

    // Thick rolled ripstop field-jacket cuff + brass snap button
    const cuffStart = 0.068;
    const cuff = new THREE.Mesh(
      new THREE.CylinderGeometry(radiusWrist * 1.24, radiusWrist * 1.16, 0.040, 14),
      cuffMat
    );
    cuff.position.copy(wrist).addScaledVector(norm, cuffStart + 0.012);
    cuff.quaternion.copy(quat);
    root.add(cuff);

    const cuffLip = new THREE.Mesh(
      new THREE.TorusGeometry(radiusWrist * 1.14, 0.007, 8, 16),
      cuffMat
    );
    cuffLip.position.copy(wrist).addScaledVector(norm, cuffStart - 0.006);
    cuffLip.quaternion.copy(quat);
    cuffLip.rotateX(Math.PI / 2);
    root.add(cuffLip);

    const snap = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 0.006, 8), armPack.brassMat);
    snap.position.copy(wrist).addScaledVector(norm, cuffStart + 0.012).add(new THREE.Vector3(side === 'right' ? radiusWrist * 1.2 : -radiusWrist * 1.2, 0.008, 0));
    snap.quaternion.copy(quat);
    snap.rotateZ(Math.PI / 2);
    root.add(snap);

    // Tapered battle-worn olive ripstop sleeve receding from rolled cuff to shoulder anchor
    const sleeveLen = Math.max(0.08, len - cuffStart);
    const sleeveMid = wrist.clone().addScaledVector(norm, cuffStart + sleeveLen * 0.5 + 0.012);
    const sleeve = new THREE.Mesh(
      new THREE.CylinderGeometry(radiusElbow, radiusWrist * 1.18, sleeveLen, 14),
      sleeveMat
    );
    sleeve.position.copy(sleeveMid);
    sleeve.quaternion.copy(quat);
    root.add(sleeve);

    // Subtle mid-forearm webbing band / reinforced pad strap
    const padBand = new THREE.Mesh(
      new THREE.CylinderGeometry(
        THREE.MathUtils.lerp(radiusWrist * 1.18, radiusElbow, 0.44) + 0.003,
        THREE.MathUtils.lerp(radiusWrist * 1.18, radiusElbow, 0.36) + 0.003,
        0.032,
        14
      ),
      armPack.strapMat
    );
    padBand.position.copy(wrist).addScaledVector(norm, cuffStart + sleeveLen * 0.4);
    padBand.quaternion.copy(quat);
    root.add(padBand);
  };

  const addFinger = (x: number, y: number, z: number, len: number, r: number, rx: number, ry: number, rz: number): void => {
    const seg = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 4, 8), gloveMat);
    seg.position.set(x, y, z);
    seg.rotation.set(rx, ry, rz);
    root.add(seg);
  };

  const addWeaponHands = (spec: WeaponHoldSpec): void => {
    if (forShowcase) return;
    const [gx, gy, gz] = spec.rightGrip;
    const [lx, ly, lz] = spec.leftSupport;
    const gw = spec.gripHalfWidth ?? 0.022;
    const fw = spec.foreHalfWidth ?? 0.026;
    const rwDelta = spec.rightWristDelta ?? [0.010, -0.018, 0.036];
    const lwDelta = spec.leftWristDelta ?? [-0.016, -0.022, 0.034];
    const rShoulder = new THREE.Vector3(...(spec.rightShoulder ?? [0.20, -0.23, 0.52]));
    const lShoulder = new THREE.Vector3(...(spec.leftShoulder ?? [-0.26, -0.23, 0.46]));

    // === RIGHT (FIRING) HAND ===
    const rWrist = new THREE.Vector3(gx + rwDelta[0], gy + rwDelta[1], gz + rwDelta[2]);
    // Contoured palm hugging the right/back side of the pistol grip
    const rPalmPos = new THREE.Vector3(gx + gw * 0.68, gy - 0.002, gz + 0.012);
    const rPalm = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.036, 6, 10), gloveMat);
    rPalm.position.copy(rPalmPos);
    rPalm.scale.set(0.8, 1.0, 1.18);
    rPalm.rotation.set(0.28, -0.14, 0.1);
    root.add(rPalm);
    // Reinforced dark knuckle armor plate
    const rKnuckle = new THREE.Mesh(new THREE.CapsuleGeometry(0.009, 0.036, 4, 8), glovePadMat);
    rKnuckle.position.set(gx + gw * 0.96, gy + 0.002, gz - 0.006);
    rKnuckle.rotation.set(0.28, -0.1, 0.05);
    root.add(rKnuckle);
    // Three lower curled fingers wrapping around the front of the grip
    for (let i = 0; i < 3; i++) {
      const fy = gy - 0.008 - i * 0.0155;
      addFinger(gx + 0.002, fy, gz - 0.018 + i * 0.003, 0.034, 0.0074, 0.12, 0.05, Math.PI / 2);
    }
    // Trigger finger resting straight along the frame/guard
    addFinger(gx + gw * 0.72, gy + 0.020, gz - 0.026, 0.032, 0.0068, Math.PI / 2 - 0.12, 0.08, 0);
    // Thumb wrapped over the left side of the grip tang
    addFinger(gx - gw * 0.72, gy + 0.012, gz + 0.004, 0.028, 0.008, Math.PI / 2 + 0.18, -0.25, 0);
    // Wrist joint bridging palm cleanly into forearm
    const rJoint = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 8), gloveMat);
    rJoint.position.copy(rWrist);
    root.add(rJoint);
    attachForearm(rPalmPos, rWrist, rShoulder, 'right', 0.032, 0.056);

    // === LEFT (SUPPORT) HAND ===
    const lWrist = new THREE.Vector3(lx + lwDelta[0], ly + lwDelta[1], lz + lwDelta[2]);
    let lPalmPos: THREE.Vector3;
    if (spec.leftMode === 'cup_pistol') {
      // Modern two-handed Weaver/thumbs-forward pistol grip cupping the firing hand from the left
      lPalmPos = new THREE.Vector3(lx - gw * 0.62, ly + 0.006, lz + 0.004);
      const lPalm = new THREE.Mesh(new THREE.CapsuleGeometry(0.021, 0.034, 6, 10), gloveMat);
      lPalm.position.copy(lPalmPos);
      lPalm.scale.set(0.78, 1.0, 1.15);
      lPalm.rotation.set(0.32, 0.2, -0.14);
      root.add(lPalm);
      // Support fingers layered forward around the right hand's knuckles
      for (let i = 0; i < 3; i++) {
        const fy = ly + 0.004 - i * 0.014;
        addFinger(lx + 0.006, fy, lz - 0.024 + i * 0.003, 0.034, 0.007, 0.15, -0.06, Math.PI / 2);
      }
      // Support thumb riding forward along the lower slide rail
      addFinger(lx - gw * 0.78, ly + 0.026, lz - 0.038, 0.042, 0.0076, Math.PI / 2 - 0.06, 0.14, 0);
    } else if (spec.leftMode === 'mag_hold') {
      // Classic SMG magwell/upper-shroud hold
      lPalmPos = new THREE.Vector3(lx - fw * 0.78, ly - 0.004, lz + 0.006);
      const lPalm = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.034, 6, 10), gloveMat);
      lPalm.position.copy(lPalmPos);
      lPalm.scale.set(0.8, 1.0, 1.12);
      lPalm.rotation.set(0.18, 0.28, -0.2);
      root.add(lPalm);
      for (let i = 0; i < 3; i++) {
        addFinger(lx + 0.002, ly - 0.012 - i * 0.014, lz - 0.012, 0.032, 0.0074, 0.1, 0.08, Math.PI / 2);
      }
      addFinger(lx - fw * 0.85, ly + 0.022, lz - 0.018, 0.032, 0.0078, Math.PI / 2, -0.18, 0);
    } else {
      // Under-forend cradle grip (cupping beneath handguard / pump / rifle stock)
      lPalmPos = new THREE.Vector3(lx - fw * 0.35, ly - 0.014, lz + 0.006);
      const lPalm = new THREE.Mesh(new THREE.CapsuleGeometry(0.023, 0.036, 6, 10), gloveMat);
      lPalm.position.copy(lPalmPos);
      lPalm.scale.set(1.18, 0.72, 1.15);
      lPalm.rotation.set(0.1, 0.18, 0.32);
      root.add(lPalm);
      // Four fingers curling UP the right side of the forend
      for (let i = 0; i < 4; i++) {
        const fz = lz - 0.024 + i * 0.0155;
        addFinger(lx + fw * 0.78, ly + 0.004, fz, 0.028, 0.007, 0.08, 0, -0.16);
      }
      // Thumb curving UP along the left side of the forend
      addFinger(lx - fw * 0.82, ly + 0.016, lz - 0.022, 0.038, 0.0078, Math.PI / 2 - 0.22, -0.15, 0);
    }
    const lJoint = new THREE.Mesh(new THREE.SphereGeometry(0.027, 10, 8), gloveMat);
    lJoint.position.copy(lWrist);
    root.add(lJoint);
    attachForearm(lPalmPos, lWrist, lShoulder, 'left', 0.031, 0.056);
  };

  const addRifleHands = (gripZ = -0.02, foreZ = -0.28): void => {
    addWeaponHands({
      rightGrip: [0.004, -0.045, gripZ],
      leftSupport: [-0.004, -0.018, foreZ],
      leftMode: 'under_forend',
      hipOffset: [0.23, -0.2, -0.46],
      hipRot: [0.015, 0.045, -0.018],
      adsOffset: [0, -0.088, -0.32],
    });
  };

  const box = (w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number): THREE.Mesh => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    root.add(m);
    return m;
  };

  const cyl = (
    rt: number,
    rb: number,
    len: number,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    rx = Math.PI / 2
  ): THREE.Mesh => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, len, 10), mat);
    m.position.set(x, y, z);
    m.rotation.x = rx;
    root.add(m);
    return m;
  };

  const holdSpec = GLB_HOLD_SPECS[id];
  let magMesh: THREE.Object3D | undefined;
  let muzzleZ = -0.58;
  let muzzleY = 0.04;
  let hipOffset = new THREE.Vector3(...holdSpec.hipOffset);
  let adsOffset = new THREE.Vector3(...holdSpec.adsOffset);
  const hipRot = new THREE.Euler(...holdSpec.hipRot);
  const adsRot = new THREE.Euler(0, 0, 0);

  // Prefer REAL sculpted CC0 `.glb` weapon models for ballistic guns!
  const glbWeapon = assetLibrary.ready
    ? assetLibrary.cloneWeapon(id, upgraded, papCamoTex, def.papTracerColor)
    : null;
  if (glbWeapon) {
    root.add(glbWeapon.scene);
    muzzleZ = glbWeapon.muzzleZ;
    muzzleY = glbWeapon.muzzleY;
    addWeaponHands(holdSpec);
    const muzzlePoint = new THREE.Object3D();
    muzzlePoint.position.set(0, muzzleY, muzzleZ);
    root.add(muzzlePoint);

    let flashMesh: THREE.Object3D;
    if (glowSpriteTex && !forShowcase) {
      const sp = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: glowSpriteTex,
          color: upgraded ? def.papTracerColor : def.muzzleColor,
          transparent: true,
          opacity: 0.92,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      );
      sp.position.set(0, muzzleY, muzzleZ - 0.04);
      sp.scale.setScalar(0.28);
      flashMesh = sp;
    } else {
      flashMesh = new THREE.Mesh(
        new THREE.SphereGeometry(forShowcase ? 0.001 : 0.08, 8, 8),
        new THREE.MeshBasicMaterial({ color: upgraded ? def.papTracerColor : def.muzzleColor })
      );
      flashMesh.position.set(0, muzzleY, muzzleZ - 0.04);
    }
    flashMesh.visible = false;
    root.add(flashMesh);
    if (forShowcase) root.scale.setScalar(1.35);
    return { root, muzzlePoint, flashMesh, adsOffset, hipOffset, adsRot, hipRot };
  }

  if (id === 'ironhand') {
    // Classic M1911 heavy steel pistol with brushed slide, tritium sights, trigger guard & gloved hand
    const brushedSteel = new THREE.MeshStandardMaterial({ color: 0x6b7280, roughness: 0.28, metalness: 0.88 });
    const tritium = new THREE.MeshBasicMaterial({ color: 0x4ade80 });

    box(0.046, 0.052, 0.27, upgraded ? bodyMat : brushedSteel, 0, 0.042, -0.11); // slide
    box(0.048, 0.018, 0.06, metalDark, 0, 0.056, -0.02); // serrations
    box(0.041, 0.028, 0.25, metalDark, 0, 0.008, -0.105); // lower frame
    box(0.012, 0.028, 0.055, metalDark, 0, -0.022, -0.11); // trigger guard
    const grip = box(0.044, 0.135, 0.06, accentMat, 0, -0.06, -0.008);
    grip.rotation.x = 0.22;
    magMesh = grip;
    cyl(0.011, 0.011, 0.075, brushedSteel, 0, 0.042, -0.255); // barrel tip
    // Glowing green tritium night sights (front + twin rear dots!)
    box(0.009, 0.015, 0.014, metalDark, 0, 0.073, -0.225);
    box(0.006, 0.006, 0.006, tritium, 0, 0.077, -0.219);
    box(0.006, 0.006, 0.006, tritium, -0.014, 0.074, 0.008);
    box(0.006, 0.006, 0.006, tritium, 0.014, 0.074, 0.008);
    // Hammer
    box(0.012, 0.022, 0.026, brushedSteel, 0, 0.062, 0.028).rotation.x = -0.35;
    addWeaponHands({
      rightGrip: [0.004, -0.06, -0.008],
      leftSupport: [-0.012, -0.072, -0.024],
      leftMode: 'cup_pistol',
      hipOffset: [0.21, -0.2, -0.38],
      hipRot: [0.02, 0.055, -0.02],
      adsOffset: [0, -0.078, -0.28],
      gripHalfWidth: 0.022,
    });
    muzzleZ = -0.33;
    muzzleY = 0.042;
    hipOffset = new THREE.Vector3(0.21, -0.2, -0.38);
    adsOffset = new THREE.Vector3(0, -0.078, -0.28);
  } else if (id === 'stahl') {
    // Bolt-action Karabiner 98k rifle
    box(0.052, 0.065, 0.44, accentMat, 0, -0.02, 0.04); // wood stock
    box(0.048, 0.052, 0.36, bodyMat, 0, 0.03, -0.14);
    cyl(0.014, 0.016, 0.56, metalDark, 0, 0.042, -0.52);
    box(0.012, 0.026, 0.016, metalDark, 0, 0.068, -0.78);
    // Bolt handle
    cyl(0.008, 0.008, 0.07, metalDark, 0.045, 0.045, -0.04, 0).rotation.z = Math.PI / 2;
    box(0.008, 0.008, 0.008, tritiumMat, 0, 0.082, -0.77);
    addRifleHands(-0.02, -0.32);
    muzzleZ = -0.84;
    muzzleY = 0.042;
    hipOffset = new THREE.Vector3(0.24, -0.21, -0.44);
    adsOffset = new THREE.Vector3(0, -0.072, -0.28);
  } else if (id === 'viper') {
    // MP-40 SMG with folding stock & stick mag
    box(0.056, 0.065, 0.42, bodyMat, 0, 0.03, -0.16);
    cyl(0.017, 0.017, 0.28, metalDark, 0, 0.035, -0.46);
    magMesh = box(0.026, 0.24, 0.038, metalDark, 0, -0.11, -0.22);
    box(0.042, 0.12, 0.05, accentMat, 0, -0.055, -0.02).rotation.x = 0.18;
    box(0.012, 0.025, 0.02, accentMat, 0, 0.074, -0.34);
    box(0.007, 0.007, 0.007, tritiumMat, 0, 0.086, -0.34);
    addRifleHands(-0.02, -0.24);
    muzzleZ = -0.62;
    muzzleY = 0.035;
    hipOffset = new THREE.Vector3(0.22, -0.21, -0.42);
    adsOffset = new THREE.Vector3(0, -0.082, -0.3);
  } else if (id === 'trencher') {
    // M1897 pump-action trench shotgun
    box(0.064, 0.074, 0.34, bodyMat, 0, 0.03, -0.1);
    cyl(0.022, 0.023, 0.48, metalDark, 0, 0.045, -0.45);
    cyl(0.017, 0.017, 0.4, metalDark, 0, 0.008, -0.42); // tube mag
    const pump = cyl(0.028, 0.028, 0.16, accentMat, 0, 0.008, -0.36);
    magMesh = pump;
    box(0.056, 0.1, 0.26, accentMat, 0, -0.025, 0.14);
    box(0.009, 0.009, 0.009, tritiumMat, 0, 0.072, -0.66);
    addRifleHands(0.02, -0.36);
    muzzleZ = -0.72;
    muzzleY = 0.045;
    hipOffset = new THREE.Vector3(0.24, -0.22, -0.42);
    adsOffset = new THREE.Vector3(0, -0.082, -0.32);
  } else if (id === 'valkyrie') {
    // STG-44 Assault Rifle with curved mag
    box(0.06, 0.078, 0.42, bodyMat, 0, 0.03, -0.16);
    cyl(0.016, 0.018, 0.32, metalDark, 0, 0.038, -0.48);
    box(0.048, 0.085, 0.24, accentMat, 0, 0.0, 0.16);
    const mag = box(0.032, 0.2, 0.062, metalDark, 0, -0.1, -0.22);
    mag.rotation.x = -0.24;
    magMesh = mag;
    box(0.012, 0.042, 0.02, metalDark, 0, 0.082, -0.52);
    box(0.007, 0.007, 0.007, tritiumMat, 0, 0.102, -0.52);
    addRifleHands(-0.02, -0.32);
    muzzleZ = -0.66;
    muzzleY = 0.038;
    hipOffset = new THREE.Vector3(0.24, -0.21, -0.45);
    adsOffset = new THREE.Vector3(0, -0.085, -0.31);
  } else if (id === 'buzzsaw') {
    // PPSh-41 with iconic drum magazine
    box(0.058, 0.064, 0.48, accentMat, 0, 0.015, -0.06);
    cyl(0.028, 0.028, 0.36, bodyMat, 0, 0.042, -0.32); // perforated shroud
    const drum = cyl(0.078, 0.078, 0.058, metalDark, 0, -0.055, -0.22, Math.PI / 2);
    magMesh = drum;
    box(0.012, 0.02, 0.02, metalDark, 0, 0.078, -0.48);
    box(0.007, 0.007, 0.007, tritiumMat, 0, 0.09, -0.48);
    addRifleHands(0.02, -0.28);
    muzzleZ = -0.54;
    muzzleY = 0.042;
    hipOffset = new THREE.Vector3(0.24, -0.22, -0.44);
    adsOffset = new THREE.Vector3(0, -0.084, -0.3);
  } else if (id === 'wraith') {
    // Heavy MG-42 belt-fed LMG
    box(0.082, 0.095, 0.56, bodyMat, 0, 0.03, -0.16);
    cyl(0.022, 0.026, 0.48, metalDark, 0, 0.04, -0.62);
    const drum = cyl(0.088, 0.088, 0.09, accentMat, -0.1, -0.04, -0.18, 0);
    drum.rotation.z = Math.PI / 2;
    magMesh = drum;
    box(0.065, 0.1, 0.24, accentMat, 0, 0.0, 0.18);
    box(0.008, 0.008, 0.008, tritiumMat, 0, 0.09, -0.56);
    addRifleHands(0.02, -0.34);
    muzzleZ = -0.88;
    muzzleY = 0.04;
    hipOffset = new THREE.Vector3(0.27, -0.24, -0.48);
    adsOffset = new THREE.Vector3(0, -0.098, -0.34);
  } else if (id === 'solaris') {
    // Wonder Weapon: Solaris Ray-X retro-futurist plasma cannon
    const glowMat = new THREE.MeshStandardMaterial({
      color: upgraded ? 0xff2e54 : 0x10b981,
      emissive: upgraded ? 0xff2e54 : 0x10b981,
      emissiveIntensity: 2.2,
      roughness: 0.15,
    });
    cyl(0.048, 0.06, 0.34, bodyMat, 0, 0.03, -0.14);
    // Glowing cooling rings
    for (let i = 0; i < 4; i++) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.042 + i * 0.004, 0.009, 8, 18), glowMat);
      ring.position.set(0, 0.03, -0.24 - i * 0.075);
      root.add(ring);
    }
    cyl(0.022, 0.032, 0.22, metalDark, 0, 0.03, -0.48);
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.042, 12, 12), glowMat);
    core.position.set(0, 0.095, -0.12);
    root.add(core);
    magMesh = core;
    box(0.048, 0.12, 0.065, accentMat, 0, -0.06, 0.0).rotation.x = 0.22;
    addWeaponHands(holdSpec);
    muzzleZ = -0.62;
    muzzleY = 0.03;
    hipOffset = new THREE.Vector3(...holdSpec.hipOffset);
    adsOffset = new THREE.Vector3(...holdSpec.adsOffset);
  } else {
    // Wonder Weapon: TESLA-9 VOLT Chain-Lightning Rifle
    const arcMat = new THREE.MeshStandardMaterial({
      color: upgraded ? 0xc084fc : 0x38bdf8,
      emissive: upgraded ? 0xa855f7 : 0x0ea5e9,
      emissiveIntensity: 2.6,
      roughness: 0.12,
    });
    box(0.088, 0.09, 0.48, bodyMat, 0, 0.02, -0.18);
    // Real pistol grip & lower rubberized foregrip pad so hands sit on solid geometry
    box(0.048, 0.125, 0.062, metalDark, 0, -0.066, 0.02).rotation.x = 0.22;
    box(0.072, 0.028, 0.15, accentMat, 0, -0.034, -0.245);
    // 3 glowing glass vacuum bulbs on top
    for (let i = 0; i < 3; i++) {
      const bulb = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.085, 10), arcMat);
      bulb.position.set(0, 0.1, -0.08 - i * 0.11);
      root.add(bulb);
    }
    // Twin copper emitter prongs
    cyl(0.012, 0.016, 0.34, arcMat, -0.035, 0.035, -0.52);
    cyl(0.012, 0.016, 0.34, arcMat, 0.035, 0.035, -0.52);
    const coil = new THREE.Mesh(new THREE.TorusGeometry(0.056, 0.012, 8, 18), arcMat);
    coil.position.set(0, 0.035, -0.48);
    root.add(coil);
    magMesh = coil;
    addWeaponHands(holdSpec);
    muzzleZ = -0.7;
    muzzleY = 0.035;
    hipOffset = new THREE.Vector3(...holdSpec.hipOffset);
    adsOffset = new THREE.Vector3(...holdSpec.adsOffset);
  }

  const muzzlePoint = new THREE.Object3D();
  muzzlePoint.position.set(0, muzzleY, muzzleZ);
  root.add(muzzlePoint);

  let flashMesh: THREE.Object3D;
  if (glowSpriteTex && !forShowcase) {
    const sm = new THREE.SpriteMaterial({
      map: glowSpriteTex,
      color: upgraded ? def.papTracerColor : def.muzzleColor,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const sp = new THREE.Sprite(sm);
    sp.position.set(0, muzzleY, muzzleZ - 0.04);
    sp.scale.setScalar(0.28);
    flashMesh = sp;
  } else {
    const flashMat = new THREE.MeshBasicMaterial({
      color: upgraded ? def.papTracerColor : def.muzzleColor,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    flashMesh = new THREE.Mesh(new THREE.SphereGeometry(forShowcase ? 0.001 : 0.085, 8, 8), flashMat);
    flashMesh.position.set(0, muzzleY, muzzleZ - 0.04);
  }
  flashMesh.visible = false;
  root.add(flashMesh);

  if (forShowcase) {
    root.scale.setScalar(1.35);
  }

  return { root, muzzlePoint, flashMesh, magMesh, adsOffset, hipOffset, adsRot, hipRot };
}
