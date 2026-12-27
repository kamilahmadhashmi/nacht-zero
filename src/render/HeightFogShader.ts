import * as THREE from 'three';

/**
 * Shared uniform values updated once per frame in `GameEngine.updateAtmosphere`.
 * Materials patched via `bindHeightFogToObject()` reference these exact objects,
 * giving zero per-material CPU loops while animating swirling knee-high fog.
 */
export const heightFogUniforms = {
  uNzFogTime: { value: 0 },
  uNzFogBoost: { value: 0 },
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
    // Base exponential atmospheric fog
    float _nzBase = 1.0 - exp( - fogDensity * fogDensity * _nzDist * _nzDist );

    // Wenzel-style swirling knee-high ground fog around doorways, trenches & zombies
    float _nzRelY = max( 0.0, vFogWorldPos.y + 0.12 );
    float _nzHeightFalloff = mix( 1.28, 0.62, clamp( uNzFogBoost, 0.0, 1.0 ) );
    float _nzHeightMask = exp( - _nzRelY * _nzHeightFalloff );

    // Cheap trigonometric domain-warped mist wisps (zero texture lookup)
    float _nzT = uNzFogTime * 0.24;
    vec2 _nzP = vFogWorldPos.xz * 0.16 + vec2( _nzT * 0.55, -_nzT * 0.32 );
    float _nzWisp = 0.5 + 0.5 * (
      sin( _nzP.x * 1.3 + cos( _nzP.y * 1.1 + _nzT ) * 1.4 ) *
      cos( _nzP.y * 1.15 - sin( _nzP.x * 0.9 - _nzT * 0.7 ) * 1.2 )
    );
    float _nzNearGate = smoothstep( 1.2, 6.5, _nzDist );
    float _nzGroundStrength = mix( 0.34, 0.72, clamp( uNzFogBoost, 0.0, 1.0 ) );
    float _nzGroundFog = _nzHeightMask * _nzNearGate * ( 0.45 + 0.55 * _nzWisp ) * _nzGroundStrength * ( 1.0 - exp( - _nzDist * 0.11 ) );

    float fogFactor = clamp( _nzBase + ( 1.0 - _nzBase ) * _nzGroundFog, 0.0, 0.985 );
    // Subtle cool-slate depth tint for low-lying mist so silhouettes pop against ankles
    vec3 _nzFinalFogCol = mix( fogColor, fogColor * vec3( 0.86, 0.98, 1.12 ), _nzHeightMask * 0.35 );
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
      };
      mat.customProgramCacheKey = () => `${prevCacheKey ? prevCacheKey.call(mat) : ''}|nz-hfog-v1`;
      mat.needsUpdate = true;
    }
  });
}

export function updateHeightFogUniforms(worldTime: number, fogBlend: number): void {
  heightFogUniforms.uNzFogTime.value = worldTime;
  heightFogUniforms.uNzFogBoost.value = Math.max(0, Math.min(1, fogBlend));
}
