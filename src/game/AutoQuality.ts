import type { GraphicsQuality } from './types';

export type ResolvedTier = 'low' | 'medium' | 'high';

export interface ResolutionBudget {
  label: string;
  maxPixels: number;
}

/** Descending internal pixel budgets (maintains exact aspect ratio; CSS UI stays native crisp!) */
export const RESOLUTION_BUDGETS: readonly ResolutionBudget[] = [
  { label: '1080p', maxPixels: 1920 * 1080 },
  { label: '900p', maxPixels: 1600 * 900 },
  { label: '720p', maxPixels: 1280 * 720 },
  { label: '600p', maxPixels: 1066 * 600 },
  { label: '540p', maxPixels: 960 * 540 },
];

export const WINDOW_DURATION_SEC = 2.0;
export const OVERLOAD_WINDOWS_TO_DROP = 2;
export const HEADROOM_SECONDS_TO_RAISE = 15.0;
export const COOLDOWN_AFTER_CHANGE_SEC = 8.0;
export const ROLLBACK_LOCKOUT_SEC = 30.0;

/**
 * Computes a renderer pixelRatio that never exceeds the target internal pixel budget
 * and never exceeds `maxDpr`, keeping HUD/crosshair crisp at native CSS resolution.
 */
export function computeBudgetPixelRatio(
  cssWidth: number,
  cssHeight: number,
  maxPixels: number,
  deviceDpr: number,
  maxDpr = 2.0
): number {
  const w = Math.max(1, cssWidth);
  const h = Math.max(1, cssHeight);
  const safeDpr = Math.min(maxDpr, Math.max(1, deviceDpr || 1));
  const fullPixels = w * h * safeDpr * safeDpr;
  if (fullPixels <= maxPixels) return safeDpr;
  const scale = Math.sqrt(maxPixels / Math.max(1, w * h));
  return Math.max(0.5, Math.min(safeDpr, scale));
}

export interface AutoStepState {
  tier: ResolvedTier;
  budgetIndex: number;
}

export interface AutoChangeEvent {
  changed: boolean;
  reason: 'overload' | 'headroom' | 'rollback' | 'none';
  tier: ResolvedTier;
  budgetIndex: number;
  budgetLabel: string;
}

/**
 * Deterministic, hysteresis-protected Auto quality governor.
 * - Starts conservatively at `medium` (Balanced) + `720p` budget (index 2) — zero startup hitch!
 * - Drops ONE step after 2 consecutive overloaded 2-second windows.
 * - Raises ONE step only after >= 15s sustained headroom & cooldown expiry.
 * - Automatically rolls back a failed upgrade and locks out further upgrades for 30s (zero oscillation).
 * - Never reacts to hidden tabs, loading, resizing, or shader warm-up.
 */
export class AutoQualityGovernor {
  public tier: ResolvedTier = 'medium';
  public budgetIndex = 2; // 1280x720 conservative start for unknown laptops

  private windowElapsed = 0;
  private windowFrames = 0;
  private windowOver50 = 0;
  private overloadStreak = 0;
  private headroomSec = 0;
  private cooldownSec = 4.0;
  private upgradeLockoutSec = 0;
  private lastUpgradeFrom: AutoStepState | null = null;
  private timeSinceUpgrade = 999;

  public reset(): void {
    this.tier = 'medium';
    this.budgetIndex = 2;
    this.windowElapsed = 0;
    this.windowFrames = 0;
    this.windowOver50 = 0;
    this.overloadStreak = 0;
    this.headroomSec = 0;
    this.cooldownSec = 4.0;
    this.upgradeLockoutSec = 0;
    this.lastUpgradeFrom = null;
    this.timeSinceUpgrade = 999;
  }

  public get currentBudget(): ResolutionBudget {
    return RESOLUTION_BUDGETS[this.budgetIndex] ?? RESOLUTION_BUDGETS[2];
  }

  public recordFrame(dtSec: number, targetFps: number, pausedOrWarming: boolean): AutoChangeEvent {
    const noChange: AutoChangeEvent = {
      changed: false,
      reason: 'none',
      tier: this.tier,
      budgetIndex: this.budgetIndex,
      budgetLabel: this.currentBudget.label,
    };
    if (pausedOrWarming || !Number.isFinite(dtSec) || dtSec <= 0 || dtSec > 0.5) {
      return noChange;
    }

    this.cooldownSec = Math.max(0, this.cooldownSec - dtSec);
    this.upgradeLockoutSec = Math.max(0, this.upgradeLockoutSec - dtSec);
    this.timeSinceUpgrade += dtSec;

    this.windowElapsed += dtSec;
    this.windowFrames += 1;
    if (dtSec > 0.05) this.windowOver50 += 1;

    if (this.windowElapsed < WINDOW_DURATION_SEC) return noChange;

    const avgFps = this.windowFrames / Math.max(0.001, this.windowElapsed);
    const over50Rate = this.windowOver50 / Math.max(1, this.windowFrames);
    const windowDur = this.windowElapsed;

    this.windowElapsed = 0;
    this.windowFrames = 0;
    this.windowOver50 = 0;

    const overloaded = avgFps < targetFps * 0.84 || over50Rate > 0.12;
    const hasHeadroom = avgFps >= targetFps * 0.96 && over50Rate < 0.02;

    if (overloaded) {
      this.headroomSec = 0;
      this.overloadStreak += 1;

      // Roll back an upgrade that immediately caused overload
      if (this.lastUpgradeFrom && this.timeSinceUpgrade < 10.0) {
        this.tier = this.lastUpgradeFrom.tier;
        this.budgetIndex = this.lastUpgradeFrom.budgetIndex;
        this.lastUpgradeFrom = null;
        this.overloadStreak = 0;
        this.cooldownSec = COOLDOWN_AFTER_CHANGE_SEC;
        this.upgradeLockoutSec = ROLLBACK_LOCKOUT_SEC;
        return {
          changed: true,
          reason: 'rollback',
          tier: this.tier,
          budgetIndex: this.budgetIndex,
          budgetLabel: this.currentBudget.label,
        };
      }

      if (this.overloadStreak >= OVERLOAD_WINDOWS_TO_DROP && this.cooldownSec <= 0) {
        this.overloadStreak = 0;
        const stepped = this.stepDown();
        if (stepped) {
          this.cooldownSec = COOLDOWN_AFTER_CHANGE_SEC;
          this.lastUpgradeFrom = null;
          return {
            changed: true,
            reason: 'overload',
            tier: this.tier,
            budgetIndex: this.budgetIndex,
            budgetLabel: this.currentBudget.label,
          };
        }
      }
      return noChange;
    }

    this.overloadStreak = 0;
    if (hasHeadroom) {
      this.headroomSec += windowDur;
      if (
        this.headroomSec >= HEADROOM_SECONDS_TO_RAISE &&
        this.cooldownSec <= 0 &&
        this.upgradeLockoutSec <= 0
      ) {
        const prev: AutoStepState = { tier: this.tier, budgetIndex: this.budgetIndex };
        const stepped = this.stepUp();
        if (stepped) {
          this.headroomSec = 0;
          this.cooldownSec = COOLDOWN_AFTER_CHANGE_SEC;
          this.lastUpgradeFrom = prev;
          this.timeSinceUpgrade = 0;
          return {
            changed: true,
            reason: 'headroom',
            tier: this.tier,
            budgetIndex: this.budgetIndex,
            budgetLabel: this.currentBudget.label,
          };
        }
      }
    } else {
      this.headroomSec = Math.max(0, this.headroomSec - windowDur * 0.5);
    }

    return noChange;
  }

  private stepDown(): boolean {
    if (this.tier === 'high') {
      this.tier = 'medium';
      return true;
    }
    if (this.budgetIndex < RESOLUTION_BUDGETS.length - 1) {
      this.budgetIndex += 1;
      return true;
    }
    if (this.tier === 'medium') {
      this.tier = 'low';
      return true;
    }
    return false;
  }

  private stepUp(): boolean {
    if (this.tier === 'low') {
      this.tier = 'medium';
      return true;
    }
    if (this.budgetIndex > 0) {
      this.budgetIndex -= 1;
      return true;
    }
    if (this.tier === 'medium') {
      this.tier = 'high';
      return true;
    }
    return false;
  }
}

export function resolveEffectiveTier(setting: GraphicsQuality, autoTier: ResolvedTier): ResolvedTier {
  if (setting === 'auto') return autoTier;
  if (setting === 'cinematic') return 'high';
  return setting;
}
