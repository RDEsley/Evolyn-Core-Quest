/** Pontos que avançam a Meta e liberam o Presente Diário. */
export const ACTIVITY_META_POINTS_TARGET = 100;
export const ACTIVITY_META_POINTS_PER_ACTIVITY = 20;
export const QUICK_NOTE_META_POINTS = 5;

/** XP do pool interno de Atividades + Notas Rápidas. */
export const ACTIVITY_XP_HIGH_REWARD_COUNT = 5;
export const ACTIVITY_XP_FULL_HIGH = 50;
export const ACTIVITY_XP_MINIMUM_HIGH = 25;
export const ACTIVITY_XP_AFTER_HIGH_TIER = 5;
export const QUICK_NOTE_XP = 5;
export const ACTIVITY_NOTE_DAILY_XP_CAP = 500;

export interface ActivityXpRewardInput {
  kind: 'full' | 'minimum';
  alreadyRewardedToday: boolean;
  distinctActivitiesToday: number;
  activityXpToday: number;
  routineBonusXp?: number;
}

export interface ActivityXpReward {
  xp: number;
  routineBonusXp: number;
  firstOfDay: boolean;
}

export function computeActivityXpReward(input: ActivityXpRewardInput): ActivityXpReward {
  const firstOfDay = !input.alreadyRewardedToday;
  const completedCount = Math.max(0, Math.floor(input.distinctActivitiesToday));
  const base = !firstOfDay
    ? 0
    : completedCount < ACTIVITY_XP_HIGH_REWARD_COUNT
      ? input.kind === 'minimum' ? ACTIVITY_XP_MINIMUM_HIGH : ACTIVITY_XP_FULL_HIGH
      : ACTIVITY_XP_AFTER_HIGH_TIER;
  const routineBonus = Math.max(0, Math.floor(input.routineBonusXp ?? 0));
  const remaining = Math.max(0, ACTIVITY_NOTE_DAILY_XP_CAP - Math.max(0, Math.floor(input.activityXpToday)));
  const xp = Math.min(base + routineBonus, remaining);
  return {
    xp,
    routineBonusXp: Math.min(routineBonus, Math.max(0, xp - base)),
    firstOfDay,
  };
}

export interface QuickNoteRewardInput {
  alreadyRewardedToday: boolean;
  activityXpToday: number;
  activityPointsToday: number;
}

export interface QuickNoteReward {
  xp: number;
  metaPoints: number;
}

export function computeQuickNoteReward(input: QuickNoteRewardInput): QuickNoteReward {
  if (input.alreadyRewardedToday) return { xp: 0, metaPoints: 0 };
  return {
    xp: Math.min(
      QUICK_NOTE_XP,
      Math.max(0, ACTIVITY_NOTE_DAILY_XP_CAP - Math.max(0, Math.floor(input.activityXpToday))),
    ),
    metaPoints: Math.min(
      QUICK_NOTE_META_POINTS,
      Math.max(0, ACTIVITY_META_POINTS_TARGET - Math.max(0, Math.floor(input.activityPointsToday))),
    ),
  };
}

/** Calcula somente pontos da Meta; atividade repetida não pontua. */
export function computeActivityMetaPoints(
  firstOfDay: boolean,
  pointsToday: number,
): number {
  if (!firstOfDay) return 0;
  return Math.min(
    ACTIVITY_META_POINTS_PER_ACTIVITY,
    Math.max(0, ACTIVITY_META_POINTS_TARGET - Math.max(0, Math.floor(pointsToday))),
  );
}

export {
  WORKOUT_DAILY_XP,
  WORKOUT_DAILY_XP_MIN,
  WORKOUT_DAILY_XP_MAX,
  rollDailyWorkoutXp,
  isValidDailyWorkoutXp,
} from './workout-xp.js';
