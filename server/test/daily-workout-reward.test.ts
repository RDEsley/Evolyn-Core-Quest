import { describe, expect, it, vi, beforeEach } from 'vitest';

const insertMock = vi.fn();
const fromMock = vi.fn();
const rpcMock = vi.fn();

vi.mock('../src/db.js', () => ({
  getSupabase: () => ({
    from: (...args: unknown[]) => fromMock(...args),
    rpc: (...args: unknown[]) => rpcMock(...args),
  }),
}));

import {
  awardFirstWorkoutXpOfDay,
  tryInsertDailyWorkoutReward,
} from '../src/services/daily-workout-reward.js';
import { awardWorkoutDailyXp } from '../src/services/economy.js';
import type { UserRecord } from '../src/domain/User.js';
import { DEFAULT_COSMETICOS, DEFAULT_XP_DIARIO } from '../../shared/types/index.js';
import { getTodaySaoPaulo } from '../../shared/utils/timezone.js';

const today = getTodaySaoPaulo();

function chainInsert(result: { data: unknown; error: { code?: string } | null }) {
  const terminal = {
    select: () => ({
      maybeSingle: () => Promise.resolve(result),
    }),
  };
  insertMock.mockReturnValue(terminal);
  fromMock.mockReturnValue({
    insert: insertMock,
    select: () => ({
      eq: () => ({
        eq: () => ({
          maybeSingle: () =>
            Promise.resolve({
              data: { user_id: 'u1', day_key: today, xp_awarded: 137, workout_history_id: null, created_at: '' },
              error: null,
            }),
        }),
      }),
    }),
  });
}

describe('daily workout reward claim', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('Promise.all de duas finalizações usa o vencedor persistido uma única vez', async () => {
    let winner = true;
    rpcMock.mockImplementation(async () => {
      if (winner) {
        winner = false;
        return { data: { status: 'awarded', xp: 137, first_workout_today: true, grant: { leaves: 13 } }, error: null };
      }
      return { data: { status: 'finalized', xp: 0, first_workout_today: false, grant: null }, error: null };
    });
    const user = { id: 'u1' } as UserRecord;
    const results = await Promise.all([
      awardFirstWorkoutXpOfDay(user, { historyId: 'h1', rng: () => 137 }),
      awardFirstWorkoutXpOfDay(user, { historyId: 'h2', rng: () => 149 }),
    ]);
    expect(results.map((result) => result.xp).sort((a, b) => a - b)).toEqual([0, 137]);
    expect(results.filter((result) => result.first_workout_today)).toHaveLength(1);
  });

  it('insert vencedor retorna inserted=true com XP', async () => {
    chainInsert({
      data: {
        user_id: 'u1',
        day_key: today,
        xp_awarded: 142,
        workout_history_id: null,
        created_at: '',
      },
      error: null,
    });
    const result = await tryInsertDailyWorkoutReward('u1', today, 142);
    expect(result).toEqual({ inserted: true, xp: 142 });
  });

  it('conflito único retorna XP existente sem inserted', async () => {
    chainInsert({ data: null, error: { code: '23505' } });
    const result = await tryInsertDailyWorkoutReward('u1', today, 150);
    expect(result.inserted).toBe(false);
    expect(result.xp).toBe(137);
  });

  it('duas awards síncronas no mesmo user: só a primeira credita', () => {
    const user = {
      id: 'u1',
      email: 'a@b.c',
      nome: 'A',
      gamificacao: { nivel_xp: 0, streak_atual: 0, streak_maior: 0, total_minutos: 0, conquistas: [] },
      xp_diario: {
        ...DEFAULT_XP_DIARIO,
        data_reset: today,
        ganho_hoje: 0,
        activity_ganho_hoje: 0,
        workout_awarded_today: false,
        note_rewarded_ids: [],
      },
      cosmeticos: { ...DEFAULT_COSMETICOS, moedas: 0, moedas_xp_blocos: 0, moedas_total_ganhas: 0 },
      inventario: { itens: [] },
      gems: 0,
      preferencias: {},
    } as UserRecord;

    expect(awardWorkoutDailyXp(user, 120)).toBe(120);
    expect(awardWorkoutDailyXp(user, 140)).toBe(0);
    expect(user.gamificacao.nivel_xp).toBe(120);
  });
});
