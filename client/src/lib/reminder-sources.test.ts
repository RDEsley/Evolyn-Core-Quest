import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearReminderSources, getReminderSourceStore } from './reminder-sources';

const api = vi.hoisted(() => ({
  profile: vi.fn(), weight: vi.fn(), day: vi.fn(), plant: vi.fn(),
}));
vi.mock('@/lib/api/nutrition', () => ({ getNutritionProfile: api.profile, getWeightLogs: api.weight, getNutritionDay: api.day }));
vi.mock('@/lib/api/plant', () => ({ getMyPlantHome: api.plant }));

describe('account-scoped reminder sources', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-09-28T15:00:00Z'));
    api.profile.mockReset().mockResolvedValue({ preferences: { meal_reminders: [] } });
    api.weight.mockReset().mockResolvedValue({ latest: null });
    api.day.mockReset().mockResolvedValue({ skipped_meals: [] });
    api.plant.mockReset().mockResolvedValue(null);
  });
  afterEach(() => { clearReminderSources(); vi.useRealTimers(); });

  it('deduplicates simultaneous consumers and quick remounts without a loading flash', async () => {
    const store = getReminderSourceStore('a');
    const stop = store.subscribe(vi.fn());
    await Promise.all([store.refresh(), store.refresh()]);
    stop();
    const remounted = getReminderSourceStore('a');
    expect(remounted.getSnapshot().loading).toBe(false);
    const stopAgain = remounted.subscribe(vi.fn());
    await remounted.refresh();
    Object.values(api).forEach((request) => expect(request).toHaveBeenCalledTimes(1));
    stopAgain();
  });

  it('revalidates expired data in the background and preserves it on failure', async () => {
    const store = getReminderSourceStore('a');
    await store.refresh();
    const previous = store.getSnapshot().snapshot;
    vi.advanceTimersByTime(61_000);
    api.profile.mockRejectedValue(new Error('offline'));
    const refresh = store.refresh();
    expect(store.getSnapshot().loading).toBe(false);
    await refresh;
    expect(store.getSnapshot().snapshot.hasNutritionProfile).toBe(previous.hasNutritionProfile);
    expect(store.getSnapshot().error).toBe(true);
  });

  it('invalidates only the mutated domain, including while the editor is unmounted', async () => {
    const store = getReminderSourceStore('a');
    await store.refresh();
    window.dispatchEvent(new Event('evolyn:nutrition-weight-updated'));
    await store.refresh();
    expect(api.weight).toHaveBeenCalledTimes(2);
    expect(api.profile).toHaveBeenCalledTimes(1);
    expect(api.day).toHaveBeenCalledTimes(1);
    expect(api.plant).toHaveBeenCalledTimes(1);
  });

  it('discards a pre-mutation response and follows up with a fresh read', async () => {
    let resolveOld!: (value: unknown) => void;
    api.profile.mockImplementationOnce(() => new Promise((resolve) => { resolveOld = resolve; }));
    const store = getReminderSourceStore('a');
    const first = store.refresh();
    window.dispatchEvent(new Event('evolyn:nutrition-reminders-updated'));
    resolveOld({ preferences: { meal_reminders: [{ label: 'stale' }] } });
    await first;
    await store.refresh();
    expect(api.profile).toHaveBeenCalledTimes(2);
    expect(store.getSnapshot().snapshot.mealReminders).toEqual([]);
  });

  it('does not expose or resurrect another account data after logout', async () => {
    const first = getReminderSourceStore('a');
    await first.refresh();
    clearReminderSources();
    const next = getReminderSourceStore('b');
    expect(next.getSnapshot().snapshot.hasNutritionProfile).toBe(false);
    expect(next.getSnapshot().loading).toBe(true);
    first.updateSnapshot((snapshot) => ({ ...snapshot, latestWeightDay: 'old-account' }));
    await next.refresh();
    expect(next.getSnapshot().snapshot.latestWeightDay).toBeNull();
  });

  it('refreshes day-dependent sources across midnight and cleans subscription timers', async () => {
    const store = getReminderSourceStore('a');
    const stop = store.subscribe(vi.fn());
    await store.refresh();
    vi.setSystemTime(new Date('2026-09-29T03:00:01Z'));
    await store.refresh();
    expect(api.day).toHaveBeenLastCalledWith('2026-09-29');
    stop();
    expect(vi.getTimerCount()).toBe(0);
  });
});
