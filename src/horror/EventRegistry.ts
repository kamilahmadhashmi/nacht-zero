export type DreadEventKind =
  | 'blackout'
  | 'fog_surge'
  | 'window_apparition'
  | 'freight_movement'
  | 'interrupted_footsteps'
  | 'door_pressure'
  | 'quarantine_curtain'
  | 'chain_movement'
  | 'failed_intercom'
  | 'undercarriage_movement'
  | 'distant_shadow'
  | 'environmental_change';

export interface DreadEventSpec {
  id: DreadEventKind;
  minDurationSec: number;
  maxDurationSec: number;
  cooldownSec: number;
  minTension: number;
  /** Empty array = eligible anywhere */
  zones: readonly string[];
  requiresPowerOff?: boolean;
  requiresSealedDoor?: boolean;
  description: string;
}

/**
 * Full 12-entry contextual horror event registry (original 2 atmospheric events +
 * all 10 Project Dreadnought psychological horror events).
 */
export const DREAD_EVENT_REGISTRY: readonly DreadEventSpec[] = [
  {
    id: 'blackout',
    minDurationSec: 5.0,
    maxDurationSec: 8.5,
    cooldownSec: 42,
    minTension: 0.35,
    zones: [],
    description: 'Facility power dip triggering emergency red strobe and flashlight sputter.',
  },
  {
    id: 'fog_surge',
    minDurationSec: 9.0,
    maxDurationSec: 13.5,
    cooldownSec: 36,
    minTension: 0.25,
    zones: [],
    description: 'Localized cold condensation surge thickening floor-level height fog.',
  },
  {
    id: 'window_apparition',
    minDurationSec: 4.0,
    maxDurationSec: 6.4,
    cooldownSec: 30,
    minTension: 0.22,
    zones: ['bay', 'ward', 'admin', 'yard', 'boxcar'],
    description: 'Isolated-material rigged human apparition behind wired glass or open boxcar doorway.',
  },
  {
    id: 'freight_movement',
    minDurationSec: 3.4,
    maxDurationSec: 4.8,
    cooldownSec: 28,
    minTension: 0.18,
    zones: ['yard', 'boxcar', 'tunnel', 'chamber'],
    description: 'Heavy freight carriage suspension groan and subtle structural shudder.',
  },
  {
    id: 'interrupted_footsteps',
    minDurationSec: 2.8,
    maxDurationSec: 3.4,
    cooldownSec: 22,
    minTension: 0.15,
    zones: [],
    description: 'Spatialized footsteps behind the player that halt abruptly when turned toward.',
  },
  {
    id: 'door_pressure',
    minDurationSec: 2.4,
    maxDurationSec: 3.6,
    cooldownSec: 26,
    minTension: 0.2,
    zones: ['bay', 'ward', 'admin', 'power'],
    requiresSealedDoor: true,
    description: 'Heavy metallic thud and hydraulic rattle against a sealed blast door.',
  },
  {
    id: 'quarantine_curtain',
    minDurationSec: 3.8,
    maxDurationSec: 5.5,
    cooldownSec: 24,
    minTension: 0.14,
    zones: ['ward', 'bay'],
    description: 'Sudden sterile draft rippling Quarantine Ward isolation curtains.',
  },
  {
    id: 'chain_movement',
    minDurationSec: 4.5,
    maxDurationSec: 6.5,
    cooldownSec: 22,
    minTension: 0.12,
    zones: ['bay', 'power', 'yard', 'tunnel'],
    description: 'Overhead draft impulse setting hanging steel chains swinging in unison.',
  },
  {
    id: 'failed_intercom',
    minDurationSec: 3.2,
    maxDurationSec: 4.4,
    cooldownSec: 38,
    minTension: 0.2,
    zones: ['bay', 'ward', 'admin', 'power'],
    description: 'Dead facility PA carrier tone collapsing into filtered radio static.',
  },
  {
    id: 'undercarriage_movement',
    minDurationSec: 2.8,
    maxDurationSec: 4.0,
    cooldownSec: 30,
    minTension: 0.24,
    zones: ['yard', 'boxcar', 'chamber'],
    description: 'Metallic scraping and skittering movement directly beneath the boxcar bogies.',
  },
  {
    id: 'distant_shadow',
    minDurationSec: 4.2,
    maxDurationSec: 5.8,
    cooldownSec: 34,
    minTension: 0.22,
    zones: ['yard', 'boxcar', 'bay', 'tunnel'],
    description: 'Far human-shaped silhouette gliding across the Switchyard fog edge.',
  },
  {
    id: 'environmental_change',
    minDurationSec: 5.0,
    maxDurationSec: 8.0,
    cooldownSec: 48,
    minTension: 0.16,
    zones: [],
    description: 'Subtle state drift (strobing lamp drop, emergency tint shift) between visits.',
  },
];

export const DREAD_EVENT_MAP: Record<DreadEventKind, DreadEventSpec> = Object.fromEntries(
  DREAD_EVENT_REGISTRY.map((e) => [e.id, e])
) as Record<DreadEventKind, DreadEventSpec>;
