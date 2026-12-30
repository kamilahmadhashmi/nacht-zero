import { DEFAULT_SETTINGS } from './constants';
import type { DifficultyId, FrameCap, GameSettings, GraphicsQuality, HorrorIntensity, LeaderboardEntry, MapId, VisualStyle } from './types';

const SETTINGS_KEY = 'nacht_zero_settings_v1';
const LEADERBOARD_KEY = 'nacht_zero_leaderboard_v1';
const MAX_LEADERBOARD = 10;

const VALID_MAPS: MapId[] = ['depot'];
const VALID_DIFFS: DifficultyId[] = ['recruit', 'soldier', 'nightmare'];
const VALID_GFX: GraphicsQuality[] = ['auto', 'low', 'medium', 'high', 'cinematic'];
const VALID_CAPS: FrameCap[] = ['30', '60', 'uncapped'];
const VALID_INTENSITY: HorrorIntensity[] = ['full', 'moderate', 'reduced'];
const VALID_STYLES: VisualStyle[] = ['ps2', 'modern'];

export function sanitizeSettings(raw: unknown): GameSettings {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_SETTINGS };
  const obj = raw as Record<string, unknown>;
  const clampNum = (v: unknown, min: number, max: number, fallback: number): number =>
    typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;

  return {
    sensitivity: clampNum(obj.sensitivity, 0.2, 3.0, DEFAULT_SETTINGS.sensitivity),
    fov: clampNum(obj.fov, 60, 100, DEFAULT_SETTINGS.fov),
    invertY: typeof obj.invertY === 'boolean' ? obj.invertY : DEFAULT_SETTINGS.invertY,
    masterVolume: clampNum(obj.masterVolume, 0, 1, DEFAULT_SETTINGS.masterVolume),
    sfxVolume: clampNum(obj.sfxVolume, 0, 1, DEFAULT_SETTINGS.sfxVolume),
    creatureVolume: clampNum(obj.creatureVolume, 0, 1, DEFAULT_SETTINGS.creatureVolume ?? 0.85),
    ambienceVolume: clampNum(obj.ambienceVolume, 0, 1, DEFAULT_SETTINGS.ambienceVolume),
    uiVolume: clampNum(obj.uiVolume, 0, 1, DEFAULT_SETTINGS.uiVolume),
    musicVolume: clampNum(obj.musicVolume, 0, 1, DEFAULT_SETTINGS.musicVolume),
    muted: typeof obj.muted === 'boolean' ? obj.muted : DEFAULT_SETTINGS.muted,
    audioReducedIntensity: typeof obj.audioReducedIntensity === 'boolean' ? obj.audioReducedIntensity : Boolean(DEFAULT_SETTINGS.audioReducedIntensity),
    directionalCaptions: typeof obj.directionalCaptions === 'boolean' ? obj.directionalCaptions : Boolean(DEFAULT_SETTINGS.directionalCaptions),
    graphics: VALID_GFX.includes(obj.graphics as GraphicsQuality)
      ? (obj.graphics as GraphicsQuality)
      : DEFAULT_SETTINGS.graphics,
    frameCap: VALID_CAPS.includes(obj.frameCap as FrameCap)
      ? (obj.frameCap as FrameCap)
      : DEFAULT_SETTINGS.frameCap,
    horrorIntensity: VALID_INTENSITY.includes(obj.horrorIntensity as HorrorIntensity)
      ? (obj.horrorIntensity as HorrorIntensity)
      : DEFAULT_SETTINGS.horrorIntensity,
    visualStyle: VALID_STYLES.includes(obj.visualStyle as VisualStyle)
      ? (obj.visualStyle as VisualStyle)
      : DEFAULT_SETTINGS.visualStyle,
    showCrosshair: typeof obj.showCrosshair === 'boolean' ? obj.showCrosshair : DEFAULT_SETTINGS.showCrosshair,
    reducedMotion: typeof obj.reducedMotion === 'boolean' ? obj.reducedMotion : DEFAULT_SETTINGS.reducedMotion,
    reducedFlashing: typeof obj.reducedFlashing === 'boolean' ? obj.reducedFlashing : Boolean(DEFAULT_SETTINGS.reducedFlashing),
    brightness: clampNum(obj.brightness, 0.65, 1.45, DEFAULT_SETTINGS.brightness ?? 1.0),
    touchSensitivity: clampNum(obj.touchSensitivity, 0.5, 2.0, DEFAULT_SETTINGS.touchSensitivity ?? 1.0),
    difficulty: VALID_DIFFS.includes(obj.difficulty as DifficultyId)
      ? (obj.difficulty as DifficultyId)
      : DEFAULT_SETTINGS.difficulty,
    mapId: VALID_MAPS.includes(obj.mapId as MapId) ? (obj.mapId as MapId) : DEFAULT_SETTINGS.mapId,
  };
}

export function loadSettings(): GameSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = sanitizeSettings(JSON.parse(raw));
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return { ...parsed, reducedMotion: true };
    }
    return parsed;
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: GameSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(sanitizeSettings(settings)));
  } catch {
    // ignore storage quota / privacy errors
  }
}

export function loadLeaderboard(): LeaderboardEntry[] {
  try {
    const raw = localStorage.getItem(LEADERBOARD_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((e): e is LeaderboardEntry => {
        if (!e || typeof e !== 'object') return false;
        return (
          typeof e.round === 'number' &&
          typeof e.kills === 'number' &&
          typeof e.score === 'number' &&
          VALID_MAPS.includes(e.mapId) &&
          VALID_DIFFS.includes(e.difficulty)
        );
      })
      .sort((a, b) => b.round - a.round || b.score - a.score)
      .slice(0, MAX_LEADERBOARD);
  } catch {
    return [];
  }
}

export function recordLeaderboardEntry(entry: Omit<LeaderboardEntry, 'id' | 'date'>): {
  list: LeaderboardEntry[];
  isNewHighScore: boolean;
} {
  const existing = loadLeaderboard();
  const prevBest = existing.length > 0 ? existing[0].score : 0;
  const full: LeaderboardEntry = {
    ...entry,
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    date: new Date().toISOString().slice(0, 10),
  };
  const next = [...existing, full]
    .sort((a, b) => b.round - a.round || b.score - a.score)
    .slice(0, MAX_LEADERBOARD);
  try {
    localStorage.setItem(LEADERBOARD_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
  return {
    list: next,
    isNewHighScore: full.score > prevBest && full.score > 0,
  };
}
