import { N8AOPostPass } from 'n8ao';
import {
  BlendFunction,
  BloomEffect,
  EffectComposer,
  EffectPass,
  NoiseEffect,
  Pass,
  RenderPass,
  ToneMappingEffect,
  ToneMappingMode,
  VignetteEffect,
} from 'postprocessing';
import * as THREE from 'three';
import type { GraphicsQuality } from '../game/types';

/**
 * Lightweight full-screen HDR sanitizer placed right before `BloomEffect`.
 * Prevents any single `NaN` / `Inf` pixel (e.g. from degenerate normals, AO,
 * or additive particles) from poisoning Bloom's mipmap pyramid and blacking
 * out the entire frame.
 */
class SanitizeHdrPass extends Pass {
  private readonly mat: THREE.ShaderMaterial;
  constructor() {
    super('SanitizeHdrPass');
    this.needsSwap = true;
    this.mat = new THREE.ShaderMaterial({
      uniforms: { tDiffuse: { value: null } },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D tDiffuse;
        varying vec2 vUv;
        void main() {
          vec4 c = texture2D(tDiffuse, vUv);
          vec3 rgb = c.rgb;
          if (!(rgb.r >= 0.0 && rgb.r <= 64.0)) rgb.r = 0.0;
          if (!(rgb.g >= 0.0 && rgb.g <= 64.0)) rgb.g = 0.0;
          if (!(rgb.b >= 0.0 && rgb.b <= 64.0)) rgb.b = 0.0;
          gl_FragColor = vec4(min(rgb, vec3(12.0)), clamp(c.a, 0.0, 1.0));
        }
      `,
      depthTest: false,
      depthWrite: false,
    });
    this.fullscreenMaterial = this.mat;
  }

  public override render(
    renderer: THREE.WebGLRenderer,
    inputBuffer: THREE.WebGLRenderTarget,
    outputBuffer: THREE.WebGLRenderTarget
  ): void {
    this.mat.uniforms.tDiffuse.value = inputBuffer.texture;
    renderer.setRenderTarget(this.renderToScreen ? null : outputBuffer);
    renderer.render(this.scene, this.camera);
  }

  public override dispose(): void {
    this.mat.dispose();
    super.dispose();
  }
}

/**
 * Merged WebGL2 post-processing pipeline built on `pmndrs/postprocessing`:
 * - Procedural PMREM bunker environment lighting for realistic gun/metal speculars
 * - Temporally stable screen-space ambient occlusion via `N8AOPostPass` (High)
 * - `SanitizeHdrPass` NaN/Inf firewall before `BloomEffect` (eliminates random black frames)
 * - Bloom, Vignette, subtle Film Grain & ACES Filmic Tone Mapping
 * Dynamically scales across Low (forward bypass), Medium (Bloom), and High (Full).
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

  public setMoonLight(_light: THREE.DirectionalLight | null): void {
    // Kept for caller compatibility; volumetric rays use MapBuilder window light shafts
    // to avoid `three-good-godrays`'s `pow(negative, nonInt)` NaN black-screen bug.
  }

  private setupEnvironmentMap(): void {
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    pmrem.compileEquirectangularShader();

    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0x0c1118);

    const topStrip = new THREE.Mesh(
      new THREE.PlaneGeometry(10, 3),
      new THREE.MeshBasicMaterial({ color: 0xffc682, side: THREE.DoubleSide })
    );
    topStrip.position.set(0, 5, 0);
    topStrip.rotation.x = Math.PI / 2;
    envScene.add(topStrip);

    const moonStrip = new THREE.Mesh(
      new THREE.PlaneGeometry(12, 4),
      new THREE.MeshBasicMaterial({ color: 0x5d8fc7, side: THREE.DoubleSide })
    );
    moonStrip.position.set(0, 1.5, -8);
    envScene.add(moonStrip);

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
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.22;
      return;
    }

    this.renderer.toneMapping = THREE.NoToneMapping;

    const composer = new EffectComposer(this.renderer, {
      frameBufferType: THREE.HalfFloatType,
      multisampling: 0,
    });
    composer.addPass(new RenderPass(this.scene, this.camera));

    const size = new THREE.Vector2();
    this.renderer.getDrawingBufferSize(size);
    const w = Math.max(1, size.x);
    const h = Math.max(1, size.y);

    if (quality === 'high') {
      // N8AO contact shadows (half-res, fast, accumulate=false to avoid ghosting/NaN feedback)
      try {
        const aoPass = new N8AOPostPass(this.scene, this.camera, w, h);
        aoPass.configuration.aoSamples = 6;
        aoPass.configuration.denoiseSamples = 4;
        aoPass.configuration.denoiseRadius = 6;
        aoPass.configuration.aoRadius = 1.5;
        aoPass.configuration.distanceFalloff = 1.1;
        aoPass.configuration.intensity = 1.75;
        aoPass.configuration.color = new THREE.Color(0x040609);
        aoPass.configuration.halfRes = true;
        aoPass.configuration.depthAwareUpsampling = true;
        aoPass.configuration.accumulate = false;
        aoPass.configuration.gammaCorrection = false;
        composer.addPass(aoPass);
      } catch (err) {
        console.warn('[RenderPipeline] N8AOPostPass unavailable, continuing without AO:', err);
      }
    }

    // Mathematical NaN/Inf firewall right before BloomEffect's mipmap downsample
    composer.addPass(new SanitizeHdrPass());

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
