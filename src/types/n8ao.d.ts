declare module 'n8ao' {
  import type { Pass } from 'postprocessing';
  import type * as THREE from 'three';

  export interface N8AOConfiguration {
    aoSamples: number;
    denoiseSamples: number;
    denoiseRadius: number;
    aoRadius: number;
    distanceFalloff: number;
    intensity: number;
    color: THREE.Color;
    halfRes: boolean;
    depthAwareUpsampling: boolean;
    screenSpaceRadius: boolean;
    transparencyAware: boolean;
    gammaCorrection: boolean;
    accumulate: boolean;
    pdRadius: number;
    pdLumaPhi: number;
    pdDepthPhi: number;
    pdNormalPhi: number;
    pdRings: number;
    pdSamples: number;
  }

  export class N8AOPostPass extends Pass {
    public configuration: N8AOConfiguration;
    constructor(scene: THREE.Scene, camera: THREE.Camera, width?: number, height?: number);
    public setQualityMode(mode: 'Performance' | 'Low' | 'Medium' | 'High' | 'Ultra'): void;
    public setSize(width: number, height: number): void;
    public dispose(): void;
  }
}
