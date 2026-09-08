interface DailyXpGiftSnapshot {
  day_key: string;
  activity_xp_hoje: number;
}

export interface DailyXpLiveState {
  dayKey: string;
  value: number | null;
}

export function resetDailyXpForDay(
  state: DailyXpLiveState,
  nextDayKey: string,
): DailyXpLiveState {
  return state.dayKey === nextDayKey ? state : { dayKey: nextDayKey, value: 0 };
}

export function applyDailyXpUpdate(
  state: DailyXpLiveState,
  update: { dayKey: string; activityXp: number; cap: number },
): DailyXpLiveState {
  if (update.dayKey !== state.dayKey) return state;
  return {
    ...state,
    value: Math.max(0, Math.min(update.activityXp, update.cap)),
  };
}

export function resolveDailyXpValue(
  state: DailyXpLiveState,
  gift: DailyXpGiftSnapshot | null,
  statsXp: number | undefined,
): number {
  if (state.value != null) return state.value;
  if (gift?.day_key === state.dayKey) return gift.activity_xp_hoje;
  return statsXp ?? 0;
}
