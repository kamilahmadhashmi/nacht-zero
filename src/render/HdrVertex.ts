/**
 * Fullscreen clip-space vertex shader shared by post-processing passes.
 * Writes normalized device coordinates directly so triangles at z = 0 are never
 * clipped against an orthographic camera's near plane across GPU drivers.
 */
export const FULLSCREEN_NDC_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;
