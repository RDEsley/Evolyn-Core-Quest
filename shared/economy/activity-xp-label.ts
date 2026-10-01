import {
  ACTIVITY_META_POINTS_PER_ACTIVITY,
  ACTIVITY_META_POINTS_TARGET,
  computeActivityXpReward,
} from './activity-xp.js';

type ActivityLogId = { activity_id: string | null };

function distinctActivityIds(todayLogs: ActivityLogId[]): Set<string> {
  return new Set(todayLogs.flatMap((log) => log.activity_id ? [log.activity_id] : []));
}

/** Recompensa prevista no card, sem conceder XP no client. */
export function formatActivityXpLabel(
  activityId: string,
  todayLogs: ActivityLogId[],
  activityXpToday: number,
  status: string,
  kind: 'full' | 'minimum' = 'full',
): string | null {
  if (status === 'done') return null;
  const distinct = distinctActivityIds(todayLogs);
  const already = distinct.has(activityId);
  if (already) return null;
  const reward = computeActivityXpReward({
    kind,
    alreadyRewardedToday: false,
    distinctActivitiesToday: distinct.size,
    activityXpToday,
  });
  return reward.xp > 0 ? `+${reward.xp} XP` : null;
}

/** Indicador da Meta; o XP continua sendo calculado e exibido à parte. */
export function formatActivityMetaPointsLabel(
  activityId: string,
  todayLogs: ActivityLogId[],
  activityPointsToday: number,
  status: string,
): string | null {
  if (status === 'done' || distinctActivityIds(todayLogs).has(activityId)) return null;
  return activityPointsToday < ACTIVITY_META_POINTS_TARGET
    ? `+${ACTIVITY_META_POINTS_PER_ACTIVITY} pts`
    : null;
}
