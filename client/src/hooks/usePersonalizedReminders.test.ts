import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { usePersonalizedReminders } from './usePersonalizedReminders';
import type { PersonalizedReminder } from '@shared/reminders';

const mocks = vi.hoisted(() => ({
  user: { id: 'qa' } as { id: string; preferencias?: { lembretes_personalizados: PersonalizedReminder[] } },
  list: vi.fn(), sync: vi.fn(), patch: vi.fn(),
  routine: { userId: 'qa' as string | null, blocks: [] as unknown[], logs: [] as unknown[], loaded: true, loading: false, error: false },
  sources: { loading: false, error: false, snapshot: {
    mealReminders: [], weightReminder: undefined, latestWeightDay: null, skippedMeals: [], plant: null,
  } },
}));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: mocks.user }) }));
vi.mock('@/hooks/usePreferencesPersist', () => ({ usePreferencesPersist: () => ({ confirmReminderDelivery: mocks.patch }) }));
vi.mock('@/hooks/useReminderSources', () => ({ useReminderSources: () => mocks.sources }));
vi.mock('@/features/routine/routine-store', () => ({ useRoutine: () => mocks.routine }));
vi.mock('@/lib/platform/notification-scheduler', () => ({
  notificationScheduler: { sync: mocks.sync },
  PERSONAL_REMINDER_DELIVERED_EVENT: 'evolyn:personal-reminder-delivered',
}));
vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => false } }));

describe('personalized reminder source readiness', () => {
  beforeEach(() => {
    localStorage.clear();
    mocks.user = { id: 'qa' };
    mocks.list.mockReset();
    mocks.sync.mockReset().mockResolvedValue(undefined);
    mocks.patch.mockReset().mockResolvedValue(undefined);
    mocks.sources.loading = false;
    mocks.sources.error = false;
    mocks.routine = { userId: 'qa', blocks: [], logs: [], loaded: true, loading: false, error: false };
  });
  afterEach(() => vi.restoreAllMocks());

  const deliveredOnce: PersonalizedReminder = {
    version: 2, id: 'pending-delivery', title: 'Pausa', message: '', icon: 'neutral', color: 'neutral',
    sound: 'silent', enabled: true, schedule: { kind: 'once', at: '2026-10-01T15:00:00.000Z' },
    createdAt: '2026-10-01T14:00:00.000Z', updatedAt: '2026-10-01T14:00:00.000Z',
  };
  function dispatchDelivery() {
    window.dispatchEvent(new CustomEvent('evolyn:personal-reminder-delivered', {
      detail: { reminderId: deliveredOnce.id, scheduledAt: '2026-10-01T15:00:00.000Z' },
    }));
  }

  it('retries a failed delivery confirmation on focus without another notification delivery', async () => {
    mocks.list.mockResolvedValue([]);
    mocks.patch.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(undefined);
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    mocks.user = { id: 'qa', preferencias: { lembretes_personalizados: [deliveredOnce] } };
    renderHook(() => usePersonalizedReminders());
    await act(async () => dispatchDelivery());
    expect(mocks.patch).toHaveBeenCalledOnce();
    expect(JSON.parse(localStorage.getItem('evolyn:pending-reminder-deliveries:qa')!)).toEqual([
      { reminderId: deliveredOnce.id, scheduledAt: '2026-10-01T15:00:00.000Z' },
    ]);
    await act(async () => window.dispatchEvent(new Event('focus')));
    expect(mocks.patch).toHaveBeenCalledTimes(2);
    expect(localStorage.getItem('evolyn:pending-reminder-deliveries:qa')).toBeNull();
  });

  it('restores a pending confirmation after remount and does not store notification contents', async () => {
    mocks.list.mockResolvedValue([]);
    mocks.patch.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(undefined);
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    mocks.user = { id: 'qa', preferencias: { lembretes_personalizados: [deliveredOnce] } };
    const first = renderHook(() => usePersonalizedReminders());
    await act(async () => dispatchDelivery());
    first.unmount();
    expect(localStorage.getItem('evolyn:pending-reminder-deliveries:qa')).not.toContain(deliveredOnce.title);
    renderHook(() => usePersonalizedReminders());
    await waitFor(() => expect(mocks.patch).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(localStorage.getItem('evolyn:pending-reminder-deliveries:qa')).toBeNull());
  });

  it.each(['rearmed', 'removed'] as const)('drops a failed confirmation when the reminder is %s', async (change) => {
    mocks.list.mockResolvedValue([]);
    mocks.patch.mockRejectedValueOnce(new Error('offline'));
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    mocks.user = { id: 'qa', preferencias: { lembretes_personalizados: [deliveredOnce] } };
    const { rerender } = renderHook(() => usePersonalizedReminders());
    await act(async () => dispatchDelivery());
    mocks.user = { id: 'qa', preferencias: { lembretes_personalizados: change === 'removed' ? [] : [
      { ...deliveredOnce, schedule: { kind: 'once', at: '2026-10-02T15:00:00.000Z' } },
    ] } };
    rerender();
    await act(async () => window.dispatchEvent(new Event('focus')));
    expect(mocks.patch).toHaveBeenCalledOnce();
    expect(localStorage.getItem('evolyn:pending-reminder-deliveries:qa')).toBeNull();
  });

  it('keeps an offline delivery for the online event without posting to another account', async () => {
    mocks.list.mockResolvedValue([]);
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    mocks.user = { id: 'qa', preferencias: { lembretes_personalizados: [deliveredOnce] } };
    const { rerender } = renderHook(() => usePersonalizedReminders());
    await act(async () => dispatchDelivery());
    expect(mocks.patch).not.toHaveBeenCalled();
    mocks.user = { id: 'other-account', preferencias: { lembretes_personalizados: [deliveredOnce] } };
    rerender();
    online.mockReturnValue(true);
    await act(async () => window.dispatchEvent(new Event('online')));
    expect(mocks.patch).not.toHaveBeenCalled();
    mocks.user = { id: 'qa', preferencias: { lembretes_personalizados: [deliveredOnce] } };
    rerender();
    await waitFor(() => expect(mocks.patch).toHaveBeenCalledOnce());
  });

  it('agenda só os pessoais enquanto a rotina não carregou e completa quando carrega', async () => {
    mocks.routine = { userId: null, blocks: [], logs: [], loaded: false, loading: true, error: false };
    const { rerender } = renderHook(() => usePersonalizedReminders());
    expect(mocks.sync).toHaveBeenCalledWith([], expect.objectContaining({ scope: 'personal' }));
    mocks.routine = { userId: 'qa', blocks: [], logs: [], loaded: true, loading: false, error: false };
    rerender();
    await waitFor(() => expect(mocks.sync).toHaveBeenLastCalledWith([], expect.objectContaining({ scope: 'complete' })));
  });

  it('keeps personalized notices usable when optional sources fail', async () => {
    mocks.list.mockRejectedValue(new Error('offline'));
    mocks.sources.error = true;
    const personal: PersonalizedReminder = {
      version: 2, id: 'personal-ready', title: 'Pausa', message: '', icon: 'neutral', color: 'neutral',
      sound: 'silent', enabled: true, schedule: { kind: 'recurring', weekdays: [1], times: ['09:00'] },
      createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
    };
    mocks.user = { id: 'qa', preferencias: { lembretes_personalizados: [personal] } };
    renderHook(() => usePersonalizedReminders());
    await act(async () => { await Promise.resolve(); });
    expect(mocks.sync).toHaveBeenLastCalledWith([personal], expect.objectContaining({ scope: 'personal' }));
  });

  it('keeps a due once reminder enabled until delivery is confirmed', async () => {
    mocks.list.mockResolvedValue([]);
    const once: PersonalizedReminder = {
      version: 2, id: 'once-awaiting-delivery', title: 'Pausa', message: '', icon: 'neutral', color: 'neutral',
      sound: 'app_default', enabled: true,
      schedule: { kind: 'once', at: new Date(Date.now() - 60_000).toISOString() },
      createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
    };
    mocks.user = { id: 'qa', preferencias: { lembretes_personalizados: [once] } };
    renderHook(() => usePersonalizedReminders());
    await waitFor(() => expect(mocks.sync).toHaveBeenCalled());
    expect(mocks.patch).not.toHaveBeenCalled();
    expect(mocks.sync.mock.calls.at(-1)?.[0]).toContainEqual(once);

    act(() => window.dispatchEvent(new CustomEvent('evolyn:personal-reminder-delivered', {
      detail: { reminderId: once.id, scheduledAt: once.schedule.kind === 'once' ? once.schedule.at : '' },
    })));
    expect(mocks.patch).toHaveBeenCalledWith(once.id, once.schedule.kind === 'once' ? once.schedule.at : '');
  });

  it('preserves both confirmations when two once reminders are delivered together', () => {
    mocks.list.mockResolvedValue([]);
    const once: PersonalizedReminder = {
      version: 2, id: 'first', title: 'Pausa', message: '', icon: 'neutral', color: 'neutral',
      sound: 'silent', enabled: true, schedule: { kind: 'once', at: new Date().toISOString() },
      createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
    };
    mocks.user = { id: 'qa', preferencias: { lembretes_personalizados: [once, { ...once, id: 'second' }] } };
    renderHook(() => usePersonalizedReminders());
    act(() => {
      for (const reminderId of ['first', 'second']) window.dispatchEvent(new CustomEvent('evolyn:personal-reminder-delivered', {
        detail: { reminderId, scheduledAt: once.schedule.kind === 'once' ? once.schedule.at : '' },
      }));
    });
    expect(mocks.patch.mock.calls).toEqual([
      ['first', once.schedule.kind === 'once' ? once.schedule.at : ''],
      ['second', once.schedule.kind === 'once' ? once.schedule.at : ''],
    ]);
  });

  it('does not let an old notification confirmation disable a rearmed once reminder', () => {
    mocks.list.mockResolvedValue([]);
    const future: PersonalizedReminder = {
      version: 2, id: 'rearmed', title: 'Pausa', message: '', icon: 'neutral', color: 'neutral',
      sound: 'silent', enabled: true, schedule: { kind: 'once', at: new Date(Date.now() + 86_400_000).toISOString() },
      createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
    };
    mocks.user = { id: 'qa', preferencias: { lembretes_personalizados: [future] } };
    renderHook(() => usePersonalizedReminders());
    act(() => window.dispatchEvent(new CustomEvent('evolyn:personal-reminder-delivered', {
      detail: { reminderId: future.id, scheduledAt: new Date(Date.now() - 60_000).toISOString() },
    })));
    expect(mocks.patch).not.toHaveBeenCalled();
  });

  it('accepts a native confirmation representing the same instant with another ISO offset', () => {
    mocks.list.mockResolvedValue([]);
    const once: PersonalizedReminder = {
      version: 2, id: 'legacy-offset', title: 'Pausa', message: '', icon: 'neutral', color: 'neutral',
      sound: 'silent', enabled: true, schedule: { kind: 'once', at: '2026-10-01T12:01:00-03:00' },
      createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
    };
    mocks.user = { id: 'qa', preferencias: { lembretes_personalizados: [once] } };
    renderHook(() => usePersonalizedReminders());
    act(() => window.dispatchEvent(new CustomEvent('evolyn:personal-reminder-delivered', {
      detail: { reminderId: once.id, scheduledAt: '2026-10-01T15:01:00.000Z' },
    })));
    expect(mocks.patch).toHaveBeenCalledWith(once.id, '2026-10-01T12:01:00-03:00');
  });
});
