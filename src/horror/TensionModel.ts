export interface TensionSnapshot {
  zoneId: string;
  timeSinceCombatSec: number;
  activeEnemies: number;
  remainingEnemies: number;
  hpRatio: number;
  ammoRatio: number;
  round: number;
  powerOn: boolean;
  fogBlend: number;
  playerSpeed: number;
  teammatesNearby: number;
}

export interface TensionAssessment {
  /** 0 (safe calm) .. 1 (maximum psychological vulnerability) */
  score: number;
  /** Quiet anticipation phase where subtle events hit hardest */
  inAnticipationWindow: boolean;
  /** Suggested cooldown multiplier (smaller = slightly more frequent in high dread) */
  cooldownScale: number;
}

/**
 * Computes contextual survival-horror tension inspired by Alien: Isolation & Dead Space.
 * Favors eerie anticipation windows (calm right after/before combat, low HP, dark zone,
 * isolated player) rather than spamming effects during peak gunfights.
 */
export function evaluateTension(s: TensionSnapshot): TensionAssessment {
  const calmFactor = Math.min(1, Math.max(0, (s.timeSinceCombatSec - 1.5) / 8.0));
  const combatSuppression = Math.min(1, s.activeEnemies / 12) * 0.45;
  const lowHp = Math.min(1, Math.max(0, (0.65 - s.hpRatio) / 0.65));
  const lowAmmo = Math.min(1, Math.max(0, (0.4 - s.ammoRatio) / 0.4));
  const darkBoost = s.powerOn ? 0.0 : 0.22;
  const fogBoost = Math.min(1, Math.max(0, s.fogBlend)) * 0.28;
  const isolation = s.teammatesNearby === 0 ? 0.14 : 0;
  const roundEscalation = Math.min(0.18, (s.round - 1) * 0.02);

  const raw =
    0.16 +
    calmFactor * 0.28 +
    lowHp * 0.22 +
    lowAmmo * 0.1 +
    darkBoost +
    fogBoost +
    isolation +
    roundEscalation -
    combatSuppression;

  const score = Math.min(1, Math.max(0.05, raw));
  const inAnticipationWindow = s.timeSinceCombatSec > 2.2 && s.activeEnemies <= 6;
  const cooldownScale = Math.max(0.55, 1.25 - score * 0.62);

  return { score, inAnticipationWindow, cooldownScale };
}
