export const DAILY_ACTIVITY_META_UPDATED_EVENT = 'evolyn:daily-activity-meta-updated';

export interface DailyActivityMetaUpdatedDetail {
  dayKey: string;
  activityPoints: number;
  target: number;
}

export function emitDailyActivityMetaUpdated(detail: DailyActivityMetaUpdatedDetail): void {
  window.dispatchEvent(
    new CustomEvent<DailyActivityMetaUpdatedDetail>(DAILY_ACTIVITY_META_UPDATED_EVENT, { detail }),
  );
}
