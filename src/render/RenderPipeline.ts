import {
  BlendFunction,
  BloomEffect,
  EffectComposer,
  EffectPass,
  NoiseEffect,
  RenderPass,
  ToneMappingEffect,
  ToneMappingMode,
  VignetteEffect,
} from 'postprocessing';
import * as THREE from 'three';
import type { GraphicsQuality } from '../game/types';

/**
 * Merged single-pass WebGL2 post-processing pipeline built on `pmndrs/postprocessing`
 * plus procedural PMREM bunker environment lighting for realistic metallic speculars.
 * Dynamically scales across Low (bypass), Medium (Bloom), and High (Bloom + Vignette + Grain).
 */
export class RenderPipeline {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.Camera;
  private composer: EffectComposer | null = null;
  private bloom: BloomEffect | null = null;
  private vignette: VignetteEffect | null = null;
  private noise: NoiseEffect | null = null;
  private envRT: THREE.WebGLRenderTarget | null = null;
  private quality: GraphicsQuality = 'high';

  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, quality: GraphicsQuality) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.quality = quality;
    this.setupEnvironmentMap();
    this.configure(quality);
  }

  /**
   * Builds a procedural dark-bunker night reflection cubemap via PMREMGenerator
   * so gun steel, brass casings, blast doors, and Pack-a-Punch surfaces gleam naturally
   * without any external HDRI network fetch.
   */
  private setupEnvironmentMap(): void {
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    pmrem.compileEquirectangularShader();

    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0x0c1118);

    // Warm overhead bunker sodium strip
    const topStrip = new THREE.Mesh(
      new THREE.PlaneGeometry(10, 3),
      new THREE.MeshBasicMaterial({ color: 0xffc682, side: THREE.DoubleSide })
    );
    topStrip.position.set(0, 5, 0);
    topStrip.rotation.x = Math.PI / 2;
    envScene.add(topStrip);

    // Cold moonlight horizon window strip
    const moonStrip = new THREE.Mesh(
      new THREE.PlaneGeometry(12, 4),
      new THREE.MeshBasicMaterial({ color: 0x5d8fc7, side: THREE.DoubleSide })
    );
    moonStrip.position.set(0, 1.5, -8);
    envScene.add(moonStrip);

    // Subtle warm bounce floor
    const floorStrip = new THREE.Mesh(
      new THREE.PlaneGeometry(12, 12),
      new THREE.MeshBasicMaterial({ color: 0x2a241d, side: THREE.DoubleSide })
    );
    floorStrip.position.set(0, -4, 0);
    floorStrip.rotation.x = -Math.PI / 2;
    envScene.add(floorStrip);

    this.envRT = pmrem.fromScene(envScene, 0.04);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = 0.55;
    pmrem.dispose();
  }

  public configure(quality: GraphicsQuality): void {
    this.quality = quality;
    this.disposeComposer();

    if (quality === 'low') {
      // Fast direct forward rendering for low-end GPUs
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.22;
      return;
    }

    // Let EffectComposer own tone mapping via ToneMappingEffect to avoid double tone-mapping
    this.renderer.toneMapping = THREE.NoToneMapping;

    const composer = new EffectComposer(this.renderer, {
      frameBufferType: THREE.HalfFloatType,
      multisampling: quality === 'high' ? 2 : 0,
    });
    composer.addPass(new RenderPass(this.scene, this.camera));

    const bloom = new BloomEffect({
      mipmapBlur: true,
      luminanceThreshold: 1.12,
      intensity: quality === 'high' ? 0.34 : 0.24,
      radius: 0.58,
    });
    this.bloom = bloom;

    const toneMapping = new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC });

    if (quality === 'high') {
      const vignette = new VignetteEffect({ offset: 0.34, darkness: 0.58 });
      this.vignette = vignette;
      const noise = new NoiseEffect({ blendFunction: BlendFunction.SOFT_LIGHT, premultiply: false });
      noise.blendMode.opacity.value = 0.18;
      this.noise = noise;
      composer.addPass(new EffectPass(this.camera, bloom, vignette, noise, toneMapping));
    } else {
      composer.addPass(new EffectPass(this.camera, bloom, toneMapping));
    }

    this.composer = composer;
  }

  public setDarkFogMood(blend: number, vignetteDarkness = 0.7, noiseOpacity = 0.22): void {
    const t = Math.max(0, Math.min(1, blend));
    if (this.bloom) {
      const base = this.quality === 'high' ? 0.36 : 0.26;
      this.bloom.intensity = THREE.MathUtils.lerp(base, base + 0.06, t);
    }
    if (this.vignette) {
      this.vignette.darkness = THREE.MathUtils.lerp(0.58, vignetteDarkness, t);
    }
    if (this.noise) {
      this.noise.blendMode.opacity.value = THREE.MathUtils.lerp(0.18, noiseOpacity, t);
    }
  }

  public setHoundMood(isHoundRound: boolean): void {
    this.setDarkFogMood(isHoundRound ? 1 : 0, 0.62, 0.2);
  }

  public setSize(width: number, height: number): void {
    this.renderer.setSize(width, height);
    this.composer?.setSize(width, height);
  }

  public render(): void {
    if (this.composer) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  private disposeComposer(): void {
    this.composer?.dispose();
    this.composer = null;
    this.bloom = null;
    this.vignette = null;
    this.noise = null;
  }

  public dispose(): void {
    this.disposeComposer();
    this.envRT?.dispose();
    this.envRT = null;
    this.scene.environment = null;
  }
}
