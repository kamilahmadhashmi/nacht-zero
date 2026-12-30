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
  | 'environmental_change'
  | 'dead_silence'
  | 'walking_knocks'
  | 'hatch_rattle'
  | 'partition_breath'
  | 'rail_release'
  | 'return_signal'
  // NZ-006: THE WATCHING FACILITY (7 new contextual psychological encounters)
  | 'mimic_footsteps'
  | 'emergency_announcement'
  | 'object_displacement'
  | 'phantom_door'
  | 'distant_distress'
  | 'retreating_silhouette'
  | 'dormant_alert'
  | 'stalker_trail';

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
  /** True when the encounter relies on leaving & returning to a zone */
  requiresRoomRevisit?: boolean;
  /** True when the encounter requires player motion to trigger mimic footsteps */
  requiresMovement?: boolean;
  description: string;
}

/**
 * Full 26-entry contextual horror event registry (original 18 Dreadnought/Nightmare events +
 * 8 NZ-006 Watching Facility psychological encounters; zero duplicates).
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
    minDurationSec: 4.5,
    maxDurationSec: 7.2,
    cooldownSec: 28,
    minTension: 0.16,
    zones: ['bay', 'ward', 'admin', 'yard', 'boxcar'],
    description: 'Observation-window figure that vanishes the instant the player looks away after seeing it.',
  },
  {
    id: 'freight_movement',
    minDurationSec: 3.6,
    maxDurationSec: 5.0,
    cooldownSec: 26,
    minTension: 0.14,
    zones: ['yard', 'boxcar', 'tunnel', 'chamber', 'bay'],
    description: 'Heavy movement, interior pounding impacts & suspension shudder inside sealed railway carriages.',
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
  {
    id: 'dead_silence',
    minDurationSec: 3.6,
    maxDurationSec: 5.8,
    cooldownSec: 44,
    minTension: 0.24,
    zones: [],
    description: 'Ventilation and machinery hum abruptly die away, leaving a distant metallic reply.',
  },
  {
    id: 'walking_knocks',
    minDurationSec: 3.0,
    maxDurationSec: 4.2,
    cooldownSec: 32,
    minTension: 0.18,
    zones: ['bay', 'ward', 'admin', 'power', 'tunnel'],
    description: 'A line of uneven hollow knocks moves across the wall behind the observer.',
  },
  {
    id: 'hatch_rattle',
    minDurationSec: 2.2,
    maxDurationSec: 3.5,
    cooldownSec: 36,
    minTension: 0.2,
    zones: ['bay', 'ward', 'power', 'tunnel'],
    description: 'A loose overhead ventilation hatch slams and rattles in two staggered bursts.',
  },
  {
    id: 'partition_breath',
    minDurationSec: 2.8,
    maxDurationSec: 4.2,
    cooldownSec: 29,
    minTension: 0.16,
    zones: ['ward', 'admin', 'bay'],
    description: 'Slow damp inhalation from behind the wired-glass partition that cuts out when looked at.',
  },
  {
    id: 'rail_release',
    minDurationSec: 3.4,
    maxDurationSec: 4.6,
    cooldownSec: 40,
    minTension: 0.22,
    zones: ['yard', 'boxcar', 'vault', 'bay'],
    description: 'Compressed rail air brakes hiss open followed by heavy steel coupler slams.',
  },
  {
    id: 'return_signal',
    minDurationSec: 3.5,
    maxDurationSec: 5.2,
    cooldownSec: 55,
    minTension: 0.26,
    zones: ['ward', 'admin', 'boxcar'],
    description: 'A dead dispatch channel crackles briefly with a distorted answering tone.',
  },
  // --- NZ-006: THE WATCHING FACILITY ---
  {
    id: 'mimic_footsteps',
    minDurationSec: 4.2,
    maxDurationSec: 6.2,
    cooldownSec: 28,
    minTension: 0.12,
    zones: [],
    requiresMovement: true,
    description: 'Delayed echo footsteps imitating player movement, then continuing 2-3 extra steps after stopping.',
  },
  {
    id: 'emergency_announcement',
    minDurationSec: 5.2,
    maxDurationSec: 6.8,
    cooldownSec: 46,
    minTension: 0.18,
    zones: ['bay', 'ward', 'admin', 'power', 'yard'],
    description: 'Distorted PA evacuation chime & garbled radio cadence cut abruptly mid-word into unexplained silence.',
  },
  {
    id: 'object_displacement',
    minDurationSec: 1.5,
    maxDurationSec: 2.5,
    cooldownSec: 32,
    minTension: 0.1,
    zones: ['bay', 'ward', 'admin', 'power'],
    requiresRoomRevisit: true,
    description: 'Grounded facility props physically shift/rotate between room visits (never while watched).',
  },
  {
    id: 'phantom_door',
    minDurationSec: 4.8,
    maxDurationSec: 6.5,
    cooldownSec: 38,
    minTension: 0.15,
    zones: ['bay', 'ward', 'admin', 'power', 'yard'],
    description: 'A nearby non-progression utility door behind the player slowly creaks ajar outside camera frustum.',
  },
  {
    id: 'distant_distress',
    minDurationSec: 4.0,
    maxDurationSec: 5.6,
    cooldownSec: 44,
    minTension: 0.18,
    zones: ['bay', 'ward', 'admin', 'power', 'yard', 'boxcar'],
    description: 'Muffled distant human distress and desperate knocking originating from inaccessible sealed rooms.',
  },
  {
    id: 'retreating_silhouette',
    minDurationSec: 5.0,
    maxDurationSec: 7.5,
    cooldownSec: 34,
    minTension: 0.16,
    zones: ['bay', 'ward', 'admin', 'yard', 'tunnel'],
    description: 'Peripheral human silhouette that retreats backward into darkness when illuminated by flashlight.',
  },
  {
    id: 'dormant_alert',
    minDurationSec: 4.6,
    maxDurationSec: 6.6,
    cooldownSec: 36,
    minTension: 0.14,
    zones: ['bay', 'ward', 'power'],
    description: 'Apparently dormant infected husk slumps motionless until approached, then lifts its head toward the player.',
  },
  {
    id: 'stalker_trail',
    minDurationSec: 2.0,
    maxDurationSec: 3.0,
    cooldownSec: 30,
    minTension: 0.1,
    zones: [],
    description: 'Fresh wet bloody bootprints and drag marks appear along the path the player just exited.',
  },
];

export const DREAD_EVENT_MAP: Record<DreadEventKind, DreadEventSpec> = Object.fromEntries(
  DREAD_EVENT_REGISTRY.map((e) => [e.id, e])
) as Record<DreadEventKind, DreadEventSpec>;
