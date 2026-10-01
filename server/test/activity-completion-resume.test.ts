import { beforeEach, describe, expect, it, vi } from 'vitest';

const rpc = vi.fn();
const findUser = vi.fn();
const findLog = vi.fn();
const recordAction = vi.fn();
const unlockGift = vi.fn();
const syncGamification = vi.fn();

vi.mock('../src/db.js', () => ({ getSupabase: () => ({ rpc }) }));
vi.mock('../src/domain/User.js', () => ({
  User: { findById: findUser },
  sanitizeUser: (user: unknown) => user,
}));
vi.mock('../src/repositories/activities-repository.js', () => ({
  Activities: {
    findById: vi.fn(async () => ({ id: 'activity-1', archived_at: null })),
  },
  ActivityLogs: {
    findByClientCompletion: findLog,
  },
}));
vi.mock('../src/services/active-day.js', () => ({
  recordValidDailyAction: recordAction,
}));
vi.mock('../src/services/daily-gift.js', () => ({ maybeUnlockDailyGift: unlockGift }));
vi.mock('../src/services/gamification.js', () => ({ syncUserGamification: syncGamification }));

const { completeActivity } = await import('../src/services/activities/complete.js');

const completionId = '11111111-1111-4111-8111-111111111111';
const completedAt = '2026-09-09T02:59:59.000Z'; // 23:59:59 em São Paulo
const dayKey = '2026-09-08';

function makeUser(streak = 0) {
  return {
    id: 'user-1',
    gamificacao: {
      nivel_xp: 100,
      streak_atual: streak,
      streak_maior: streak,
      conquistas: [] as string[],
      streak_freeze_notice_pending: false,
    },
    xp_diario: {
      ganho_hoje: 25,
      activity_ganho_hoje: 25,
      data_reset: dayKey,
    },
    cosmeticos: { moedas: 0 },
    inventario: { itens: [] },
    preferencias: {},
  };
}

function makeLog(routineBonus = 0) {
  return {
    id: 'log-1',
    user_id: 'user-1',
    activity_id: 'activity-1',
    activity_name_snapshot: 'Leitura',
    routine_id: routineBonus > 0 ? 'routine-1' : null,
    day_key: dayKey,
    completed_at: completedAt,
    kind: 'full' as const,
    occurrence_key: dayKey,
    client_completion_id: completionId,
    metrics: routineBonus > 0 ? { routine_bonus_xp: routineBonus } : {},
    note: null,
    duration_min: null,
    value: null,
    xp_awarded: 25 + routineBonus,
    leaves_awarded: 0,
    source: routineBonus > 0 ? ('routine' as const) : ('quick' as const),
    legacy_history_id: null,
  };
}

function input() {
  return { activityId: 'activity-1', clientCompletionId: completionId };
}

describe('completeActivity resume de efeitos derivados', () => {
  let user = makeUser();
  let persisted = false;
  let xpCredits = 0;

  beforeEach(() => {
    vi.clearAllMocks();
    user = makeUser();
    persisted = false;
    xpCredits = 0;
    findUser.mockImplementation(async () => user);
    findLog.mockImplementation(async () => (persisted ? makeLog() : null));
    recordAction.mockResolvedValue({ created_day: false, source_added: false });
    unlockGift.mockResolvedValue(null);
    syncGamification.mockImplementation(async () => user);
    rpc.mockImplementation(async () => {
      if (!persisted) {
        persisted = true;
        xpCredits += 25;
        return {
          data: {
            status: 'awarded', xp: 25, routine_bonus_xp: 0,
            meta_points_gained: 20, activity_points_today: 20, activity_points_target: 100,
            activity_xp_today: 25, activity_xp_cap: 500,
          },
          error: null,
        };
      }
      return {
        data: {
          status: 'duplicate', log: makeLog(), meta_points_gained: 0,
          activity_points_today: 20, activity_points_target: 100,
          activity_xp_today: 25, activity_xp_cap: 500,
        },
        error: null,
      };
    });
  });

  it('retoma após falha antes do Dia Ativo sem duplicar log ou XP', async () => {
    recordAction
      .mockRejectedValueOnce(new Error('transient'))
      .mockImplementationOnce(async () => {
        user.gamificacao.streak_atual = 1;
        user.gamificacao.streak_maior = 1;
        return { created_day: true, source_added: true };
      });

    await expect(completeActivity('user-1', input())).rejects.toThrow('transient');
    const retried = await completeActivity('user-1', input());

    expect(rpc).toHaveBeenCalledTimes(2);
    expect(xpCredits).toBe(25);
    expect(findLog).toHaveBeenCalledTimes(2);
    expect(recordAction).toHaveBeenCalledTimes(2);
    expect(retried.duplicate).toBe(true);
    expect(retried.streak_celebration).toEqual({ streak_anterior: 0, streak_atual: 1 });
  });

  it('usa o timestamp persistido quando o retry atravessa a meia-noite', async () => {
    recordAction.mockRejectedValueOnce(new Error('transient'));
    await expect(completeActivity('user-1', input())).rejects.toThrow('transient');
    await completeActivity('user-1', input());

    for (const [, , at] of recordAction.mock.calls) {
      expect((at as Date).toISOString()).toBe(completedAt);
    }
  });

  it('não repete Dia Ativo nem celebra se a primeira request falha depois dele', async () => {
    recordAction
      .mockResolvedValueOnce({ created_day: true, source_added: true })
      .mockResolvedValueOnce({ created_day: false, source_added: false });
    syncGamification.mockRejectedValueOnce(new Error('after-active-day'));

    await expect(completeActivity('user-1', input())).rejects.toThrow('after-active-day');
    const retried = await completeActivity('user-1', input());

    expect(xpCredits).toBe(25);
    expect(retried.streak_celebration).toBeNull();
  });

  it('reconcilia o Presente Diário elegível após retry duplicate', async () => {
    rpc.mockImplementation(async () => {
      if (!persisted) {
        persisted = true;
        xpCredits += 25;
        return {
          data: {
            status: 'awarded', xp: 25, routine_bonus_xp: 0,
            meta_points_gained: 20, activity_points_today: 100, activity_points_target: 100,
            activity_xp_today: 25, activity_xp_cap: 500,
          },
          error: null,
        };
      }
      return {
        data: {
          status: 'duplicate', log: makeLog(), meta_points_gained: 0,
          activity_points_today: 100, activity_points_target: 100,
          activity_xp_today: 25, activity_xp_cap: 500,
        },
        error: null,
      };
    });
    unlockGift.mockRejectedValueOnce(new Error('gift-transient')).mockResolvedValueOnce({ day_key: dayKey });

    await expect(completeActivity('user-1', input())).rejects.toThrow('gift-transient');
    await completeActivity('user-1', input());

    expect(unlockGift).toHaveBeenCalledTimes(2);
    expect(unlockGift).toHaveBeenNthCalledWith(2, 'user-1', dayKey);
    expect(xpCredits).toBe(25);
  });

  it('reconcilia routine_completed pelo log sem duplicar o bônus', async () => {
    findLog.mockImplementation(async () => (persisted ? makeLog(10) : null));
    rpc.mockImplementation(async () => {
      if (!persisted) {
        persisted = true;
        xpCredits += 35;
        return { data: { status: 'awarded', xp: 35, routine_bonus_xp: 10 }, error: null };
      }
      return { data: { status: 'duplicate', log: makeLog(10) }, error: null };
    });
    recordAction.mockRejectedValueOnce(new Error('transient'));

    await expect(completeActivity('user-1', input())).rejects.toThrow('transient');
    await completeActivity('user-1', input());

    expect(xpCredits).toBe(35);
    expect(recordAction).toHaveBeenCalledWith('user-1', 'routine_completed', new Date(completedAt));
  });
});
