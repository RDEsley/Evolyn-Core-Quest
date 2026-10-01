import {
  ACTIVITY_META_POINTS_PER_ACTIVITY,
  ACTIVITY_META_POINTS_TARGET,
  ACTIVITY_NOTE_DAILY_XP_CAP,
  ACTIVITY_XP_AFTER_HIGH_TIER,
  ACTIVITY_XP_FULL_HIGH,
  ACTIVITY_XP_HIGH_REWARD_COUNT,
  ACTIVITY_XP_MINIMUM_HIGH,
  QUICK_NOTE_META_POINTS,
  QUICK_NOTE_XP,
  computeActivityXpReward,
} from '../economy/activity-xp.js';

export {
  ACTIVITY_META_POINTS_PER_ACTIVITY,
  ACTIVITY_META_POINTS_TARGET,
  ACTIVITY_NOTE_DAILY_XP_CAP,
  ACTIVITY_XP_AFTER_HIGH_TIER,
  ACTIVITY_XP_FULL_HIGH,
  ACTIVITY_XP_HIGH_REWARD_COUNT,
  ACTIVITY_XP_MINIMUM_HIGH,
  QUICK_NOTE_META_POINTS,
  QUICK_NOTE_XP,
};

export const ROUTINE_BONUS_XP = 10;

export interface ActivityRewardInput {
  kind: 'full' | 'minimum';
  alreadyCompletedToday: boolean;
  distinctActivitiesToday?: number;
  activityXpToday?: number;
  routineBonusXp?: number;
}

export interface ActivityRewardResult {
  xp: number;
  leaves: number;
  firstOfDay: boolean;
  routineBonusXp: number;
}

/** Preview/helper que espelha o reward do servidor sem conceder economia no client. */
export function computeActivityReward(input: ActivityRewardInput): ActivityRewardResult {
  const reward = computeActivityXpReward({
    kind: input.kind,
    alreadyRewardedToday: input.alreadyCompletedToday,
    distinctActivitiesToday: input.distinctActivitiesToday ?? 0,
    activityXpToday: input.activityXpToday ?? 0,
    routineBonusXp: input.routineBonusXp,
  });
  return { xp: reward.xp, leaves: 0, firstOfDay: reward.firstOfDay, routineBonusXp: reward.routineBonusXp };
}

export function computeRoutineBonusXp(alreadyAwardedToday: boolean): number {
  return alreadyAwardedToday ? 0 : ROUTINE_BONUS_XP;
}
