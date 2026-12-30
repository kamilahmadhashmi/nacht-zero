import { N8AOPostPass } from 'n8ao';
import {
  BlendFunction,
  BloomEffect,
  ChromaticAberrationEffect,
  Effect,
  EffectAttribute,
  EffectComposer,
  EffectPass,
  GlitchEffect,
  GlitchMode,
  NoiseEffect,
  Pass,
  RenderPass,
  ScanlineEffect,
  ToneMappingEffect,
  ToneMappingMode,
  VignetteEffect,
} from 'postprocessing';
import * as THREE from 'three';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import type { GraphicsQuality, VisualStyle } from '../game/types';
import { Ps2Effect } from './Ps2Effect';
import { FULLSCREEN_NDC_VERTEX_SHADER } from './HdrVertex';
import type { ResolvedTier } from '../game/AutoQuality';

export interface DreadFxState {
  fogBlend: number;
  eventFog?: number;
  blackout?: number;
  hpRatio: number;
  hitPulse: number;
  downed: boolean;
  lightningFlash: number;
  glitchPulse: number;
  reducedMotion: boolean;
  worldTime?: number;
}

/**
 * Lightweight full-screen HDR sanitizer + zero-extra-pass cinematic horror grade
 * placed right before `BloomEffect`.
 * - Prevents any `NaN` / `Inf` pixel from poisoning Bloom's mipmap pyramid.
 * - Applies restrained *Silent Hill 2 / RE2 Remake* desaturated steel-shadow grading
 *   that keeps blood crimson & hazard amber punching out of cold abandoned darkness.
 */
class SanitizeHdrPass extends Pass {
  private readonly mat: THREE.ShaderMaterial;
  constructor() {
    super('SanitizeHdrPass');
    this.needsSwap = true;
    this.mat = new THREE.ShaderMaterial({
      uniforms: {
        tDiffuse: { value: null },
        uDread: { value: 0 },
        uBlackout: { value: 0 },
        uStyleModern: { value: 1 },
      },
      vertexShader: FULLSCREEN_NDC_VERTEX_SHADER,
      fragmentShader: /* glsl */ `
        uniform sampler2D tDiffuse;
        uniform float uDread;
        uniform float uBlackout;
        uniform float uStyleModern;
        varying vec2 vUv;
        void main() {
          vec4 c = texture2D(tDiffuse, vUv);
          vec3 rgb = c.rgb;
          if (!(rgb.r >= 0.0 && rgb.r <= 64.0)) rgb.r = 0.0;
          if (!(rgb.g >= 0.0 && rgb.g <= 64.0)) rgb.g = 0.0;
          if (!(rgb.b >= 0.0 && rgb.b <= 64.0)) rgb.b = 0.0;
          rgb = min(rgb, vec3(12.0));

          if (uStyleModern > 0.5) {
            float luma = dot(rgb, vec3(0.2126, 0.7152, 0.0722));
            // Selective survival-horror desaturation (preserve strong crimson blood & amber signs!)
            float chroma = max(rgb.r, max(rgb.g, rgb.b)) - min(rgb.r, min(rgb.g, rgb.b));
            float redGuard = smoothstep(0.08, 0.35, rgb.r - max(rgb.g, rgb.b));
            float desatAmt = (0.18 + uDread * 0.16) * (1.0 - redGuard * 0.65) * (1.0 - smoothstep(0.3, 1.4, chroma) * 0.35);
            rgb = mix(rgb, vec3(luma), clamp(desatAmt, 0.0, 0.42));

            // Cold desaturated industrial shadows + subtle bruised crimson tint in Round-5 / blackout
            float shMask = 1.0 - smoothstep(0.01, 0.24, luma);
            vec3 shTint = mix(vec3(0.86, 0.96, 1.08), vec3(1.06, 0.84, 0.86), clamp(uBlackout * 0.8 + uDread * 0.25, 0.0, 1.0));
            rgb *= mix(vec3(1.0), shTint, shMask * (0.48 + uDread * 0.2));

            // Grounded contrast curve so shadows feel heavy and oppressive without clipping highlights
            rgb = max(vec3(0.0), rgb * (1.0 - shMask * (0.08 + uDread * 0.08)));
          }

          gl_FragColor = vec4(rgb, clamp(c.a, 0.0, 1.0));
        }
      `,
      depthTest: false,
      depthWrite: false,
    });
    this.fullscreenMaterial = this.mat;
  }

  public setGrade(dread: number, blackout: number, isModern: boolean): void {
    this.mat.uniforms.uDread.value = dread;
    this.mat.uniforms.uBlackout.value = blackout;
    this.mat.uniforms.uStyleModern.value = isModern ? 1.0 : 0.0;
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
 * Zero-extra-pass merged `postprocessing` Effect carrying the exact same HDR NaN/Inf clamp
 * and Silent Hill 2 / RE2 Remake desaturated steel-shadow horror grade on `medium` tier.
 * Eliminates the standalone full-screen HalfFloatType `SanitizeHdrPass` read+write every frame!
 */
class HorrorGradeEffect extends Effect {
  constructor() {
    super(
      'HorrorGradeEffect',
      /* glsl */ `
        uniform float uDread;
        uniform float uBlackout;
        uniform float uStyleModern;
        void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
          vec3 rgb = inputColor.rgb;
          if (!(rgb.r >= 0.0 && rgb.r <= 64.0)) rgb.r = 0.0;
          if (!(rgb.g >= 0.0 && rgb.g <= 64.0)) rgb.g = 0.0;
          if (!(rgb.b >= 0.0 && rgb.b <= 64.0)) rgb.b = 0.0;
          rgb = min(rgb, vec3(12.0));
          if (uStyleModern > 0.5) {
            float luma = dot(rgb, vec3(0.2126, 0.7152, 0.0722));
            float chroma = max(rgb.r, max(rgb.g, rgb.b)) - min(rgb.r, min(rgb.g, rgb.b));
            float redGuard = smoothstep(0.08, 0.35, rgb.r - max(rgb.g, rgb.b));
            float desatAmt = (0.18 + uDread * 0.16) * (1.0 - redGuard * 0.65) * (1.0 - smoothstep(0.3, 1.4, chroma) * 0.35);
            rgb = mix(rgb, vec3(luma), clamp(desatAmt, 0.0, 0.42));
            float shMask = 1.0 - smoothstep(0.01, 0.24, luma);
            vec3 shTint = mix(vec3(0.86, 0.96, 1.08), vec3(1.06, 0.84, 0.86), clamp(uBlackout * 0.8 + uDread * 0.25, 0.0, 1.0));
            rgb *= mix(vec3(1.0), shTint, shMask * (0.48 + uDread * 0.2));
            rgb = max(vec3(0.0), rgb * (1.0 - shMask * (0.08 + uDread * 0.08)));
          }
          outputColor = vec4(rgb, clamp(inputColor.a, 0.0, 1.0));
        }
      `,
      {
        attributes: EffectAttribute.NONE,
        uniforms: new Map<string, THREE.Uniform<number>>([
          ['uDread', new THREE.Uniform(0)],
          ['uBlackout', new THREE.Uniform(0)],
          ['uStyleModern', new THREE.Uniform(1)],
        ]),
      }
    );
  }

  public setGrade(dread: number, blackout: number, isModern: boolean): void {
    this.uniforms.get('uDread')!.value = dread;
    this.uniforms.get('uBlackout')!.value = blackout;
    this.uniforms.get('uStyleModern')!.value = isModern ? 1.0 : 0.0;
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
  private chromatic: ChromaticAberrationEffect | null = null;
  private scanline: ScanlineEffect | null = null;
  private ps2: Ps2Effect | null = null;
  private glitch: GlitchEffect | null = null;
  private mainEffectPass: EffectPass | null = null;
  private glitchPass: EffectPass | null = null;
  private sanitizePass: SanitizeHdrPass | null = null;
  private horrorGradeEffect: HorrorGradeEffect | null = null;
  private readonly chromaOffset = new THREE.Vector2(0, 0);
  private envRT: THREE.WebGLRenderTarget | null = null;
  private quality: ResolvedTier = 'medium';
  private visualStyle: VisualStyle = 'ps2';
  private bypassPostFx = false;
  public lastRenderCalls = 0;
  public lastTriangles = 0;

  public setPostFxBypass(bypass: boolean): void {
    this.bypassPostFx = bypass;
  }

  constructor(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.Camera,
    quality: GraphicsQuality,
    visualStyle: VisualStyle = 'ps2'
  ) {
    this.renderer = renderer;
    this.renderer.info.autoReset = false;
    this.scene = scene;
    this.camera = camera;
    this.quality = quality === 'auto' ? 'medium' : quality === 'cinematic' ? 'high' : quality;
    this.visualStyle = visualStyle;
    this.setupEnvironmentMap();
    this.configure(this.quality, visualStyle);
  }

  private setupEnvironmentMap(): void {
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    pmrem.compileEquirectangularShader();

    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0x0c1118);

    const topGeo = new THREE.PlaneGeometry(10, 3);
    const topMat = new THREE.MeshBasicMaterial({ color: 0xffc682, side: THREE.DoubleSide });
    const topStrip = new THREE.Mesh(topGeo, topMat);
    topStrip.position.set(0, 5, 0);
    topStrip.rotation.x = Math.PI / 2;
    envScene.add(topStrip);

    const moonGeo = new THREE.PlaneGeometry(12, 4);
    const moonMat = new THREE.MeshBasicMaterial({ color: 0x5d8fc7, side: THREE.DoubleSide });
    const moonStrip = new THREE.Mesh(moonGeo, moonMat);
    moonStrip.position.set(0, 1.5, -8);
    envScene.add(moonStrip);

    const floorGeo = new THREE.PlaneGeometry(12, 12);
    const floorMat = new THREE.MeshBasicMaterial({ color: 0x2a241d, side: THREE.DoubleSide });
    const floorStrip = new THREE.Mesh(floorGeo, floorMat);
    floorStrip.position.set(0, -4, 0);
    floorStrip.rotation.x = -Math.PI / 2;
    envScene.add(floorStrip);

    this.envRT = pmrem.fromScene(envScene, 0.04);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = 0.34;
    topGeo.dispose();
    topMat.dispose();
    moonGeo.dispose();
    moonMat.dispose();
    floorGeo.dispose();
    floorMat.dispose();

    // Upgrade asynchronously to the real CC0 Poly Haven photoscanned abandoned industrial hall HDRI
    const rgbe = new RGBELoader();
    rgbe.load(
      './textures/env_abandoned_hall.hdr',
      (hdrTex) => {
        try {
          hdrTex.mapping = THREE.EquirectangularReflectionMapping;
          const realRt = pmrem.fromEquirectangular(hdrTex);
          this.envRT?.dispose();
          this.envRT = realRt;
          this.scene.environment = realRt.texture;
          this.scene.environmentIntensity = 0.62;
          hdrTex.dispose();
        } finally {
          pmrem.dispose();
        }
      },
      undefined,
      () => {
        pmrem.dispose();
      }
    );
  }

  public configure(quality: GraphicsQuality, visualStyle: VisualStyle = this.visualStyle): void {
    const resolved: ResolvedTier = quality === 'auto' ? 'medium' : quality === 'cinematic' ? 'high' : quality;
    this.quality = resolved;
    this.visualStyle = visualStyle;
    this.disposeComposer();

    if (resolved === 'low') {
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

    if (resolved === 'high') {
      // N8AO contact shadows (half-res, fast, accumulate=false to avoid ghosting/NaN feedback)
      try {
        const aoPass = new N8AOPostPass(this.scene, this.camera, w, h);
        aoPass.configuration.aoSamples = 6;
        aoPass.configuration.denoiseSamples = 4;
        aoPass.configuration.denoiseRadius = 6;
        aoPass.configuration.aoRadius = 1.75;
        aoPass.configuration.distanceFalloff = 1.1;
        aoPass.configuration.intensity = 2.05;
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

    // NZ-007D: Keep full standalone SanitizeHdrPass on `high`; on `medium` merge grade + NaN clamp
    // directly into EffectPass + Bloom luminance shader (saves a full-screen 1280×720 HalfFloat pass!).
    this.sanitizePass = null;
    this.horrorGradeEffect = null;
    if (resolved === 'high') {
      const sanitize = new SanitizeHdrPass();
      sanitize.setGrade(0, 0, visualStyle !== 'ps2');
      this.sanitizePass = sanitize;
      composer.addPass(sanitize);
    }

    const bloom = new BloomEffect({
      mipmapBlur: true,
      luminanceThreshold: 1.38,
      intensity: resolved === 'high' ? 0.28 : 0.2,
      radius: 0.54,
      resolutionScale: resolved === 'high' ? 0.75 : 0.35,
      levels: resolved === 'high' ? 7 : 5,
    });
    if (resolved !== 'high') {
      // Exact NaN/Inf firewall directly inside Bloom's luminance downsample (zero extra RT pass!)
      const lm = bloom.luminanceMaterial;
      if (typeof lm.fragmentShader === 'string' && lm.fragmentShader.includes('vec4 texel=texture2D(inputBuffer,vUv);')) {
        lm.fragmentShader = lm.fragmentShader.replace(
          'vec4 texel=texture2D(inputBuffer,vUv);',
          'vec4 texel=texture2D(inputBuffer,vUv);if(!(texel.r>=0.0&&texel.r<=64.0))texel.r=0.0;if(!(texel.g>=0.0&&texel.g<=64.0))texel.g=0.0;if(!(texel.b>=0.0&&texel.b<=64.0))texel.b=0.0;texel.rgb=min(texel.rgb,vec3(12.0));'
        );
        lm.needsUpdate = true;
      }
    }
    this.bloom = bloom;

    const toneMapping = new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC });

    if (resolved === 'high') {
      const vignette = new VignetteEffect({ offset: 0.30, darkness: 0.68 });
      this.vignette = vignette;
      const noise = new NoiseEffect({ blendFunction: BlendFunction.SOFT_LIGHT, premultiply: false });
      noise.blendMode.opacity.value = visualStyle === 'ps2' ? 0.08 : 0.18;
      this.noise = noise;
      const chromatic = new ChromaticAberrationEffect({
        offset: this.chromaOffset,
        radialModulation: true,
        modulationOffset: 0.32,
      });
      this.chromatic = chromatic;
      const ps2 = new Ps2Effect();
      ps2.setState(visualStyle === 'ps2' ? 1 : 0, 0, 0, false);
      this.ps2 = ps2;

      const mainPass =
        visualStyle === 'ps2'
          ? new EffectPass(this.camera, bloom, vignette, noise, chromatic, toneMapping, ps2)
          : (() => {
              const scanline = new ScanlineEffect({
                blendFunction: BlendFunction.OVERLAY,
                density: 1.45,
              });
              scanline.blendMode.opacity.value = 0.02;
              this.scanline = scanline;
              return new EffectPass(this.camera, bloom, vignette, noise, chromatic, scanline, toneMapping);
            })();
      composer.addPass(mainPass);

      const glitch = new GlitchEffect({
        delay: new THREE.Vector2(0.04, 0.1),
        duration: new THREE.Vector2(0.05, 0.09),
        strength: new THREE.Vector2(0.035, 0.095),
        columns: 0.03,
        ratio: 0.9,
      });
      glitch.mode = GlitchMode.DISABLED;
      const glitchPass = new EffectPass(this.camera, glitch);
      glitchPass.enabled = false; // Zero GPU cost when idle — enables only during dread spikes!
      glitchPass.renderToScreen = false;
      composer.addPass(glitchPass);
      // Explicitly keep `mainPass` writing to screen while `glitchPass` is disabled!
      // (EffectComposer marks the last added pass `renderToScreen = true` even when disabled.)
      mainPass.renderToScreen = true;
      this.mainEffectPass = mainPass;
      this.glitch = glitch;
      this.glitchPass = glitchPass;
    } else {
      const grade = new HorrorGradeEffect();
      grade.setGrade(0, 0, visualStyle !== 'ps2');
      this.horrorGradeEffect = grade;
      const chromatic = new ChromaticAberrationEffect({
        offset: this.chromaOffset,
        radialModulation: true,
        modulationOffset: 0.35,
      });
      this.chromatic = chromatic;
      const ps2 = new Ps2Effect();
      ps2.setState(visualStyle === 'ps2' ? 1 : 0, 0, 0, false);
      this.ps2 = ps2;
      composer.addPass(
        visualStyle === 'ps2'
          ? new EffectPass(this.camera, bloom, grade, chromatic, toneMapping, ps2)
          : new EffectPass(this.camera, bloom, grade, chromatic, toneMapping)
      );
    }

    this.composer = composer;
  }

  /**
   * Drives dynamic horror post-processing using already-installed `pmndrs/postprocessing`
   * effects: subtle chromatic split on low HP/hits/fog, faint analog grain in dark rounds,
   * lightning bloom punch, and a zero-idle-cost micro-glitch burst during trauma spikes.
   */
  public setDreadState(state: DreadFxState): void {
    const fog = Math.max(0, Math.min(1, state.fogBlend));
    const evFog = Math.max(0, Math.min(1, state.eventFog ?? 0));
    const blackout = Math.max(0, Math.min(1, state.blackout ?? 0));
    const totalDreadFog = Math.min(1, fog + evFog * 0.65);
    const lowHp = Math.max(0, Math.min(1, (0.45 - state.hpRatio) / 0.45));
    const trauma = Math.max(0, Math.min(1, state.hitPulse * 0.85 + (state.downed ? 0.75 : 0)));
    const flash = Math.max(0, Math.min(1, state.lightningFlash));

    if (this.sanitizePass || this.horrorGradeEffect) {
      const dreadLevel = Math.min(1, Math.max(totalDreadFog * 0.9, lowHp * 0.85, blackout * 0.92, trauma * 0.7));
      this.sanitizePass?.setGrade(dreadLevel, blackout, this.visualStyle !== 'ps2');
      this.horrorGradeEffect?.setGrade(dreadLevel, blackout, this.visualStyle !== 'ps2');
    }
    if (this.bloom) {
      const base = this.quality === 'high' ? 0.34 : 0.24;
      this.bloom.intensity = base + totalDreadFog * 0.06 + blackout * 0.08 + flash * 0.16;
    }
    if (this.vignette) {
      this.vignette.darkness = Math.min(0.92, THREE.MathUtils.lerp(0.66, 0.80, totalDreadFog) + blackout * 0.10 + lowHp * 0.14 + trauma * 0.08 - flash * 0.14);
    }
    if (this.noise) {
      const base = this.visualStyle === 'ps2' ? 0.07 : 0.19;
      this.noise.blendMode.opacity.value = THREE.MathUtils.lerp(base, base + 0.09, totalDreadFog) + blackout * 0.06 + lowHp * 0.06;
    }
    if (this.scanline) {
      this.scanline.blendMode.opacity.value = 0.018 + totalDreadFog * 0.04 + blackout * 0.03 + (state.downed ? 0.05 : 0);
    }
    if (this.ps2) {
      const dread = Math.min(1, Math.max(totalDreadFog * 0.82, blackout * 0.88, lowHp * 0.85, state.downed ? 0.95 : 0, trauma * 0.7));
      this.ps2.setState(
        this.visualStyle === 'ps2' ? 1 : 0,
        state.worldTime ?? 0,
        dread,
        state.reducedMotion
      );
    }
    if (this.chromatic) {
      const amt = state.reducedMotion ? 0 : Math.min(0.0048, totalDreadFog * 0.0006 + blackout * 0.0009 + lowHp * 0.0014 + trauma * 0.0024);
      this.chromaOffset.set(amt, amt * 0.45);
    }
    if (this.glitch && this.glitchPass && this.mainEffectPass) {
      const active = !state.reducedMotion && state.glitchPulse > 0.02;
      this.glitchPass.enabled = active;
      this.glitchPass.renderToScreen = active;
      this.mainEffectPass.renderToScreen = !active;
      this.glitch.mode = active ? GlitchMode.CONSTANT_MILD : GlitchMode.DISABLED;
    }
  }

  public setSize(width: number, height: number): void {
    this.renderer.setSize(width, height);
    this.composer?.setSize(width, height);
  }

  public render(): void {
    this.renderer.info.reset();
    if (this.composer && !this.bypassPostFx) {
      this.composer.render();
      this.lastRenderCalls = this.renderer.info.render.calls;
      this.lastTriangles = this.renderer.info.render.triangles;
    } else {
      this.renderer.render(this.scene, this.camera);
      this.lastRenderCalls = this.renderer.info.render.calls;
      this.lastTriangles = this.renderer.info.render.triangles;
    }
  }

  private disposeComposer(): void {
    this.composer?.dispose();
    this.composer = null;
    this.bloom = null;
    this.vignette = null;
    this.noise = null;
    this.chromatic = null;
    this.scanline = null;
    this.ps2 = null;
    this.glitch = null;
    this.mainEffectPass = null;
    this.glitchPass = null;
    this.sanitizePass = null;
  }

  public dispose(): void {
    this.disposeComposer();
    this.envRT?.dispose();
    this.envRT = null;
    this.scene.environment = null;
  }
}
