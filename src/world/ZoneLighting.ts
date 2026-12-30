import type { FacilityZoneId } from '../audio/DeadAirAcoustics';

export interface ZoneLightingProfile {
  id: FacilityZoneId;
  name: string;
  ambientColor: number;
  ambientIntensity: number;
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  fogColorBias: number;
  fogDensityMult: number;
  flashlightColor: number;
  flashlightIntensity: number;
  flashlightAngle: number;
  flashlightDistance: number;
}

/**
 * Distinct cinematic lighting & physically motivated flashlight response for all 8 core facility zones.
 * Tuned for strong chiaroscuro depth, warm/cool separation, and controlled wall highlights
 * without sacrificing navigation or combat readability.
 */
export const ZONE_LIGHTING: Record<FacilityZoneId, ZoneLightingProfile> = {
  ward: {
    id: 'ward',
    name: 'QUARANTINE WARD',
    ambientColor: 0x2c3e45,
    ambientIntensity: 0.34,
    hemiSky: 0x567782,
    hemiGround: 0x161412,
    hemiIntensity: 0.29,
    fogColorBias: 0x101c20,
    fogDensityMult: 1.18,
    flashlightColor: 0xcfe4f0, // cold clinical LED piercing damp tile haze
    flashlightIntensity: 5.8,
    flashlightAngle: 0.54,
    flashlightDistance: 25,
  },
  admin: {
    id: 'admin',
    name: 'DISPATCH OFFICE',
    ambientColor: 0x3b342b,
    ambientIntensity: 0.38,
    hemiSky: 0x6e6050,
    hemiGround: 0x1b1713,
    hemiIntensity: 0.31,
    fogColorBias: 0x161310,
    fogDensityMult: 1.02,
    flashlightColor: 0xe6cfa8,
    flashlightIntensity: 5.3,
    flashlightAngle: 0.6,
    flashlightDistance: 22,
  },
  power: {
    id: 'power',
    name: 'GENERATOR HALL',
    ambientColor: 0x3d2e20,
    ambientIntensity: 0.3,
    hemiSky: 0x7a5734,
    hemiGround: 0x16110c,
    hemiIntensity: 0.26,
    fogColorBias: 0x17110c,
    fogDensityMult: 1.2,
    flashlightColor: 0xedcb95, // warm tungsten against dark iron & oil haze
    flashlightIntensity: 6.1,
    flashlightAngle: 0.55,
    flashlightDistance: 25,
  },
  bay: {
    id: 'bay',
    name: 'LOADING BAY 04',
    ambientColor: 0x32373e,
    ambientIntensity: 0.41,
    hemiSky: 0x5d6978,
    hemiGround: 0x191815,
    hemiIntensity: 0.34,
    fogColorBias: 0x101419,
    fogDensityMult: 1.08,
    flashlightColor: 0xdfd0b4,
    flashlightIntensity: 5.6,
    flashlightAngle: 0.6,
    flashlightDistance: 27,
  },
  boxcar: {
    id: 'boxcar',
    name: 'CONTAINMENT BOXCAR',
    ambientColor: 0x2a211d,
    ambientIntensity: 0.24,
    hemiSky: 0x4d3a30,
    hemiGround: 0x100c0a,
    hemiIntensity: 0.2,
    fogColorBias: 0x100b09,
    fogDensityMult: 1.32,
    flashlightColor: 0xeac594, // tight claustrophobic beam inside steel carriage
    flashlightIntensity: 6.8,
    flashlightAngle: 0.46,
    flashlightDistance: 20,
  },
  tunnel: {
    id: 'tunnel',
    name: 'MAINTENANCE TUNNEL',
    ambientColor: 0x212a2f,
    ambientIntensity: 0.25,
    hemiSky: 0x3d4e55,
    hemiGround: 0x0e1112,
    hemiIntensity: 0.21,
    fogColorBias: 0x0b1114,
    fogDensityMult: 1.28,
    flashlightColor: 0xc9dbe3, // narrow cold steel conduit beam
    flashlightIntensity: 6.4,
    flashlightAngle: 0.47,
    flashlightDistance: 23,
  },
  vault: {
    id: 'vault',
    name: 'CONTAINMENT CHAMBER',
    ambientColor: 0x233334,
    ambientIntensity: 0.28,
    hemiSky: 0x3f5e61,
    hemiGround: 0x0f1413,
    hemiIntensity: 0.24,
    fogColorBias: 0x0b1416,
    fogDensityMult: 1.24,
    flashlightColor: 0xc2e0df, // restrained sterile reflection (prevents brick hotspot blowout)
    flashlightIntensity: 5.4,
    flashlightAngle: 0.56,
    flashlightDistance: 22,
  },
  yard: {
    id: 'yard',
    name: 'ASHEN SWITCHYARD',
    ambientColor: 0x2a3344,
    ambientIntensity: 0.36,
    hemiSky: 0x526585,
    hemiGround: 0x141716,
    hemiIntensity: 0.32,
    fogColorBias: 0x0e131c,
    fogDensityMult: 1.14,
    flashlightColor: 0xe2d3b8, // moonlit exterior mist scatter
    flashlightIntensity: 5.9,
    flashlightAngle: 0.62,
    flashlightDistance: 30,
  },
};

export function resolveZoneLighting(zoneId: string): ZoneLightingProfile {
  if (zoneId === 'chamber' || zoneId === 'containment') return ZONE_LIGHTING.vault;
  if (zoneId === 'switchyard') return ZONE_LIGHTING.yard;
  if (zoneId === 'sewers' || zoneId === 'cistern' || zoneId === 'sump' || zoneId === 'crosstunnel' || zoneId === 'airlock') {
    return ZONE_LIGHTING.tunnel;
  }
  return ZONE_LIGHTING[zoneId as FacilityZoneId] ?? ZONE_LIGHTING.bay;
}
