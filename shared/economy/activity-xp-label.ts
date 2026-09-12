import { ACTIVITY_DAILY_XP_CAP, ACTIVITY_XP_FULL } from '../economy/activity-xp.js';

/** Label honesto de XP em card de atividade ainda pendente. */
export function formatActivityXpLabel(
  activityId: string,
  todayLogs: { activity_id: string | null }[],
  activityXpToday: number,
  status: string,
): string | null {
  if (status === 'done') return null;
  const already = todayLogs.some((log) => log.activity_id === activityId);
  if (already) return `${ACTIVITY_XP_FULL} XP · já recebido`;
  const remaining = Math.max(0, ACTIVITY_DAILY_XP_CAP - activityXpToday);
  if (remaining <= 0) return `${ACTIVITY_XP_FULL} XP · meta cheia`;
  const award = Math.min(ACTIVITY_XP_FULL, remaining);
  if (award < ACTIVITY_XP_FULL) return `até +${award} XP`;
  return `${ACTIVITY_XP_FULL} XP`;
}
