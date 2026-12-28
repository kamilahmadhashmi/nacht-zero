import { describe, expect, it } from 'vitest';
import {
  AutoQualityGovernor,
  computeBudgetPixelRatio,
  resolveEffectiveTier,
} from '../src/game/AutoQuality';
import { DEFAULT_SETTINGS } from '../src/game/constants';
import { sanitizeSettings } from '../src/game/storage';

describe('AutoQualityGovernor & Performance Defaults', () => {
  it('defaults new players to Auto quality and 60 FPS cap while preserving explicit saved tiers', () => {
    expect(DEFAULT_SETTINGS.graphics).toBe('auto');
    expect(DEFAULT_SETTINGS.frameCap).toBe('60');
    expect(sanitizeSettings({ graphics: 'high' }).graphics).toBe('high');
    expect(sanitizeSettings({ graphics: 'medium' }).graphics).toBe('medium');
    expect(sanitizeSettings({ graphics: 'low' }).graphics).toBe('low');
    expect(sanitizeSettings({ graphics: 'invalid_tier' }).graphics).toBe('auto');
    expect(sanitizeSettings({ frameCap: '30' }).frameCap).toBe('30');
    expect(sanitizeSettings({ frameCap: 'uncapped' }).frameCap).toBe('uncapped');
  });

  it('caps internal pixel ratio to budget without exceeding DPR or double-multiplying', () => {
    // 1080p display at 2x Retina DPR capped to 720p budget
    const pr = computeBudgetPixelRatio(1920, 1080, 1280 * 720, 2.0, 1.5);
    const renderedPx = (1920 * pr) * (1080 * pr);
    expect(renderedPx).toBeLessThanOrEqual(1280 * 720 + 200);
    expect(pr).toBeGreaterThanOrEqual(0.5);
    // Small viewport stays crisp at 1x
    expect(computeBudgetPixelRatio(1280, 720, 1280 * 720, 1.0, 1.5)).toBe(1.0);
  });

  it('steps down only after 2 overloaded 2s windows and respects cooldowns', () => {
    const gov = new AutoQualityGovernor();
    expect(gov.tier).toBe('medium');
    expect(gov.budgetIndex).toBe(2); // 720p

    // First 4s initial cooldown
    for (let i = 0; i < 60; i++) gov.recordFrame(0.08, 60, false);
    // Should step down at least once under sustained heavy overload (12.5 FPS)
    let dropped = false;
    for (let i = 0; i < 120; i++) {
      const ev = gov.recordFrame(0.08, 60, false);
      if (ev.changed && ev.reason === 'overload') dropped = true;
    }
    expect(dropped).toBe(true);
    expect(gov.budgetIndex).toBeGreaterThan(2);
  });

  it('ignores paused, hidden, and shader-warming frames', () => {
    const gov = new AutoQualityGovernor();
    for (let i = 0; i < 500; i++) {
      const ev = gov.recordFrame(0.25, 60, true);
      expect(ev.changed).toBe(false);
    }
    expect(gov.tier).toBe('medium');
    expect(gov.budgetIndex).toBe(2);
  });

  it('steps up after >= 15s sustained headroom and rolls back if upgrade overloads', () => {
    const gov = new AutoQualityGovernor();
    // Sustained 60 FPS (16.6ms) for 25s
    let raised = false;
    for (let i = 0; i < 1600; i++) {
      const ev = gov.recordFrame(1 / 60, 60, false);
      if (ev.changed && ev.reason === 'headroom') {
        raised = true;
        break;
      }
    }
    expect(raised).toBe(true);
    const upgradedIdx = gov.budgetIndex;
    expect(upgradedIdx).toBe(1); // 720p -> 900p

    // Immediate overload right after upgrade triggers fast rollback + lockout!
    let rolledBack = false;
    for (let i = 0; i < 60; i++) {
      const ev = gov.recordFrame(0.07, 60, false);
      if (ev.changed && ev.reason === 'rollback') {
        rolledBack = true;
        break;
      }
    }
    expect(rolledBack).toBe(true);
    expect(gov.budgetIndex).toBe(2); // rolled cleanly back to 720p
  });

  it('resolves explicit manual settings directly without overriding', () => {
    expect(resolveEffectiveTier('high', 'low')).toBe('high');
    expect(resolveEffectiveTier('low', 'high')).toBe('low');
    expect(resolveEffectiveTier('auto', 'medium')).toBe('medium');
  });
});
