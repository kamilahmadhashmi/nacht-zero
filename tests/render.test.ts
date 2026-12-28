import { describe, expect, it } from 'vitest';
import { FULLSCREEN_NDC_VERTEX_SHADER } from '../src/render/HdrVertex';

describe('Fullscreen HDR vertex shader', () => {
  it('writes clip-space coordinates directly without orthographic near-plane clipping', () => {
    expect(FULLSCREEN_NDC_VERTEX_SHADER).toContain('gl_Position = vec4(position.xy, 0.0, 1.0);');
    expect(FULLSCREEN_NDC_VERTEX_SHADER).not.toContain('projectionMatrix');
    expect(FULLSCREEN_NDC_VERTEX_SHADER).not.toContain('modelViewMatrix');
  });

  it('forwards UV coordinates to the fragment shader', () => {
    expect(FULLSCREEN_NDC_VERTEX_SHADER).toContain('varying vec2 vUv;');
    expect(FULLSCREEN_NDC_VERTEX_SHADER).toContain('vUv = uv;');
  });
});
