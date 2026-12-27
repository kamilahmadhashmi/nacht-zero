declare module 'resonance-audio' {
  export interface RoomDimensions {
    width: number;
    height: number;
    depth: number;
  }

  export type RoomMaterial =
    | 'transparent'
    | 'acoustic-ceiling-tiles'
    | 'brick-bare'
    | 'brick-painted'
    | 'concrete-block-coarse'
    | 'concrete-block-painted'
    | 'curtain-heavy'
    | 'fiber-glass-insulation'
    | 'glass-thin'
    | 'glass-thick'
    | 'grass'
    | 'linoleum-on-concrete'
    | 'marble'
    | 'metal'
    | 'parquet-on-concrete'
    | 'plaster-rough'
    | 'plaster-smooth'
    | 'plywood-panel'
    | 'polished-concrete-or-tile'
    | 'sheet-rock'
    | 'water-or-ice-surface'
    | 'wood-ceiling'
    | 'wood-panel'
    | 'uniform';

  export interface RoomMaterials {
    left: RoomMaterial;
    right: RoomMaterial;
    front: RoomMaterial;
    back: RoomMaterial;
    down: RoomMaterial;
    up: RoomMaterial;
  }

  export interface ResonanceSourceOptions {
    position?: number[];
    forward?: number[];
    up?: number[];
    minDistance?: number;
    maxDistance?: number;
    rolloff?: 'logarithmic' | 'linear' | 'none';
    gain?: number;
    alpha?: number;
    sharpness?: number;
    sourceWidth?: number;
  }

  export interface ResonanceSource {
    input: GainNode;
    setPosition(x: number, y: number, z: number): void;
    setRolloff(rolloff: 'logarithmic' | 'linear' | 'none'): void;
    setMinDistance(minDistance: number): void;
    setMaxDistance(maxDistance: number): void;
    setGain(gain: number): void;
  }

  export interface ResonanceAudioOptions {
    ambisonicOrder?: number;
    listenerPosition?: number[];
    listenerForward?: number[];
    listenerUp?: number[];
    dimensions?: RoomDimensions;
    materials?: RoomMaterials;
    speedOfSound?: number;
  }

  export default class ResonanceAudio {
    output: GainNode;
    ambisonicInput: AudioNode;
    ambisonicOutput: GainNode;
    constructor(context: AudioContext, options?: ResonanceAudioOptions);
    createSource(options?: ResonanceSourceOptions): ResonanceSource;
    setAmbisonicOrder(ambisonicOrder: number): void;
    setRoomProperties(dimensions: RoomDimensions, materials: RoomMaterials): void;
    setListenerPosition(x: number, y: number, z: number): void;
    setListenerOrientation(
      forwardX: number,
      forwardY: number,
      forwardZ: number,
      upX: number,
      upY: number,
      upZ: number
    ): void;
    setSpeedOfSound(speedOfSound: number): void;
  }
}
