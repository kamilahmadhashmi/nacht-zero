import * as THREE from 'three';

/**
 * Shared live uniforms updated once per frame in GameEngine.
 * Animates all pulsing flesh entities and wall bio-growth clusters with zero allocations.
 */
export const ORGANIC_UNIFORMS = {
  uOrgTime: { value: 0 },
  uOrgPulse: { value: 1.0 },
};

export function updateOrganicUniforms(timeSec: number, horrorIntensity: 'full' | 'moderate' | 'reduced'): void {
  ORGANIC_UNIFORMS.uOrgTime.value = timeSec;
  ORGANIC_UNIFORMS.uOrgPulse.value =
    horrorIntensity === 'full' ? 1.0 : horrorIntensity === 'moderate' ? 0.55 : 0.2;
}

/**
 * Lightweight PBR `onBeforeCompile` patch inspired by GPU Gems 3 Ch.14 (wrapped SSS)
 * and Inigo Quilez FBM/Fresnel equations.
 * - Subtle asymmetric organic breathing displacement on vertices (`amp`).
 * - Wet glistening rim sheen & deep oxidized crimson subsurface wrap in fragment lighting.
 * - Zero extra textures, zero extra render passes, WebGL2 & SwiftShader safe.
 */
export function applyOrganicNightmareShader(
  mat: THREE.MeshStandardMaterial,
  opts: { pulseAmp?: number; pulseFreq?: number; wetSheen?: number; crimsonWrap?: number; key?: string } = {}
): THREE.MeshStandardMaterial {
  const pulseAmp = opts.pulseAmp ?? 0.012;
  const pulseFreq = opts.pulseFreq ?? 2.3;
  const wetSheen = opts.wetSheen ?? 0.26;
  const crimsonWrap = opts.crimsonWrap ?? 0.22;
  // Single shared GLSL program cache key avoids compiling extra shader variants per archetype!
  const cacheKey = 'nz_org_v3';

  // Avoid double-patching if shared material was already upgraded
  if (mat.userData?.nzOrganicPatched) return mat;
  mat.userData = { ...mat.userData, nzOrganicPatched: true };

  const prevCompile = mat.onBeforeCompile;
  const prevCache = mat.customProgramCacheKey?.bind(mat);

  mat.onBeforeCompile = (shader, renderer) => {
    if (prevCompile) prevCompile(shader, renderer);
    shader.uniforms.uOrgTime = ORGANIC_UNIFORMS.uOrgTime;
    shader.uniforms.uOrgPulse = ORGANIC_UNIFORMS.uOrgPulse;
    shader.uniforms.uOrgAmp = { value: pulseAmp };
    shader.uniforms.uOrgFreq = { value: pulseFreq };
    shader.uniforms.uOrgWet = { value: wetSheen };
    shader.uniforms.uOrgWrap = { value: crimsonWrap };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        uniform float uOrgTime;
        uniform float uOrgPulse;
        uniform float uOrgAmp;
        uniform float uOrgFreq;
        varying float vOrgPhase;
        `
      )
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `
        #include <begin_vertex>
        // Irregular ragged double-peak breathing heave (biased upward onto chest/shoulders!)
        float breathMask = smoothstep(0.35, 1.45, position.y);
        float raggedBreath = sin(uOrgTime * uOrgFreq) + 0.45 * sin(uOrgTime * uOrgFreq * 2.13 + 0.7) + 0.22 * cos(uOrgTime * uOrgFreq * 0.61);
        float orgWave = sin(uOrgTime * (uOrgFreq * 1.15) + position.y * 5.2 + position.x * 3.1)
                      * cos(uOrgTime * (uOrgFreq * 0.58) + position.z * 4.4);
        vOrgPhase = clamp(orgWave * 0.5 + 0.5 + raggedBreath * 0.14 * breathMask, 0.0, 1.0);
        transformed += normal * ((orgWave * 0.7 + raggedBreath * 0.55 * breathMask) * uOrgAmp * uOrgPulse);
        `
      )
      .replace(
        '#include <project_vertex>',
        /* glsl */ `
        vOrgLocalPos = position;
        #include <project_vertex>
        `
      );

    shader.vertexShader = shader.vertexShader.replace(
      'varying float vOrgPhase;',
      'varying float vOrgPhase;\n        varying vec3 vOrgLocalPos;'
    );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `
        #include <common>
        uniform float uOrgPulse;
        uniform float uOrgWet;
        uniform float uOrgWrap;
        varying float vOrgPhase;
        varying vec3 vOrgLocalPos;
        `
      )
      .replace(
        '#include <dithering_fragment>',
        /* glsl */ `
        // Procedural livor-mortis mottling, vein bruising & ultra-restrained necrotic sheen (zero extra textures!)
        float mottle = sin(vOrgLocalPos.y * 13.7 + vOrgLocalPos.x * 9.3) * cos(vOrgLocalPos.z * 11.1 - vOrgLocalPos.y * 7.4);
        float bruiseMask = smoothstep(0.18, 0.85, mottle * 0.5 + 0.5);
        gl_FragColor.rgb *= mix(vec3(1.0), vec3(0.76, 0.68, 0.70), bruiseMask * 0.34);
        vec3 orgN = normalize(vNormal);
        vec3 orgV = normalize(vViewPosition);
        float orgFresnel = pow(clamp(1.0 - max(dot(orgN, orgV), 0.0), 0.0, 1.0), 3.6);
        gl_FragColor.rgb += vec3(0.24, 0.045, 0.042) * (uOrgWrap * (0.2 + 0.8 * vOrgPhase) * uOrgPulse * 0.12);
        gl_FragColor.rgb += vec3(0.42, 0.46, 0.50) * (orgFresnel * uOrgWet * 0.14 * uOrgPulse);
        #include <dithering_fragment>
        `
      );
  };

  mat.customProgramCacheKey = () => `${prevCache ? prevCache() : 'base'}|${cacheKey}`;
  mat.needsUpdate = true;
  return mat;
}
