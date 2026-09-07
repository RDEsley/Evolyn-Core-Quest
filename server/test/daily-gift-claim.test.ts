import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getTodaySaoPaulo } from '../../shared/utils/timezone.js';

const today = getTodaySaoPaulo();

const from = vi.fn();
vi.mock('../src/db.js', () => ({
  getSupabase: () => ({ from }),
}));

const saveColumns = vi.fn(async () => undefined);
const fakeUser = {
  id: 'user-1',
  gamificacao: { nivel_xp: 500, streak_atual: 1, streak_maior: 1, total_minutos: 0, conquistas: [] },
  xp_diario: {
    ganho_hoje: 250,
    data_reset: today,
    activity_ganho_hoje: 250,
    workout_awarded_today: false,
    note_rewarded_ids: [],
  },
  cosmeticos: {
    moedas: 0,
    moedas_xp_blocos: 50,
    moedas_total_ganhas: 0,
    moldura_loja_equipada: 'borda_basica',
    titulo_equipado: null,
    som_equipado: 'som_classico',
    efeito_equipado: 'efeito_nenhum',
    banner_equipado: 'fundo_padrao',
    desbloqueados: ['borda_basica', 'som_classico', 'efeito_nenhum', 'fundo_padrao'],
    codigos_resgatados: [],
  },
  inventario: { itens: [] },
  gems: 0,
  preferencias: {},
  role: 'user' as const,
  saveColumns,
};

vi.mock('../src/domain/User.js', () => ({
  User: { findById: vi.fn(async () => fakeUser) },
  sanitizeUser: (user: typeof fakeUser) => user,
}));

const { claimDailyGift } = await import('../src/services/daily-gift.js');

function makeUpdateChain(result: { data: unknown; error: unknown }) {
  const chain: Record<string, unknown> = {};
  const terminal = Promise.resolve(result);
  chain.update = vi.fn(() => chain);
  chain.eq = vi.fn(() => chain);
  chain.is = vi.fn(() => chain);
  chain.select = vi.fn(() => chain);
  chain.maybeSingle = vi.fn(() => terminal);
  return chain;
}

function makeSelectChain(result: { data: unknown; error: unknown }) {
  const chain: Record<string, unknown> = {};
  const terminal = Promise.resolve(result);
  chain.select = vi.fn(() => chain);
  chain.eq = vi.fn(() => chain);
  chain.upsert = vi.fn(() => chain);
  chain.maybeSingle = vi.fn(() => terminal);
  (chain as { then: typeof terminal.then }).then = terminal.then.bind(terminal);
  return chain;
}

describe('claimDailyGift idempotency', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    fakeUser.gamificacao.nivel_xp = 500;
    fakeUser.xp_diario.data_reset = today;
    fakeUser.xp_diario.activity_ganho_hoje = 250;
    fakeUser.xp_diario.ganho_hoje = 250;
    fakeUser.cosmeticos.moedas = 0;
    fakeUser.gems = 0;
  });

  it('retry devolve o mesmo reward sem reaplicar', async () => {
    const stored = {
      user_id: 'user-1',
      day_key: today,
      unlocked_at: `${today}T10:00:00.000Z`,
      claimed_at: `${today}T12:00:00.000Z`,
      reward_type: 'xp',
      reward_payload: { type: 'xp', xp: 35 },
      created_at: `${today}T10:00:00.000Z`,
    };

    from.mockImplementation(() => makeSelectChain({ data: stored, error: null }));

    const first = await claimDailyGift('user-1');
    expect(first.already_claimed).toBe(true);
    expect(first.reward).toEqual({ type: 'xp', xp: 35 });
    expect(saveColumns).not.toHaveBeenCalled();

    const second = await claimDailyGift('user-1');
    expect(second.reward).toEqual(first.reward);
    expect(second.already_claimed).toBe(true);
  });

  it('primeiro claim persiste e marca already_claimed=false', async () => {
    const unlocked = {
      user_id: 'user-1',
      day_key: today,
      unlocked_at: `${today}T10:00:00.000Z`,
      claimed_at: null as string | null,
      reward_type: null as string | null,
      reward_payload: null as { type: string; xp?: number } | null,
      created_at: `${today}T10:00:00.000Z`,
    };

    let phase: 'select' | 'update' | 'status' = 'select';
    from.mockImplementation(() => {
      if (phase === 'select') {
        phase = 'update';
        return makeSelectChain({ data: unlocked, error: null });
      }
      if (phase === 'update') {
        phase = 'status';
        return makeUpdateChain({
          data: {
            ...unlocked,
            claimed_at: `${today}T12:00:00.000Z`,
            reward_type: 'xp',
            reward_payload: { type: 'xp', xp: 25 },
          },
          error: null,
        });
      }
      return makeSelectChain({
        data: {
          ...unlocked,
          claimed_at: `${today}T12:00:00.000Z`,
          reward_type: 'xp',
          reward_payload: { type: 'xp', xp: 25 },
        },
        error: null,
      });
    });

    const result = await claimDailyGift('user-1');
    expect(result.already_claimed).toBe(false);
    expect(result.reward.type).toBeTruthy();
    expect(saveColumns).toHaveBeenCalled();
  });
});
