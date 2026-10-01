import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getTodaySaoPaulo } from '../../shared/utils/timezone.js';

const today = getTodaySaoPaulo();

const from = vi.fn();
const rpc = vi.fn();
vi.mock('../src/db.js', () => ({
  getSupabase: () => ({ from, rpc }),
}));

const saveColumns = vi.fn(async () => undefined);
const fakeUser = {
  id: 'user-1',
  gamificacao: { nivel_xp: 500, streak_atual: 1, streak_maior: 1, total_minutos: 0, conquistas: [] },
  xp_diario: {
    ganho_hoje: 100,
    data_reset: today,
    activity_ganho_hoje: 0,
    activity_pontos_hoje: 100,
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
    fakeUser.xp_diario.activity_ganho_hoje = 0;
    fakeUser.xp_diario.activity_pontos_hoje = 100;
    fakeUser.xp_diario.ganho_hoje = 100;
    fakeUser.cosmeticos.moedas = 0;
    fakeUser.gems = 0;
    rpc.mockReset();
  });

  it('does not unlock or claim from activity XP without 100 Meta points', async () => {
    fakeUser.xp_diario.activity_ganho_hoje = 500;
    fakeUser.xp_diario.activity_pontos_hoje = 95;
    await expect(claimDailyGift('user-1')).rejects.toThrow('Meta de Atividade');
    expect(rpc).not.toHaveBeenCalled();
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
    rpc.mockResolvedValue({
      data: {
        status: 'already_claimed',
        reward: stored.reward_payload,
        claimed_at: stored.claimed_at,
      },
      error: null,
    });

    const first = await claimDailyGift('user-1');
    expect(first.already_claimed).toBe(true);
    expect(first.reward).toEqual({ type: 'xp', xp: 35 });
    expect(saveColumns).not.toHaveBeenCalled();

    const second = await claimDailyGift('user-1');
    expect(second.reward).toEqual(first.reward);
    expect(second.already_claimed).toBe(true);
  });

  it('duas chamadas concorrentes convergem para a mesma recompensa persistida', async () => {
    const stored = {
      user_id: 'user-1', day_key: today, unlocked_at: `${today}T10:00:00.000Z`,
      claimed_at: `${today}T12:00:00.000Z`, reward_type: 'xp',
      reward_payload: { type: 'xp' as const, xp: 35 }, created_at: `${today}T10:00:00.000Z`,
    };
    from.mockImplementation(() => makeSelectChain({ data: stored, error: null }));
    let first = true;
    rpc.mockImplementation(async () => {
      const status = first ? 'awarded' : 'already_claimed';
      first = false;
      return { data: { status, reward: stored.reward_payload, claimed_at: stored.claimed_at }, error: null };
    });
    const results = await Promise.all([claimDailyGift('user-1'), claimDailyGift('user-1')]);
    expect(results.map((result) => result.reward)).toEqual([
      stored.reward_payload,
      stored.reward_payload,
    ]);
    expect(results.filter((result) => !result.already_claimed)).toHaveLength(1);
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

    const claimed = {
      ...unlocked,
      claimed_at: `${today}T12:00:00.000Z`,
      reward_type: 'xp',
      reward_payload: { type: 'xp' as const, xp: 25 },
    };
    from.mockImplementation(() => makeSelectChain({ data: claimed, error: null }));
    rpc.mockResolvedValue({
      data: { status: 'awarded', reward: claimed.reward_payload, claimed_at: claimed.claimed_at },
      error: null,
    });

    const result = await claimDailyGift('user-1');
    expect(result.already_claimed).toBe(false);
    expect(result.reward.type).toBeTruthy();
    expect(rpc).toHaveBeenCalledWith('claim_daily_gift_atomic', expect.any(Object));
    expect(saveColumns).not.toHaveBeenCalled();
  });
});
