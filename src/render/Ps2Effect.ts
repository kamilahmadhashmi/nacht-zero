import { BlendFunction, Effect } from 'postprocessing';
import { Uniform } from 'three';

const PS2_FRAGMENT = /* glsl */ `
uniform float uPs2Strength;
uniform float uPs2Time;
uniform float uPs2Dread;
uniform float uPs2Motion;

float _nzBayer4(vec2 p) {
  vec2 m = mod(floor(p), 4.0);
  int x = int(m.x);
  int y = int(m.y);
  int i = x + y * 4;
  float v = 0.0;
  if (i == 0) v = 0.0;
  else if (i == 1) v = 8.0;
  else if (i == 2) v = 2.0;
  else if (i == 3) v = 10.0;
  else if (i == 4) v = 12.0;
  else if (i == 5) v = 4.0;
  else if (i == 6) v = 14.0;
  else if (i == 7) v = 6.0;
  else if (i == 8) v = 3.0;
  else if (i == 9) v = 11.0;
  else if (i == 10) v = 1.0;
  else if (i == 11) v = 9.0;
  else if (i == 12) v = 15.0;
  else if (i == 13) v = 7.0;
  else if (i == 14) v = 13.0;
  else v = 5.0;
  return (v / 16.0) - 0.5;
}

float _nzHash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  vec3 col = inputColor.rgb;
  if (!(col.r >= 0.0 && col.r <= 8.0)) col.r = 0.0;
  if (!(col.g >= 0.0 && col.g <= 8.0)) col.g = 0.0;
  if (!(col.b >= 0.0 && col.b <= 8.0)) col.b = 0.0;

  if (uPs2Strength <= 0.001) {
    outputColor = vec4(col, inputColor.a);
    return;
  }

  // 1) Subtle composite chroma bleed (authentic PS2 composite/component TV warmth — 2 fast taps)
  float bleed = (0.00055 + uPs2Dread * 0.0004) * uPs2Strength;
  float rTap = texture2D(inputBuffer, clamp(uv + vec2(bleed, 0.0), 0.0, 1.0)).r;
  float bTap = texture2D(inputBuffer, clamp(uv - vec2(bleed, 0.0), 0.0, 1.0)).b;
  if (!(rTap >= 0.0 && rTap <= 8.0)) rTap = col.r;
  if (!(bTap >= 0.0 && bTap <= 8.0)) bTap = col.b;
  col.r = mix(col.r, rTap, 0.42 * uPs2Strength);
  col.b = mix(col.b, bTap, 0.36 * uPs2Strength);

  // 2) Convert linear HDR -> display sRGB for authentic PS2/TV-space grading & dithering
  //    (EffectPass converts back linear -> sRGB automatically; eps floor avoids pow(0,x) NaN!)
  vec3 srgb = pow(clamp(col, vec3(0.0001), vec3(1.0)), vec3(1.0 / 2.2));

  // Early-2000s survival-horror grade (Silent Hill 2 / RE Outbreak / Cold Fear)
  float luma = dot(srgb, vec3(0.299, 0.587, 0.114));
  vec3 desat = mix(srgb, vec3(luma), 0.22 + uPs2Dread * 0.12);
  // Subtle milky olive-slate shadow lift (prevents crushed digital blacks!)
  vec3 shadows = desat + vec3(0.018, 0.028, 0.025) * (1.0 - smoothstep(0.0, 0.45, luma));
  // Cool teal shadows -> warm dusty tungsten highlights
  vec3 warmHigh = shadows * mix(vec3(0.95, 1.0, 0.99), vec3(1.06, 1.01, 0.9), smoothstep(0.35, 0.92, luma));
  // Gentle S-curve contrast in sRGB space
  vec3 graded = clamp((warmHigh - 0.5) * 1.05 + 0.5, 0.0, 1.0);
  // Light oxidized sepia cast
  vec3 sepia = vec3(
    dot(graded, vec3(0.393, 0.769, 0.189)),
    dot(graded, vec3(0.349, 0.686, 0.168)),
    dot(graded, vec3(0.272, 0.534, 0.131))
  );
  srgb = mix(graded, sepia, 0.12 * uPs2Strength);

  // 3) Ordered 4x4 Bayer dithering + subtle PS2 16-bit framebuffer quantization (~48-34 levels)
  vec2 pxCoord = gl_FragCoord.xy;
  float bayer = _nzBayer4(pxCoord);
  float levels = mix(56.0, 34.0, clamp(uPs2Dread, 0.0, 1.0));
  vec3 dithered = srgb + bayer * (0.95 / levels);
  srgb = mix(srgb, floor(clamp(dithered, 0.0, 1.0) * levels + 0.5) / levels, 0.55 * uPs2Strength);

  // 4) Soft 480-line CRT scanlines
  float phase = uPs2Motion > 0.5 ? uPs2Time * 1.8 : 0.0;
  float scan = 0.5 + 0.5 * sin(uv.y * 480.0 * 3.14159265 + phase * 0.15);
  float scanAmt = (0.042 + uPs2Dread * 0.022) * uPs2Strength;
  srgb *= 1.0 - scan * scanAmt;

  // 5) Subtle dynamic analog phosphor grain (clean, atmospheric — never harsh static snow)
  float grainT = uPs2Motion > 0.5 ? floor(uPs2Time * 24.0) * 0.17 : 0.0;
  float grain = (_nzHash(pxCoord * 0.75 + grainT) - 0.5) * (0.018 + uPs2Dread * 0.016) * uPs2Strength;
  srgb = clamp(srgb + grain, 0.0, 1.0);

  // Return linear RGB to EffectPass (which handles final output encoding)
  vec3 outLinear = pow(max(srgb, vec3(0.0001)), vec3(2.2));
  outputColor = vec4(mix(inputColor.rgb, outLinear, uPs2Strength), inputColor.a);
}
`;

/**
 * Single fused PS2 survival-horror post-process effect (`pmndrs/postprocessing`).
 * Combines *Silent Hill 2 / RE Outbreak* color grading, 4x4 ordered Bayer dithering,
 * subtle 16-bit quantization, soft 480i/480p scanlines, and 2-tap composite chroma
 * bleed in one pass — zero extra render targets, zero new dependencies, NaN-safe.
 */
export class Ps2Effect extends Effect {
  constructor() {
    super('Ps2Effect', PS2_FRAGMENT, {
      blendFunction: BlendFunction.NORMAL,
      uniforms: new Map<string, Uniform<number>>([
        ['uPs2Strength', new Uniform(1.0)],
        ['uPs2Time', new Uniform(0.0)],
        ['uPs2Dread', new Uniform(0.0)],
        ['uPs2Motion', new Uniform(1.0)],
      ]),
    });
  }

  public setState(strength: number, time: number, dread: number, reducedMotion: boolean): void {
    this.uniforms.get('uPs2Strength')!.value = Math.max(0, Math.min(1, strength));
    this.uniforms.get('uPs2Time')!.value = time;
    this.uniforms.get('uPs2Dread')!.value = Math.max(0, Math.min(1, dread));
    this.uniforms.get('uPs2Motion')!.value = reducedMotion ? 0.0 : 1.0;
  }
}
