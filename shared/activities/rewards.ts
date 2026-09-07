import {
  ACTIVITY_DAILY_XP_CAP,
  ACTIVITY_XP_FULL,
  ACTIVITY_XP_MINIMUM,
} from '../economy/activity-xp.js';

export { ACTIVITY_DAILY_XP_CAP, ACTIVITY_XP_FULL, ACTIVITY_XP_MINIMUM };

/**
 * @deprecated Economy 2.0 — o teto passou a ser ACTIVITY_DAILY_XP_CAP (250 XP/dia).
 * Mantido só para imports legados; computeActivityReward não usa mais.
 */
export const ACTIVITY_XP_DISTINCT_CAP = 4;

export const ROUTINE_BONUS_XP = 10;

export interface ActivityRewardInput {
  kind: 'full' | 'minimum';
  alreadyCompletedToday: boolean;
  /** @deprecated ignorado — pool diário de 250 XP no servidor. */
  distinctXpActivitiesToday?: number;
}

export interface ActivityRewardResult {
  xp: number;
  leaves: number;
  firstOfDay: boolean;
}

/**
 * XP bruto da atividade (antes do pool diário).
 * O teto ACTIVITY_DAILY_XP_CAP é aplicado em awardActivityXp no servidor.
 */
export function computeActivityReward(input: ActivityRewardInput): ActivityRewardResult {
  if (input.alreadyCompletedToday) {
    return { xp: 0, leaves: 0, firstOfDay: false };
  }
  return {
    xp: input.kind === 'minimum' ? ACTIVITY_XP_MINIMUM : ACTIVITY_XP_FULL,
    leaves: 0,
    firstOfDay: true,
  };
}

export function computeRoutineBonusXp(alreadyAwardedToday: boolean): number {
  return alreadyAwardedToday ? 0 : ROUTINE_BONUS_XP;
}
