import type { WeaponId } from '../game/types';

export interface WeaponAudioProfile {
  id: WeaponId;
  displayName: string;
  /** Distinct primary firing recording URL(s) — never shared across two different weapons */
  fireSamples: string[];
  /** Optional secondary body/layer recording blended on every shot for weight & character */
  layerSample?: string;
  layerGain?: number;
  /** Optional slice start/duration (seconds) when layering a loop/burst recording */
  layerOffset?: number;
  layerDuration?: number;
  /** Primary reload recording (or stage-specific samples) */
  reloadSample?: string;
  reloadGain?: number;
  /** Mechanical action Foley (bolt cycle, pump rack, slide snap, drum latch, relay) */
  mechSample: string;
  mechGain: number;
  /** Empty magazine / dry-fire click */
  dryClickSample: string;
  /** Base volume (pre-master/SFX bus) */
  fireGain: number;
  /** Subtle playbackRate variation range (+/-) so rapid fire never sounds robotic */
  pitchJitter: number;
  /** Low-end punch frequency/gain synthesized underneath the real recording for sub-weight */
  subFreq: number;
  subDecay: number;
  subGain: number;
  /** Near-field lowpass brightness (Hz); attenuated further by distance & occlusion */
  nearFilterHz: number;
  /** Indoor/outdoor reverb send scale */
  reverbSend: number;
  /** Reference distance & max distance for 3D falloff */
  refDist: number;
  maxDist: number;
  /** Delayed shell casing ejection clink (false for energy weapons) */
  ejectsCasing: boolean;
  casingDelayMs: number;
  /** Tail synth fallback params if sample fails to load */
  fallbackDur: number;
  fallbackPitch: number;
  description: string;
}

/**
 * Dedicated acoustic identity for every weapon in NACHT ZERO.
 * ZERO shared primary gunshot recordings across distinct weapons.
 * All files are verified CC0 1.0 or CC BY 4.0 (see AUDIO_IMPLEMENTATION_REPORT.md).
 */
export const WEAPON_AUDIO_PROFILES: Record<WeaponId, WeaponAudioProfile> = {
  ironhand: {
    id: 'ironhand',
    displayName: 'IRONHAND M11',
    fireSamples: ['./audio/weapons/ironhand_shot.ogg'],
    reloadSample: './audio/weapons/ironhand_reload.ogg',
    reloadGain: 0.72,
    mechSample: './audio/weapons/mech_click_on.ogg',
    mechGain: 0.45,
    dryClickSample: './audio/weapons/mech_click_off.ogg',
    fireGain: 0.62,
    pitchJitter: 0.035,
    subFreq: 112,
    subDecay: 0.085,
    subGain: 0.24,
    nearFilterHz: 11500,
    reverbSend: 0.34,
    refDist: 6,
    maxDist: 55,
    ejectsCasing: true,
    casingDelayMs: 360,
    fallbackDur: 0.13,
    fallbackPitch: 190,
    description: 'Sharp, compact semi-auto pistol report with snappy slide transient.',
  },
  stahl: {
    id: 'stahl',
    displayName: 'STAHL K98',
    fireSamples: ['./audio/weapons/stahl_shot.ogg'],
    reloadSample: './audio/weapons/stahl_reload.ogg',
    reloadGain: 0.78,
    mechSample: './audio/weapons/mech_lever_1.ogg',
    mechGain: 0.56,
    dryClickSample: './audio/weapons/mech_click_off.ogg',
    fireGain: 0.78,
    pitchJitter: 0.025,
    subFreq: 86,
    subDecay: 0.19,
    subGain: 0.34,
    nearFilterHz: 10500,
    reverbSend: 0.56,
    refDist: 9,
    maxDist: 85,
    ejectsCasing: true,
    casingDelayMs: 580,
    fallbackDur: 0.28,
    fallbackPitch: 160,
    description: 'Heavy high-caliber rifle crack with long ringing tail and mechanical bolt/lever throw.',
  },
  viper: {
    id: 'viper',
    displayName: 'VIPER MP-40',
    fireSamples: ['./audio/weapons/viper_shot.ogg'],
    reloadSample: './audio/weapons/valkyrie_reload.ogg',
    reloadGain: 0.64,
    mechSample: './audio/weapons/mech_lock_1.ogg',
    mechGain: 0.42,
    dryClickSample: './audio/weapons/mech_click_off.ogg',
    fireGain: 0.52,
    pitchJitter: 0.045,
    subFreq: 128,
    subDecay: 0.065,
    subGain: 0.18,
    nearFilterHz: 12200,
    reverbSend: 0.28,
    refDist: 6,
    maxDist: 50,
    ejectsCasing: true,
    casingDelayMs: 280,
    fallbackDur: 0.1,
    fallbackPitch: 235,
    description: 'Light, tight, crisp SMG cyclic pop engineered for rapid-fire readability.',
  },
  trencher: {
    id: 'trencher',
    displayName: 'TRENCHER M97',
    fireSamples: ['./audio/weapons/trencher_shot.ogg'],
    layerSample: './audio/weapons/trencher_boom.ogg',
    layerGain: 0.46,
    reloadSample: './audio/weapons/trencher_reload.ogg',
    reloadGain: 0.85,
    mechSample: './audio/weapons/mech_lever_1.ogg',
    mechGain: 0.62,
    dryClickSample: './audio/weapons/mech_click_off.ogg',
    fireGain: 0.84,
    pitchJitter: 0.03,
    subFreq: 68,
    subDecay: 0.24,
    subGain: 0.44,
    nearFilterHz: 8800,
    reverbSend: 0.58,
    refDist: 8,
    maxDist: 70,
    ejectsCasing: true,
    casingDelayMs: 520,
    fallbackDur: 0.34,
    fallbackPitch: 120,
    description: 'Deep, forceful 12-gauge pump blast layered with low chest boom and heavy slide rack.',
  },
  valkyrie: {
    id: 'valkyrie',
    displayName: 'VALKYRIE STG',
    fireSamples: ['./audio/weapons/valkyrie_shot.ogg'],
    reloadSample: './audio/weapons/valkyrie_reload.ogg',
    reloadGain: 0.78,
    mechSample: './audio/weapons/valkyrie_click.ogg',
    mechGain: 0.52,
    dryClickSample: './audio/weapons/valkyrie_click.ogg',
    fireGain: 0.66,
    pitchJitter: 0.038,
    subFreq: 98,
    subDecay: 0.11,
    subGain: 0.26,
    nearFilterHz: 11000,
    reverbSend: 0.42,
    refDist: 7,
    maxDist: 72,
    ejectsCasing: true,
    casingDelayMs: 340,
    fallbackDur: 0.16,
    fallbackPitch: 180,
    description: 'Crisp intermediate assault rifle bark with strong individual shot definition.',
  },
  buzzsaw: {
    id: 'buzzsaw',
    displayName: 'BUZZSAW 71',
    fireSamples: ['./audio/weapons/buzzsaw_shot.ogg'],
    layerSample: './audio/weapons/buzzsaw_ppsh.ogg',
    layerGain: 0.22,
    layerOffset: 0.08,
    layerDuration: 0.095,
    reloadSample: './audio/weapons/mech_lock_2.ogg',
    reloadGain: 0.62,
    mechSample: './audio/weapons/mech_lock_1.ogg',
    mechGain: 0.5,
    dryClickSample: './audio/weapons/mech_click_off.ogg',
    fireGain: 0.5,
    pitchJitter: 0.048,
    subFreq: 118,
    subDecay: 0.06,
    subGain: 0.17,
    nearFilterHz: 12800,
    reverbSend: 0.26,
    refDist: 6,
    maxDist: 56,
    ejectsCasing: true,
    casingDelayMs: 240,
    fallbackDur: 0.085,
    fallbackPitch: 260,
    description: 'Frantic high-RPM drum SMG blending Thompson report with real PPSh-41 chatter slice.',
  },
  wraith: {
    id: 'wraith',
    displayName: 'WRAITH MG-42',
    fireSamples: ['./audio/weapons/wraith_shot.ogg'],
    layerSample: './audio/weapons/wraith_crack.ogg',
    layerGain: 0.48,
    reloadSample: './audio/weapons/wraith_reload.ogg',
    reloadGain: 0.78,
    mechSample: './audio/weapons/mech_lever_1.ogg',
    mechGain: 0.66,
    dryClickSample: './audio/weapons/mech_click_off.ogg',
    fireGain: 0.72,
    pitchJitter: 0.032,
    subFreq: 64,
    subDecay: 0.18,
    subGain: 0.36,
    nearFilterHz: 8600,
    reverbSend: 0.52,
    refDist: 9,
    maxDist: 82,
    ejectsCasing: true,
    casingDelayMs: 420,
    fallbackDur: 0.2,
    fallbackPitch: 140,
    description: 'Heavy thunderous suppression blast with thick sub-bass body and weighty metallic breech.',
  },
  solaris: {
    id: 'solaris',
    displayName: 'SOLARIS RAY-X',
    fireSamples: ['./audio/weapons/solaris_shot.ogg'],
    layerSample: './audio/weapons/plasma_hiss.ogg',
    layerGain: 0.2,
    layerOffset: 0.0,
    layerDuration: 0.24,
    reloadSample: './audio/weapons/plasma_hiss.ogg',
    reloadGain: 0.42,
    mechSample: './audio/weapons/mech_click_on.ogg',
    mechGain: 0.46,
    dryClickSample: './audio/weapons/mech_click_off.ogg',
    fireGain: 0.62,
    pitchJitter: 0.03,
    subFreq: 142,
    subDecay: 0.18,
    subGain: 0.28,
    nearFilterHz: 14000,
    reverbSend: 0.46,
    refDist: 8,
    maxDist: 68,
    ejectsCasing: false,
    casingDelayMs: 0,
    fallbackDur: 0.22,
    fallbackPitch: 980,
    description: 'Retro-futurist plasma discharge with harmonic capacitor sweep and thermal hiss vent.',
  },
  volt: {
    id: 'volt',
    displayName: 'TESLA-9 VOLT',
    fireSamples: ['./audio/weapons/volt_thump.ogg'],
    layerSample: './audio/ambience/creepy_impact.ogg',
    layerGain: 0.32,
    layerOffset: 0.0,
    layerDuration: 0.42,
    reloadSample: './audio/foley/elec_box.ogg',
    reloadGain: 0.68,
    mechSample: './audio/weapons/mech_click_on.ogg',
    mechGain: 0.56,
    dryClickSample: './audio/weapons/mech_click_off.ogg',
    fireGain: 0.78,
    pitchJitter: 0.028,
    subFreq: 56,
    subDecay: 0.34,
    subGain: 0.42,
    nearFilterHz: 13500,
    reverbSend: 0.62,
    refDist: 10,
    maxDist: 90,
    ejectsCasing: false,
    casingDelayMs: 0,
    fallbackDur: 0.4,
    fallbackPitch: 140,
    description: 'Electrostatic thunderclap discharge with arcing coil crackle and heavy ionized tail.',
  },
};
