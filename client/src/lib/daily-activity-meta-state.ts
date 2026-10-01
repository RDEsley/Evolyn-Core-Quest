interface DailyActivityMetaSnapshot {
  day_key: string;
  activity_points_today: number;
}

export interface DailyActivityMetaLiveState {
  dayKey: string;
  value: number | null;
}

export function resetDailyActivityMetaForDay(
  state: DailyActivityMetaLiveState,
  nextDayKey: string,
): DailyActivityMetaLiveState {
  return state.dayKey === nextDayKey ? state : { dayKey: nextDayKey, value: 0 };
}

export function applyDailyActivityMetaUpdate(
  state: DailyActivityMetaLiveState,
  update: { dayKey: string; activityPoints: number; target: number },
): DailyActivityMetaLiveState {
  if (update.dayKey !== state.dayKey) return state;
  return {
    ...state,
    value: Math.max(0, Math.min(update.activityPoints, update.target)),
  };
}

export function resolveDailyActivityMetaValue(
  state: DailyActivityMetaLiveState,
  gift: DailyActivityMetaSnapshot | null,
  statsPoints: number | undefined,
): number {
  if (state.value != null) return state.value;
  if (gift?.day_key === state.dayKey) return gift.activity_points_today;
  return statsPoints ?? 0;
}
