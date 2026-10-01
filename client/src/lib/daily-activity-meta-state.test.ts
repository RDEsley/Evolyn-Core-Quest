import { describe, expect, it } from 'vitest';
import {
  applyDailyActivityMetaUpdate,
  resetDailyActivityMetaForDay,
  resolveDailyActivityMetaValue,
} from './daily-activity-meta-state';

describe('daily activity Meta state', () => {
  it('uses points from the gift status snapshot, not XP', () => {
    expect(resolveDailyActivityMetaValue(
      { dayKey: '2026-10-01', value: null },
      { day_key: '2026-10-01', activity_points_today: 60 },
      12,
    )).toBe(60);
  });

  it('clamps point updates to the target and ignores another day', () => {
    const state = { dayKey: '2026-10-01', value: 96 };
    expect(applyDailyActivityMetaUpdate(state, {
      dayKey: '2026-10-01', activityPoints: 120, target: 100,
    }).value).toBe(100);
    expect(applyDailyActivityMetaUpdate(state, {
      dayKey: '2026-10-02', activityPoints: 20, target: 100,
    })).toBe(state);
  });

  it('resets points at Sao Paulo day rollover', () => {
    expect(resetDailyActivityMetaForDay(
      { dayKey: '2026-10-01', value: 100 },
      '2026-10-02',
    )).toEqual({ dayKey: '2026-10-02', value: 0 });
  });
});
