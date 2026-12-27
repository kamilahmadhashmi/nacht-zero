import * as THREE from 'three';

/**
 * Procedural 3D lightning storm & silhouette-flash controller
 * (inspired by `sctlcd/threejs-lightning-storm`).
 *
 * Designed specifically for NACHT ZERO's slate fog & Round-5 3× dark fog:
 * - Double-strike flicker envelope exposes approaching zombie silhouettes
 *   for ~220 ms before plunging the world back into darkness.
 * - Uses a single recycled BufferGeometry bolt mesh (zero GC allocations).
 * - Reports strike distance ratio so `AudioEngine.playThunder()` fires
 *   with a realistic speed-of-sound delay.
 */
export class LightningSystem {
  private readonly scene: THREE.Scene;
  private readonly group = new THREE.Group();
  private readonly boltGeo: THREE.BufferGeometry;
  private readonly boltMat: THREE.LineBasicMaterial;
  private readonly boltLine: THREE.Line;
  private readonly haloGeo: THREE.PlaneGeometry;
  private readonly haloMat: THREE.MeshBasicMaterial;
  private readonly haloMesh: THREE.Mesh;
  private readonly flashLight: THREE.DirectionalLight;

  private readonly maxSegs = 14;
  private readonly positions: Float32Array;
  private nextStrikeIn = 9.0;
  private strikeElapsed = -1;
  private strikeDuration = 0.42;
  private strikePeak = 1.0;
  private currentIntensity = 0;
  private pendingThunderAt = -1;
  private pendingThunderDist = 0.5;
  private elapsedTime = 0;
  private onThunder: ((distRatio: number) => void) | null = null;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.positions = new Float32Array((this.maxSegs + 1) * 3);
    this.boltGeo = new THREE.BufferGeometry();
    this.boltGeo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    this.boltMat = new THREE.LineBasicMaterial({
      color: 0xdbeeff,
      transparent: true,
      opacity: 0,
      fog: false,
      depthWrite: false,
    });
    this.boltLine = new THREE.Line(this.boltGeo, this.boltMat);
    this.boltLine.frustumCulled = false;

    this.haloGeo = new THREE.PlaneGeometry(24, 28);
    this.haloMat = new THREE.MeshBasicMaterial({
      color: 0x7cb6ff,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
      side: THREE.DoubleSide,
    });
    this.haloMesh = new THREE.Mesh(this.haloGeo, this.haloMat);

    this.group.add(this.haloMesh);
    this.group.add(this.boltLine);
    this.group.visible = false;
    this.scene.add(this.group);

    this.flashLight = new THREE.DirectionalLight(0xc2dcff, 0);
    this.flashLight.position.set(18, 30, -24);
    this.flashLight.castShadow = false; // Zero shadow-map overhead!
    this.scene.add(this.flashLight);
  }

  public setThunderCallback(cb: ((distRatio: number) => void) | null): void {
    this.onThunder = cb;
  }

  public reset(initialDelay = 7.5): void {
    this.strikeElapsed = -1;
    this.currentIntensity = 0;
    this.pendingThunderAt = -1;
    this.nextStrikeIn = initialDelay;
    this.group.visible = false;
    this.flashLight.intensity = 0;
    this.boltMat.opacity = 0;
    this.haloMat.opacity = 0;
  }

  /**
   * Triggers an immediate cinematic double-strike lightning bolt.
   * Useful for Round-5 dark-fog transitions or storm peaks.
   */
  public triggerStrike(distRatio = 0.25 + Math.random() * 0.65, peak = 1.0): void {
    const angle = Math.random() * Math.PI * 2;
    const radius = 34 + distRatio * 28;
    const startX = Math.cos(angle) * radius;
    const startZ = Math.sin(angle) * radius;
    const topY = 26 + Math.random() * 10;
    const botY = 0;

    let cx = startX;
    let cz = startZ;
    for (let i = 0; i <= this.maxSegs; i++) {
      const t = i / this.maxSegs;
      const y = THREE.MathUtils.lerp(topY, botY, t);
      if (i > 0 && i < this.maxSegs) {
        cx += (Math.random() - 0.5) * 3.8;
        cz += (Math.random() - 0.5) * 3.8;
      }
      this.positions[i * 3] = cx;
      this.positions[i * 3 + 1] = y;
      this.positions[i * 3 + 2] = cz;
    }
    (this.boltGeo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;

    this.haloMesh.position.set(startX, topY * 0.52, startZ);
    this.haloMesh.lookAt(0, topY * 0.52, 0);
    this.flashLight.position.set(startX * 0.6, topY, startZ * 0.6);

    this.strikeElapsed = 0;
    this.strikeDuration = 0.36 + Math.random() * 0.18;
    this.strikePeak = peak;
    this.group.visible = true;

    // Realistic speed-of-sound delay before thunder rolls in
    this.pendingThunderDist = distRatio;
    this.pendingThunderAt = this.elapsedTime + 0.35 + distRatio * 1.15;
  }

  public update(dt: number, fogBlend: number, reducedMotion: boolean, active: boolean): number {
    this.elapsedTime += dt;

    if (this.pendingThunderAt >= 0 && this.elapsedTime >= this.pendingThunderAt) {
      const d = this.pendingThunderDist;
      this.pendingThunderAt = -1;
      this.onThunder?.(d);
    }

    if (active) {
      this.nextStrikeIn -= dt;
      if (this.nextStrikeIn <= 0 && this.strikeElapsed < 0) {
        // Frequent, oppressive storm flashes during Round-5 3× fog; occasional outside
        const minGap = THREE.MathUtils.lerp(18, 5.5, fogBlend);
        const span = THREE.MathUtils.lerp(14, 7.5, fogBlend);
        this.nextStrikeIn = minGap + Math.random() * span;
        this.triggerStrike(
          fogBlend > 0.5 ? 0.18 + Math.random() * 0.45 : 0.45 + Math.random() * 0.45,
          reducedMotion ? 0.42 : THREE.MathUtils.lerp(0.62, 1.0, fogBlend)
        );
      }
    }

    if (this.strikeElapsed >= 0) {
      this.strikeElapsed += dt;
      const t = this.strikeElapsed / this.strikeDuration;
      if (t >= 1) {
        this.strikeElapsed = -1;
        this.currentIntensity = 0;
        this.group.visible = false;
        this.boltMat.opacity = 0;
        this.haloMat.opacity = 0;
        this.flashLight.intensity = 0;
      } else {
        // Crisp double-strike envelope (sharp main bolt + weaker re-strike + fade)
        let env = 0;
        if (reducedMotion) {
          env = Math.sin(t * Math.PI) * 0.55;
        } else if (t < 0.16) {
          env = 1.0 - t * 2.2;
        } else if (t < 0.28) {
          env = 0.18;
        } else if (t < 0.44) {
          env = 0.88 - (t - 0.28) * 3.8;
        } else {
          env = Math.max(0, (1 - t) * 0.48);
        }
        this.currentIntensity = env * this.strikePeak;
        this.boltMat.opacity = Math.min(1, this.currentIntensity * 1.15);
        this.haloMat.opacity = Math.min(0.45, this.currentIntensity * 0.36);
        this.flashLight.intensity = this.currentIntensity * THREE.MathUtils.lerp(2.2, 3.6, fogBlend);
      }
    }

    return this.currentIntensity;
  }

  public dispose(): void {
    this.scene.remove(this.group);
    this.scene.remove(this.flashLight);
    this.boltGeo.dispose();
    this.boltMat.dispose();
    this.haloGeo.dispose();
    this.haloMat.dispose();
  }
}
