import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { usePersonalizedReminders } from './usePersonalizedReminders';

const mocks = vi.hoisted(() => ({
  user: { id: 'qa' },
  list: vi.fn(), sync: vi.fn(), patch: vi.fn(),
  sources: { loading: false, error: false, snapshot: {
    mealReminders: [], weightReminder: undefined, latestWeightDay: null, skippedMeals: [], plant: null,
  } },
}));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: mocks.user }) }));
vi.mock('@/hooks/useUserPreferences', () => ({ useUserPreferences: () => ({ patchPreferences: mocks.patch }) }));
vi.mock('@/hooks/useReminderSources', () => ({ useReminderSources: () => mocks.sources }));
vi.mock('@/lib/api/activities', () => ({ listActivities: mocks.list }));
vi.mock('@/lib/platform/notification-scheduler', () => ({ notificationScheduler: { sync: mocks.sync } }));
vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => false } }));

describe('personalized reminder source readiness', () => {
  beforeEach(() => {
    mocks.user = { id: 'qa' };
    mocks.list.mockReset();
    mocks.sync.mockReset().mockResolvedValue(undefined);
    mocks.sources.loading = false;
    mocks.sources.error = false;
  });

  it('waits for the activity snapshot and does not refetch for a new user object with the same id', async () => {
    let resolve!: (value: []) => void;
    mocks.list.mockImplementation(() => new Promise((done) => { resolve = done; }));
    const { rerender } = renderHook(() => usePersonalizedReminders());
    expect(mocks.sync).not.toHaveBeenCalled();
    await act(async () => resolve([]));
    await waitFor(() => expect(mocks.sync).toHaveBeenCalledOnce());
    mocks.user = { id: 'qa' };
    rerender();
    expect(mocks.list).toHaveBeenCalledOnce();
  });

  it('does not cancel existing schedules with an incomplete or failed initial snapshot', async () => {
    mocks.list.mockRejectedValue(new Error('offline'));
    const { unmount } = renderHook(() => usePersonalizedReminders());
    await act(async () => { await Promise.resolve(); });
    expect(mocks.sync).not.toHaveBeenCalled();
    unmount();
    act(() => document.dispatchEvent(new Event('visibilitychange')));
    expect(mocks.list).toHaveBeenCalledOnce();
  });
});
