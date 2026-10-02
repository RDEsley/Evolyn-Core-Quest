import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PersonalizedReminder } from '@shared/reminders';
import { notificationScheduler, PERSONAL_REMINDER_DELIVERED_EVENT } from './notification-scheduler';

const mocks = vi.hoisted(() => ({ subscribe: vi.fn(), cue: vi.fn() }));
vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => false } }));
vi.mock('@/lib/platform/web-push', () => ({ ensureWebPushSubscription: mocks.subscribe }));
vi.mock('@/lib/notification-native', () => ({
  androidChannelIdForSound: vi.fn(), ensureAndroidNotificationChannels: vi.fn(), getDefaultChannelId: vi.fn(),
  openAndroidAppNotificationSettings: vi.fn(), openAndroidChannelSettings: vi.fn(), resolveNativeLargeIconPath: vi.fn(),
}));
vi.mock('@/lib/sounds', () => ({ playReminderCue: mocks.cue }));

describe('focused web reminder fallback', () => {
  const showNotification = vi.fn();
  const delivered = vi.fn();
  const reminder: PersonalizedReminder = {
    version: 2, id: 'personal-qa', title: 'Pausa', message: 'Alongue os ombros', icon: 'neutral', color: 'neutral',
    sound: 'silent', enabled: true,
    schedule: { kind: 'once', at: '2026-10-01T15:01:00.000Z' },
    createdAt: '2026-10-01T14:00:00.000Z', updatedAt: '2026-10-01T14:00:00.000Z',
  };
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-10-01T15:00:00.000Z'));
    localStorage.clear();
    mocks.subscribe.mockReset().mockResolvedValue(false);
    mocks.cue.mockReset();
    showNotification.mockReset().mockResolvedValue(undefined);
    delivered.mockReset();
    vi.stubGlobal('Notification', { permission: 'granted' });
    vi.stubGlobal('navigator', { serviceWorker: { getRegistration: vi.fn().mockResolvedValue({ showNotification }) } });
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
    window.addEventListener(PERSONAL_REMINDER_DELIVERED_EVENT, delivered);
  });
  afterEach(async () => {
    await notificationScheduler.sync([], { optOut: true });
    window.removeEventListener(PERSONAL_REMINDER_DELIVERED_EVENT, delivered);
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('delivers a future reminder without a focus, visibility or preferences event', async () => {
    await notificationScheduler.sync([reminder]);
    expect(showNotification).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(showNotification).toHaveBeenCalledOnce();
    expect(showNotification).toHaveBeenCalledWith(reminder.title, expect.objectContaining({ body: reminder.message }));
    expect(delivered).toHaveBeenCalledOnce();
    await vi.advanceTimersByTimeAsync(45_000);
    expect(showNotification).toHaveBeenCalledOnce();
  });

  it('stops the fallback on opt-out and does not deliver after logout', async () => {
    await notificationScheduler.sync([reminder]);
    await notificationScheduler.sync([], { optOut: true });
    await vi.advanceTimersByTimeAsync(90_000);
    expect(showNotification).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('uses background push instead of creating a duplicate focused notification', async () => {
    mocks.subscribe.mockResolvedValue(true);
    await notificationScheduler.sync([reminder]);
    await vi.advanceTimersByTimeAsync(90_000);
    expect(showNotification).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('does not restart a fallback after an obsolete subscription attempt settles', async () => {
    let finish!: (value: boolean) => void;
    mocks.subscribe.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
    const oldSync = notificationScheduler.sync([reminder]);
    await vi.advanceTimersByTimeAsync(0);
    const stop = notificationScheduler.sync([], { optOut: true });
    finish(false);
    await Promise.all([oldSync, stop]);
    await vi.advanceTimersByTimeAsync(90_000);
    expect(showNotification).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('retains derived fallback schedules when only personal notices are updated', async () => {
    const derived = { ...reminder, id: 'system:training:15:01', title: 'Treino' };
    await notificationScheduler.sync([reminder, derived]);
    await notificationScheduler.sync([], { scope: 'personal' });
    await vi.advanceTimersByTimeAsync(60_000);
    expect(showNotification).toHaveBeenCalledOnce();
    expect(showNotification).toHaveBeenCalledWith(derived.title, expect.any(Object));
  });
});
