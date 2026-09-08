export const DAILY_XP_UPDATED_EVENT = 'evolyn:daily-xp-updated';

export interface DailyXpUpdatedDetail {
  dayKey: string;
  activityXp: number;
  cap: number;
}

export function emitDailyXpUpdated(detail: DailyXpUpdatedDetail): void {
  window.dispatchEvent(new CustomEvent<DailyXpUpdatedDetail>(DAILY_XP_UPDATED_EVENT, { detail }));
}
