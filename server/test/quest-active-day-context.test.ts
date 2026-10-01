import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resolveAssignedQuests } from '../../shared/quests/catalog.js';

const mocks = vi.hoisted(() => ({ listActiveDays: vi.fn() }));

vi.mock('../src/domain/User.js', () => ({
  User: { findById: vi.fn(async () => null) },
}));
vi.mock('../src/services/gamification.js', () => ({
  hasTrainedToday: vi.fn(async () => false),
}));
vi.mock('../src/services/recommendation.js', () => ({ getSuggestedWorkout: vi.fn() }));
vi.mock('../src/repositories/active-days-repository.js', () => ({
  ActiveDays: { listSince: mocks.listActiveDays },
}));
vi.mock('../src/repositories/activities-repository.js', () => ({
  Activities: { list: vi.fn(async () => []) },
  ActivityLogs: { list: vi.fn(async () => []) },
  Routines: { list: vi.fn(async () => []) },
}));
vi.mock('../src/repositories/workout-history-repository.js', () => ({
  WorkoutHistory: { find: vi.fn(async () => []) },
}));
vi.mock('../src/repositories/nutrition-repository.js', () => ({
  NutritionProfiles: { getOrNull: vi.fn(async () => null) },
  FoodLogs: { listBetween: vi.fn(async () => []) },
}));
vi.mock('../src/services/quest-myplant-progress.js', () => ({
  readMyPlantQuestProgress: vi.fn(async () => ({ hasMyPlant: false, wateredToday: false })),
}));
vi.mock('../src/services/daily-gift.js', () => ({
  getDailyGiftClaim: vi.fn(),
  maybeUnlockDailyGift: vi.fn(),
}));
vi.mock('../src/services/economy.js', () => ({
  readActivityMetaPointsToday: vi.fn(),
  readActivityXpToday: vi.fn(),
}));
vi.mock('../src/services/quests.js', () => ({ listQuestsForUser: vi.fn() }));

const { buildQuestContext } = await import('../src/services/day.js');

describe('quest context active-day authority', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-10-02T01:00:00.000Z')); // October 1 in Sao Paulo.
    mocks.listActiveDays.mockReset();
  });

  afterEach(() => vi.useRealTimers());

  it.each(['nutrition', 'hydration_logged', 'myplant_watered'])(
    'credits a persisted %s day even without training or activity logs',
    async (source) => {
      mocks.listActiveDays.mockResolvedValue([
        { day_key: '2026-10-01', first_source: source, sources: [source] },
      ]);

      const context = await buildQuestContext('user-1');
      expect(context.activeToday).toBe(true);
      expect(context.trainedToday).toBe(false);
      expect(context.activitiesCompletedToday).toBe(0);
      expect(context.activeDaysThisWeek).toBe(1);
      expect(mocks.listActiveDays).toHaveBeenCalledWith('user-1', '2026-09-28');

      const assigned = resolveAssignedQuests(['daily_any_action', 'daily_open_evolyn'], context);
      expect(assigned.map((quest) => quest.progress(context))).toEqual([1, 1]);
    },
  );

  it('requires today rather than any active day in the week', async () => {
    mocks.listActiveDays.mockResolvedValue([{ day_key: '2026-09-30', sources: ['nutrition'] }]);
    const context = await buildQuestContext('user-1');
    expect(context.activeToday).toBe(false);
    expect(context.activeDaysThisWeek).toBe(1);
    expect(resolveAssignedQuests(['daily_any_action'], context)[0].progress(context)).toBe(0);
  });
});
