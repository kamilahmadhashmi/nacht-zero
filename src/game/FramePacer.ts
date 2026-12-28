/**
 * Fractional frame-rate pacer that avoids downward refresh-rate quantization.
 * Example: a 60 FPS cap on a 144 Hz display previously dropped overshoot and
 * settled around 48 FPS; keeping the fractional remainder yields ~60.0 FPS.
 */
export class FramePacer {
  private accumSec = 0;

  public reset(): void {
    this.accumSec = 0;
  }

  /**
   * Advances elapsed time by `rawDtSec`. Returns the clamped simulation step
   * when a frame should execute, or `null` when this refresh tick should be skipped.
   */
  public step(rawDtSec: number, targetFps: number): { simDt: number; intervalDt: number } | null {
    if (!Number.isFinite(rawDtSec) || rawDtSec <= 0) return null;
    if (!Number.isFinite(targetFps) || targetFps <= 0) {
      return { simDt: Math.min(0.05, Math.max(0.001, rawDtSec)), intervalDt: rawDtSec };
    }

    const targetInterval = 1 / targetFps;
    this.accumSec += Math.min(0.25, rawDtSec);
    if (this.accumSec + 1e-6 < targetInterval) return null;

    const intervalDt = this.accumSec;
    // Preserve sub-frame overshoot without allowing runaway burst catch-up.
    this.accumSec = Math.min(targetInterval * 0.99, this.accumSec % targetInterval);
    const simDt = Math.min(0.05, Math.max(0.001, intervalDt));
    return { simDt, intervalDt };
  }
}
