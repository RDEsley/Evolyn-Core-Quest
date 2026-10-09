import { beforeEach, describe, expect, it, vi } from 'vitest';
import { generateReminderIntervalTimes, type PersonalizedReminder } from '../../shared/reminders.js';

const mocks = vi.hoisted(() => ({
  list: vi.fn(), findUser: vi.fn(), send: vi.fn(), rpc: vi.fn(), claim: vi.fn(), status: vi.fn(),
  sent: vi.fn(), failed: vi.fn(), remove: vi.fn(),
}));
vi.mock('web-push', () => ({ default: { sendNotification: mocks.send } }));
vi.mock('../src/services/reminder-push-config.js', () => ({
  assertReminderPushConfigured: () => ({}), getReminderPushLookbackMinutes: () => 15,
  ReminderPushMisconfiguredError: class extends Error {},
}));
vi.mock('../src/domain/User.js', () => ({ User: { findById: mocks.findUser } }));
vi.mock('../src/db.js', () => ({ getSupabase: () => ({ rpc: mocks.rpc }) }));
vi.mock('../src/repositories/push-subscription-repository.js', () => ({
  PushSubscriptions: { listAll: mocks.list, deleteByEndpoint: mocks.remove },
  PushDeliveryLog: { claim: mocks.claim, getStatus: mocks.status, markSent: mocks.sent, markFailed: mocks.failed, pruneOlderThan: vi.fn().mockResolvedValue(undefined) },
}));
vi.mock('../src/repositories/activities-repository.js', () => ({ Activities: { list: vi.fn().mockResolvedValue([]) }, ActivityLogs: {} }));
vi.mock('../src/repositories/nutrition-repository.js', () => ({
  NutritionProfiles: { getOrNull: vi.fn().mockResolvedValue(null) }, WeightLogs: { latest: vi.fn().mockResolvedValue(null) },
  NutritionDailyMealStates: { listSkippedMealTypes: vi.fn().mockResolvedValue([]) },
}));
vi.mock('../src/services/myplant-reminder-state.js', () => ({ getMyPlantReminderState: vi.fn().mockResolvedValue(null) }));
const { dispatchDuePersonalReminders } = await import('../src/services/reminder-push.js');

describe('personal once push delivery across devices', () => {
  const reminder: PersonalizedReminder = {
    version: 2, id: 'once-qa', title: 'Pausa', message: 'Alongue os ombros', icon: 'neutral', color: 'neutral',
    sound: 'silent', enabled: true, schedule: { kind: 'once', at: '2026-10-01T15:00:00.000Z' },
    createdAt: '2026-10-01T14:00:00.000Z', updatedAt: '2026-10-01T14:00:00.000Z',
  };
  let stored: { notificacoes_opt_out: boolean; lembretes_personalizados: PersonalizedReminder[] };
  beforeEach(() => {
    stored = { notificacoes_opt_out: false, lembretes_personalizados: [reminder] };
    mocks.list.mockReset().mockResolvedValue(['desktop', 'phone'].map((id) => ({
      id, user_id: 'qa', endpoint: `https://push.invalid/${id}`, p256dh: 'fake', auth: 'fake', time_zone: 'UTC',
    })));
    mocks.rpc.mockReset().mockResolvedValue({ data: true, error: null });
    mocks.findUser.mockReset().mockImplementation(async () => ({
      id: 'qa', preferencias: stored,
    }));
    mocks.send.mockReset().mockResolvedValue(undefined);
    mocks.claim.mockReset().mockResolvedValue('send');
    mocks.status.mockReset().mockResolvedValue('sent');
    mocks.sent.mockReset().mockResolvedValue(undefined);
    mocks.failed.mockReset().mockResolvedValue(undefined);
    mocks.remove.mockReset().mockResolvedValue(undefined);
  });

  it('sends to both eligible devices before atomically acknowledging the occurrence', async () => {
    await dispatchDuePersonalReminders(new Date('2026-10-01T15:01:00.000Z'));
    expect(mocks.send).toHaveBeenCalledTimes(2);
    expect(mocks.rpc).toHaveBeenCalledExactlyOnceWith('acknowledge_personal_reminder_delivery', {
      p_user_id: 'qa', p_reminder_id: reminder.id, p_scheduled_at: reminder.schedule.kind === 'once' ? reminder.schedule.at : '',
      p_delivered_at: '2026-10-01T15:01:00.000Z',
    });
    expect(mocks.rpc.mock.invocationCallOrder[0]).toBeGreaterThan(mocks.send.mock.invocationCallOrder[1]!);
    expect(mocks.findUser).toHaveBeenCalledExactlyOnceWith('qa', { lean: true });
  });

  it('delivers consecutive 90-minute occurrences with distinct receipts and prompt push priority', async () => {
    stored.lembretes_personalizados = [{
      ...reminder,
      schedule: { kind: 'recurring', weekdays: [0, 1, 2, 3, 4, 5, 6],
        times: generateReminderIntervalTimes('08:00', '20:00', 90),
        interval: { minutes: 90, start: '08:00', end: '20:00' } },
    }];
    mocks.list.mockResolvedValue([{ id: 'phone', user_id: 'qa', endpoint: 'https://push.invalid/phone',
      time_zone: 'America/Sao_Paulo' }]);
    for (const at of ['11:00', '12:30', '14:00']) {
      await dispatchDuePersonalReminders(new Date(`2026-10-02T${at}:00.000Z`));
    }
    expect(mocks.send).toHaveBeenCalledTimes(3);
    const keys = mocks.send.mock.calls.map(([, payload, options]) => {
      expect(options).toEqual({ TTL: 900, urgency: 'high' });
      return JSON.parse(payload).data.occurrenceKey;
    });
    expect(new Set(keys).size).toBe(3);
    expect(mocks.rpc).not.toHaveBeenCalled();
    await dispatchDuePersonalReminders(new Date('2026-10-02T13:15:00.000Z'));
    expect(mocks.send).toHaveBeenCalledTimes(3);
  });

  it('keeps the occurrence enabled for retry when one device has a transient failure', async () => {
    mocks.send.mockResolvedValueOnce(undefined).mockRejectedValueOnce({ statusCode: 503 });
    await dispatchDuePersonalReminders(new Date('2026-10-01T15:01:00.000Z'));
    expect(mocks.send).toHaveBeenCalledTimes(2);
    expect(mocks.rpc).not.toHaveBeenCalled();

    mocks.send.mockClear().mockResolvedValue(undefined);
    mocks.claim.mockResolvedValueOnce('skip').mockResolvedValueOnce('send');
    await dispatchDuePersonalReminders(new Date('2026-10-01T15:03:00.000Z'));
    expect(mocks.send).toHaveBeenCalledOnce();
    expect(mocks.rpc).toHaveBeenCalledExactlyOnceWith('acknowledge_personal_reminder_delivery', expect.objectContaining({
      p_scheduled_at: '2026-10-01T15:00:00.000Z', p_delivered_at: '2026-10-01T15:03:00.000Z',
    }));
  });

  it('acknowledges only the delivered occurrence without resubmitting a profile after a rearm', async () => {
    mocks.send.mockImplementation(async () => {
      stored = { ...stored, lembretes_personalizados: [{ ...reminder, schedule: { kind: 'once', at: '2026-10-02T15:00:00.000Z' } }] };
    });
    mocks.rpc.mockResolvedValue({ data: false, error: null });
    await dispatchDuePersonalReminders(new Date('2026-10-01T15:01:00.000Z'));
    expect(mocks.rpc).toHaveBeenCalledExactlyOnceWith('acknowledge_personal_reminder_delivery', {
      p_user_id: 'qa', p_reminder_id: reminder.id, p_scheduled_at: '2026-10-01T15:00:00.000Z',
      p_delivered_at: '2026-10-01T15:01:00.000Z',
    });
    expect(mocks.findUser).toHaveBeenCalledExactlyOnceWith('qa', { lean: true });
  });

  it('does not disable a once reminder while an existing device is waiting for retry cooldown', async () => {
    mocks.claim.mockResolvedValueOnce('send').mockResolvedValueOnce('skip');
    mocks.status.mockResolvedValue('failed');
    await dispatchDuePersonalReminders(new Date('2026-10-01T15:01:00.000Z'));
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it('treats the same absolute occurrence as shared across device time zones', async () => {
    mocks.list.mockResolvedValue([
      { id: 'desktop', user_id: 'qa', endpoint: 'https://push.invalid/desktop', time_zone: 'UTC' },
      { id: 'phone', user_id: 'qa', endpoint: 'https://push.invalid/phone', time_zone: 'America/Sao_Paulo' },
    ]);
    mocks.send.mockResolvedValueOnce(undefined).mockRejectedValueOnce({ statusCode: 503 });
    await dispatchDuePersonalReminders(new Date('2026-10-01T15:01:00.000Z'));
    expect(mocks.send).toHaveBeenCalledTimes(2);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it('reports an acknowledgement failure and retries it without resending delivered pushes', async () => {
    const error = new Error('Acknowledgement unavailable');
    const report = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    mocks.rpc.mockResolvedValueOnce({ data: null, error });
    try {
      await dispatchDuePersonalReminders(new Date('2026-10-01T15:01:00.000Z'));
      expect(report).toHaveBeenCalledWith('Falha ao auto-desativar lembrete único:', error);
      mocks.send.mockClear();
      mocks.claim.mockResolvedValue('skip');

      await dispatchDuePersonalReminders(new Date('2026-10-01T15:02:00.000Z'));

      expect(mocks.send).not.toHaveBeenCalled();
      expect(mocks.rpc).toHaveBeenCalledTimes(2);
    } finally {
      report.mockRestore();
    }
  });
});
