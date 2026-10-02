import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { generateReminderIntervalTimes, type PersonalizedReminder } from '@shared/reminders';
import type { LocalNotificationSchema } from '@capacitor/local-notifications';
import { notificationScheduler, PERSONAL_REMINDER_DELIVERED_EVENT } from './notification-scheduler';

const mocks = vi.hoisted(() => ({
  pending: [] as LocalNotificationSchema[],
  schedule: vi.fn(), cancel: vi.fn(),
  listeners: new Map<string, (notification: LocalNotificationSchema | {
    actionId: string;
    notification: LocalNotificationSchema;
  }) => void | Promise<void>>(),
}));
vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => true, getPlatform: () => 'android' } }));
vi.mock('@/lib/platform/web-push', () => ({ ensureWebPushSubscription: vi.fn() }));
vi.mock('@/lib/notification-native', () => ({
  androidChannelIdForSound: () => 'evolyn_reminders_v1', ensureAndroidNotificationChannels: vi.fn(), getDefaultChannelId: vi.fn(),
  openAndroidAppNotificationSettings: vi.fn(), openAndroidChannelSettings: vi.fn(), resolveNativeLargeIconPath: vi.fn(),
}));
vi.mock('@/lib/sounds', () => ({ playReminderCue: vi.fn() }));
vi.mock('@capacitor/local-notifications', () => ({ LocalNotifications: {
  checkPermissions: vi.fn().mockResolvedValue({ display: 'granted' }),
  getPending: vi.fn(async () => ({ notifications: mocks.pending })),
  registerActionTypes: vi.fn().mockResolvedValue(undefined),
  addListener: vi.fn(async (name, handler) => { mocks.listeners.set(name, handler); return { remove: vi.fn() }; }),
  schedule: mocks.schedule, cancel: mocks.cancel,
} }));

describe('native one-time reminder delivery', () => {
  const reminder: PersonalizedReminder = {
    version: 2, id: 'native-qa', title: 'Pausa', message: 'Alongue os ombros', icon: 'neutral', color: 'neutral',
    sound: 'silent', enabled: true,
    schedule: { kind: 'once', at: '2026-10-01T15:01:00.000Z' },
    createdAt: '2026-10-01T14:00:00.000Z', updatedAt: '2026-10-01T14:00:00.000Z',
  };
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-10-01T15:00:00.000Z'));
    localStorage.clear();
    mocks.pending = [];
    mocks.cancel.mockReset().mockResolvedValue(undefined);
    mocks.schedule.mockReset().mockImplementation(async ({ notifications }) => ({ notifications }));
  });
  afterEach(() => vi.useRealTimers());

  async function pendingOnce() {
    await notificationScheduler.sync([reminder]);
    const planned = mocks.schedule.mock.calls[0]![0].notifications[0] as LocalNotificationSchema;
    // Pending native schemas can omit channelId, while retaining extra.sound.
    const { channelId: _omitted, ...pending } = planned;
    void _omitted;
    pending.extra = { ...pending.extra };
    delete pending.extra.scheduledAt;
    mocks.pending = [pending];
    mocks.schedule.mockClear();
    vi.setSystemTime(new Date('2026-10-01T15:02:00.000Z'));
    return pending;
  }

  it('preserves an unchanged enabled alarm delayed by the OS without scheduling it again', async () => {
    await pendingOnce();
    await notificationScheduler.sync([reminder]);
    expect(mocks.cancel).not.toHaveBeenCalled();
    expect(mocks.schedule).not.toHaveBeenCalled();
  });

  it('schedules all 90-minute daily occurrences to fire while Android is idle', async () => {
    await notificationScheduler.sync([{ ...reminder, schedule: {
      kind: 'recurring', weekdays: [0, 1, 2, 3, 4, 5, 6],
      times: generateReminderIntervalTimes('08:00', '20:00', 90),
      interval: { minutes: 90, start: '08:00', end: '20:00' },
    } }]);
    const planned = mocks.schedule.mock.calls[0]![0].notifications as LocalNotificationSchema[];
    expect(planned).toHaveLength(8);
    expect(planned.map((item) => item.schedule)).toEqual(
      [[8, 0], [9, 30], [11, 0], [12, 30], [14, 0], [15, 30], [17, 0], [18, 30]].map(([hour, minute]) => ({
        on: { hour, minute }, allowWhileIdle: true,
      })),
    );
    mocks.pending = planned.map((item) => {
      const extra = { ...item.extra };
      delete extra.allowWhileIdle;
      return { ...item, extra, schedule: { ...item.schedule, allowWhileIdle: false } };
    });
    mocks.schedule.mockClear();
    await notificationScheduler.sync([{ ...reminder, schedule: {
      kind: 'recurring', weekdays: [0, 1, 2, 3, 4, 5, 6],
      times: generateReminderIntervalTimes('08:00', '20:00', 90),
      interval: { minutes: 90, start: '08:00', end: '20:00' },
    } }]);
    expect(mocks.cancel).toHaveBeenCalledOnce();
    expect(mocks.schedule).toHaveBeenCalledOnce();
  });

  it('does not rearm unchanged Android alarms when getPending omits allowWhileIdle', async () => {
    await notificationScheduler.sync([reminder]);
    const planned = mocks.schedule.mock.calls[0]![0].notifications[0] as LocalNotificationSchema;
    mocks.pending = [{ ...planned, schedule: { at: planned.schedule!.at } }];
    mocks.schedule.mockClear();
    await notificationScheduler.sync([reminder]);
    expect(mocks.cancel).not.toHaveBeenCalled();
    expect(mocks.schedule).not.toHaveBeenCalled();
  });

  it.each(['removed', 'disabled', 'edited'] as const)('cancels a delayed alarm that was %s', async (change) => {
    const pending = await pendingOnce();
    const next = change === 'removed' ? [] : [{ ...reminder, ...(change === 'disabled' ? { enabled: false } : { message: 'Mensagem alterada' }) }];
    await notificationScheduler.sync(next);
    expect(mocks.cancel).toHaveBeenCalledWith({ notifications: [pending] });
    expect(mocks.schedule).not.toHaveBeenCalled();
  });

  it('confirms delivery even for a silent once reminder', async () => {
    await pendingOnce();
    const delivered = vi.fn();
    window.addEventListener(PERSONAL_REMINDER_DELIVERED_EVENT, delivered);
    mocks.listeners.get('localNotificationReceived')!(mocks.pending[0]!);
    expect(delivered).toHaveBeenCalledOnce();
    window.removeEventListener(PERSONAL_REMINDER_DELIVERED_EVENT, delivered);
  });

  it('preserves pending derived reminders while a partial personal snapshot removes a notice', async () => {
    const derived = { ...reminder, id: 'system:training:15:01' };
    await notificationScheduler.sync([reminder, derived]);
    mocks.pending = mocks.schedule.mock.calls[0]![0].notifications;
    const personalPending = mocks.pending.find((item) => item.extra?.reminderId === reminder.id)!;
    mocks.schedule.mockClear();
    await notificationScheduler.sync([], { scope: 'personal' });
    expect(mocks.cancel).toHaveBeenCalledWith({ notifications: [personalPending] });
    expect(mocks.schedule).not.toHaveBeenCalled();
  });

  async function snoozeDeliveredOnce() {
    const delivered = await pendingOnce();
    mocks.pending = [];
    mocks.schedule.mockImplementation(async ({ notifications }) => {
      mocks.pending = [...mocks.pending, ...notifications];
      return { notifications };
    });
    let confirmationSync: Promise<void> | undefined;
    const onConfirmed = () => {
      confirmationSync = notificationScheduler.sync([{ ...reminder, enabled: false }]);
    };
    window.addEventListener(PERSONAL_REMINDER_DELIVERED_EVENT, onConfirmed);
    try {
      await mocks.listeners.get('localNotificationActionPerformed')!({
        actionId: 'snooze', notification: delivered,
      });
      await confirmationSync;
    } finally {
      window.removeEventListener(PERSONAL_REMINDER_DELIVERED_EVENT, onConfirmed);
    }
    return mocks.pending[0]!;
  }

  it('keeps a snoozed once alarm after delivery confirmation disables its original toggle', async () => {
    const snoozed = await snoozeDeliveredOnce();
    expect(snoozed.extra?.snoozed).toBe(true);
    expect(snoozed.schedule?.at).toEqual(new Date('2026-10-01T15:17:00.000Z'));
    expect(mocks.cancel).not.toHaveBeenCalled();
    expect(mocks.schedule).toHaveBeenCalledOnce();
    await notificationScheduler.sync([{ ...reminder, enabled: false }]);
    expect(mocks.schedule).toHaveBeenCalledOnce();
  });

  it.each(['removed', 'edited', 'opt-out'] as const)('cancels a snoozed once alarm after %s', async (change) => {
    const snoozed = await snoozeDeliveredOnce();
    mocks.cancel.mockClear();
    const next = change === 'removed' ? [] : [{
      ...reminder, enabled: false,
      ...(change === 'edited' ? { message: 'Nova configuração' } : {}),
    }];
    await notificationScheduler.sync(next, { optOut: change === 'opt-out' });
    expect(mocks.cancel).toHaveBeenCalledWith({ notifications: [snoozed] });
    expect(mocks.schedule).toHaveBeenCalledOnce();
  });

  it('allows a rearmed once occurrence to be snoozed again', async () => {
    await snoozeDeliveredOnce();
    vi.setSystemTime(new Date('2026-10-02T15:00:00.000Z'));
    const rearmed: PersonalizedReminder = {
      ...reminder, schedule: { kind: 'once', at: '2026-10-02T15:01:00.000Z' },
    };
    await notificationScheduler.sync([rearmed]);
    const delivered = mocks.schedule.mock.calls.at(-1)![0].notifications[0];
    mocks.pending = [];
    vi.setSystemTime(new Date('2026-10-02T15:02:00.000Z'));
    await mocks.listeners.get('localNotificationActionPerformed')!({ actionId: 'snooze', notification: delivered });
    expect(mocks.schedule).toHaveBeenCalledTimes(3);
    expect(mocks.pending[0]?.extra.snoozed).toBe(true);
  });

  it('lets a failed snooze schedule retry before marking that occurrence as handled', async () => {
    const delivered = await pendingOnce();
    mocks.pending = [];
    const onAction = mocks.listeners.get('localNotificationActionPerformed')!;
    mocks.schedule.mockRejectedValueOnce(new Error('OS busy'));
    await expect(onAction({ actionId: 'snooze', notification: delivered })).rejects.toThrow('OS busy');
    await onAction({ actionId: 'snooze', notification: delivered });
    expect(mocks.schedule).toHaveBeenCalledTimes(2);
  });
});
