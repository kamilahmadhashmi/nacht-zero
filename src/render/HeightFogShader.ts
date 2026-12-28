import * as THREE from 'three';

/**
 * Shared uniform values updated once per frame in `GameEngine.updateAtmosphere`.
 * Materials patched via `bindHeightFogToObject()` reference these exact objects,
 * giving zero per-material CPU loops while animating swirling knee-high fog.
 */
export const heightFogUniforms = {
  uNzFogTime: { value: 0 },
  uNzFogBoost: { value: 0 },
  uNzEventFog: { value: 0 },
};

let installed = false;

/**
 * Patches Three.js 0.172 built-in fog shader chunks once at boot using the
 * Wenzel exponential height-fog pattern (inspired by `simondevyoutube/ThreeJS_Tutorial_Fog`).
 *
 * Design notes:
 * - Sprite-safe: `ShaderLib.sprite` does not define `transformed`, so its
 *   `#include <fog_vertex>` is replaced explicitly using its world origin.
 * - Zero extra render passes, zero texture fetches, NaN-safe (`max/clamp`).
 * - Unpatched materials silently read `uNzFogTime = 0` / `uNzFogBoost = 0`
 *   in WebGL2, so they still receive clean static knee-high height fog.
 */
export function installHeightFogShaderPatch(): void {
  if (installed) return;
  installed = true;

  THREE.ShaderChunk.fog_pars_vertex = /* glsl */ `
#ifdef USE_FOG
  varying float vFogDepth;
  varying vec3 vFogWorldPos;
#endif
`;

  THREE.ShaderChunk.fog_vertex = /* glsl */ `
#ifdef USE_FOG
  vFogDepth = - mvPosition.z;
  vec4 _nzFogWp = vec4( transformed, 1.0 );
  #ifdef USE_BATCHING
    _nzFogWp = batchingMatrix * _nzFogWp;
  #endif
  #ifdef USE_INSTANCING
    _nzFogWp = instanceMatrix * _nzFogWp;
  #endif
  _nzFogWp = modelMatrix * _nzFogWp;
  vFogWorldPos = _nzFogWp.xyz;
#endif
`;

  // Sprites omit `transformed` in Three.js 0.172 vertex shaders; derive world pos safely.
  if (THREE.ShaderLib.sprite.vertexShader.includes('#include <fog_vertex>')) {
    THREE.ShaderLib.sprite.vertexShader = THREE.ShaderLib.sprite.vertexShader.replace(
      '#include <fog_vertex>',
      /* glsl */ `
#ifdef USE_FOG
  vFogDepth = - mvPosition.z;
  vFogWorldPos = ( modelMatrix * vec4( 0.0, 0.0, 0.0, 1.0 ) ).xyz;
#endif
`
    );
  }

  THREE.ShaderChunk.fog_pars_fragment = /* glsl */ `
#ifdef USE_FOG
  uniform vec3 fogColor;
  varying float vFogDepth;
  varying vec3 vFogWorldPos;
  uniform float uNzFogTime;
  uniform float uNzFogBoost;
  uniform float uNzEventFog;
  #ifdef FOG_EXP2
    uniform float fogDensity;
  #else
    uniform float fogNear;
    uniform float fogFar;
  #endif
#endif
`;

  THREE.ShaderChunk.fog_fragment = /* glsl */ `
#ifdef USE_FOG
  #ifdef FOG_EXP2
    float _nzDist = max( 0.0, vFogDepth );
    float _nzTotalBoost = clamp( uNzFogBoost + uNzEventFog * 0.72, 0.0, 1.25 );
    float _nzBoost01 = clamp( _nzTotalBoost, 0.0, 1.0 );

    // Base exponential atmospheric fog (heavier push during Round-5 / fog_surge events)
    float _nzEffDens = fogDensity * ( 1.0 + uNzEventFog * 0.68 );
    float _nzBase = 1.0 - exp( - _nzEffDens * _nzEffDens * _nzDist * _nzDist );

    // Layer 1: Wenzel-style swirling knee-high ground fog around doorways, rails & zombies
    float _nzRelY = max( 0.0, vFogWorldPos.y + 0.12 );
    float _nzHeightFalloff = mix( 1.18, 0.56, _nzBoost01 );
    float _nzHeightMask = exp( - _nzRelY * _nzHeightFalloff );

    // Layer 2: Oppressive chest/eye-level drifting corridor mist (Silent Hill 2 / Stalker feel)
    float _nzMidBand = exp( - pow( ( vFogWorldPos.y - 1.75 ) * 0.72, 2.0 ) );

    // Cheap trigonometric domain-warped mist wisps (zero texture lookup)
    float _nzT = uNzFogTime * 0.22;
    vec2 _nzP = vFogWorldPos.xz * 0.15 + vec2( _nzT * 0.52, -_nzT * 0.30 );
    float _nzWisp = 0.5 + 0.5 * (
      sin( _nzP.x * 1.3 + cos( _nzP.y * 1.1 + _nzT ) * 1.45 ) *
      cos( _nzP.y * 1.15 - sin( _nzP.x * 0.92 - _nzT * 0.68 ) * 1.25 )
    );
    vec2 _nzP2 = vFogWorldPos.xz * 0.09 + vec2( -_nzT * 0.36, _nzT * 0.24 );
    float _nzBank = 0.5 + 0.5 * sin( _nzP2.x * 1.7 + sin( _nzP2.y * 1.4 + _nzT * 0.5 ) * 1.6 );

    float _nzNearGate = smoothstep( 1.0, 5.8, _nzDist );
    float _nzGroundStrength = mix( 0.38, 0.78, _nzBoost01 );
    float _nzGroundFog = _nzHeightMask * _nzNearGate * ( 0.44 + 0.56 * _nzWisp ) * _nzGroundStrength * ( 1.0 - exp( - _nzDist * 0.12 ) );

    float _nzMidGate = smoothstep( 3.2, 11.5, _nzDist );
    float _nzMidStrength = mix( 0.16, 0.58, _nzBoost01 );
    float _nzMidFog = _nzMidBand * _nzMidGate * ( 0.35 + 0.65 * _nzBank ) * _nzMidStrength * ( 1.0 - exp( - _nzDist * 0.085 ) );

    float fogFactor = clamp( _nzBase + ( 1.0 - _nzBase ) * clamp( _nzGroundFog + _nzMidFog, 0.0, 0.96 ), 0.0, 0.99 );
    // Cold desaturated ash-slate mist shifting to bruised storm-slate during nightmare rounds
    vec3 _nzLowTint = mix( vec3( 0.84, 0.94, 1.06 ), vec3( 0.70, 0.76, 0.88 ), _nzBoost01 );
    vec3 _nzFinalFogCol = mix( fogColor, fogColor * _nzLowTint, clamp( _nzHeightMask * 0.4 + _nzMidBand * 0.25, 0.0, 0.65 ) );
    gl_FragColor.rgb = mix( gl_FragColor.rgb, _nzFinalFogCol, fogFactor );
  #else
    float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
    gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
  #endif
#endif
`;
}

const patchedMaterials = new WeakSet<THREE.Material>();

/**
 * Copies height-fog shader hooks from an already-patched template material onto a clone
 * WITHOUT setting `needsUpdate = true` (prevents synchronous shader re-init stalls on spawn).
 */
export function copyHeightFogHooks(src: THREE.Material, dst: THREE.Material): void {
  if (!patchedMaterials.has(src) || patchedMaterials.has(dst)) return;
  dst.onBeforeCompile = src.onBeforeCompile;
  dst.customProgramCacheKey = src.customProgramCacheKey;
  patchedMaterials.add(dst);
}

/**
 * Attaches shared animated `uNzFogTime` & `uNzFogBoost` uniform references to
 * built-in Three.js materials within `root`. Idempotent per material instance.
 */
export function bindHeightFogToObject(root: THREE.Object3D): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.material) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const mat of mats) {
      if (!mat || patchedMaterials.has(mat)) continue;
      if (
        !(mat instanceof THREE.MeshStandardMaterial) &&
        !(mat instanceof THREE.MeshPhysicalMaterial) &&
        !(mat instanceof THREE.MeshLambertMaterial) &&
        !(mat instanceof THREE.MeshPhongMaterial) &&
        !(mat instanceof THREE.MeshBasicMaterial)
      ) {
        continue;
      }
      if (mat.fog === false) continue;
      patchedMaterials.add(mat);

      const prevCompile = mat.onBeforeCompile;
      const prevCacheKey = mat.customProgramCacheKey;
      mat.onBeforeCompile = (shader, renderer) => {
        if (prevCompile) prevCompile(shader, renderer);
        shader.uniforms.uNzFogTime = heightFogUniforms.uNzFogTime;
        shader.uniforms.uNzFogBoost = heightFogUniforms.uNzFogBoost;
        shader.uniforms.uNzEventFog = heightFogUniforms.uNzEventFog;
      };
      mat.customProgramCacheKey = () => `${prevCacheKey ? prevCacheKey.call(mat) : ''}|nz-hfog-v2`;
      mat.needsUpdate = true;
    }
  });
}

export function updateHeightFogUniforms(worldTime: number, fogBlend: number, eventFog = 0): void {
  heightFogUniforms.uNzFogTime.value = worldTime;
  heightFogUniforms.uNzFogBoost.value = Math.max(0, Math.min(1, fogBlend));
  heightFogUniforms.uNzEventFog.value = Math.max(0, Math.min(1, eventFog));
}
