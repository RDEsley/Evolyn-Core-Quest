import { describe, expect, it } from 'vitest';
import {
  ACTIVITY_NOTE_DAILY_XP_CAP,
  ACTIVITY_META_POINTS_TARGET,
  ACTIVITY_META_POINTS_PER_ACTIVITY,
  QUICK_NOTE_META_POINTS,
  QUICK_NOTE_XP,
  WORKOUT_DAILY_XP,
} from '../../shared/economy/activity-xp.js';
import { computeActivityReward } from '../../shared/activities/rewards.js';
import {
  DAILY_GIFT_BANDS,
  dailyGiftTypeFromRoll,
  DAILY_GIFT_SECRET_FALLBACK_GOLDEN,
  DAILY_GIFT_MYTHIC_FALLBACK_LEAVES,
} from '../../shared/economy/daily-gift.js';
import {
  awardActivityXp,
  awardActivityMetaPoints,
  awardQuickNoteReward,
  awardWorkoutDailyXp,
} from '../src/services/economy.js';
import {
  applyDailyGiftReward,
  legendaryBorderPool,
  mythicTitlePool,
  rollDailyGiftReward,
  secretCosmeticPool,
} from '../src/services/daily-gift.js';
import { ADMIN_MOLDURA_ID } from '../src/types/index.js';
import type { UserRecord } from '../src/domain/User.js';
import { DEFAULT_COSMETICOS, DEFAULT_XP_DIARIO } from '../../shared/types/index.js';
import { getTodaySaoPaulo } from '../../shared/utils/timezone.js';

const today = getTodaySaoPaulo();

function makeUser(overrides: Partial<UserRecord> = {}): UserRecord {
  return {
    id: 'user-1',
    email: 't@test.local',
    nome: 'Test',
    gamificacao: {
      nivel_xp: 0,
      streak_atual: 0,
      streak_maior: 0,
      total_minutos: 0,
      conquistas: [],
    },
    xp_diario: {
      ...DEFAULT_XP_DIARIO,
      data_reset: today,
      ganho_hoje: 0,
      activity_ganho_hoje: 0,
      workout_awarded_today: false,
      note_rewarded_ids: [],
    },
    cosmeticos: {
      ...DEFAULT_COSMETICOS,
      moedas: 0,
      moedas_xp_blocos: 0,
      moedas_total_ganhas: 0,
      desbloqueados: [],
    },
    inventario: { itens: [] },
    gems: 0,
    preferencias: {},
    ...overrides,
  } as UserRecord;
}

describe('Activity Meta and XP are independent', () => {
  it('uses 50/25 XP for the first five distinct activities and 5 XP after that', () => {
    expect(computeActivityReward({ kind: 'full', alreadyCompletedToday: false, distinctActivitiesToday: 0 }).xp).toBe(50);
    expect(computeActivityReward({ kind: 'minimum', alreadyCompletedToday: false, distinctActivitiesToday: 0 }).xp).toBe(25);
    expect(computeActivityReward({ kind: 'full', alreadyCompletedToday: false, distinctActivitiesToday: 5 }).xp).toBe(5);
    expect(computeActivityReward({ kind: 'minimum', alreadyCompletedToday: false, distinctActivitiesToday: 5 }).xp).toBe(5);
    expect(ACTIVITY_NOTE_DAILY_XP_CAP).toBe(500);
    expect(ACTIVITY_META_POINTS_TARGET).toBe(100);
  });

  it('clamps activity Meta points independently from XP', () => {
    const user = makeUser();
    for (let i = 0; i < 5; i += 1) {
      expect(awardActivityMetaPoints(user, ACTIVITY_META_POINTS_PER_ACTIVITY)).toBe(20);
      awardActivityXp(user, 50);
    }
    expect(user.xp_diario.activity_pontos_hoje).toBe(100);
    expect(user.xp_diario.activity_ganho_hoje).toBe(250);
    expect(awardActivityMetaPoints(user, ACTIVITY_META_POINTS_PER_ACTIVITY)).toBe(0);
    expect(awardActivityXp(user, 5)).toBe(5);
  });

  it('keeps workout XP outside the activity pool', () => {
    const user = makeUser();
    expect(awardWorkoutDailyXp(user)).toBe(WORKOUT_DAILY_XP);
    expect(user.xp_diario.activity_ganho_hoje).toBe(0);
    expect(user.xp_diario.workout_awarded_today).toBe(true);
    expect(awardWorkoutDailyXp(user)).toBe(0);
    expect(awardActivityXp(user, 50)).toBe(50);
    expect(user.xp_diario.activity_ganho_hoje).toBe(50);
  });
});
describe('Quick Notes reward XP and Meta points once per item/day', () => {
  it('awards five XP and five points once, and does not farm on toggle', () => {
    const user = makeUser();
    expect(QUICK_NOTE_XP).toBe(5);
    expect(QUICK_NOTE_META_POINTS).toBe(5);
    expect(awardQuickNoteReward(user, 'note-1')).toEqual({ xp: 5, metaPoints: 5 });
    expect(awardQuickNoteReward(user, 'note-1')).toEqual({ xp: 0, metaPoints: 0 });
    expect(awardQuickNoteReward(user, 'note-2')).toEqual({ xp: 5, metaPoints: 5 });
    expect(user.xp_diario.note_rewarded_ids).toEqual(['note-1', 'note-2']);
    expect(user.xp_diario.activity_ganho_hoje).toBe(10);
    expect(user.xp_diario.activity_pontos_hoje).toBe(10);
  });
});
describe('Economy 2.0 — treino diário', () => {
  it('primeiro treino 100 XP; segundo 0', () => {
    const user = makeUser();
    expect(awardWorkoutDailyXp(user)).toBe(100);
    expect(awardWorkoutDailyXp(user)).toBe(0);
    expect(user.gamificacao.nivel_xp).toBe(100);
  });
});

describe('Economy 2.0 — presente diário RNG', () => {
  it('bandas somam 100% (10000 bp)', () => {
    expect(DAILY_GIFT_BANDS[DAILY_GIFT_BANDS.length - 1]?.endBp).toBe(10_000);
    const types = DAILY_GIFT_BANDS.map((b) => dailyGiftTypeFromRoll(b.endBp - 1));
    expect(types).toEqual([
      'xp',
      'leaves',
      'frozen',
      'golden',
      'legendary_border',
      'mythic_title',
      'secret',
    ]);
  });

  it('roll determinístico por bp respeita faixas', () => {
    expect(dailyGiftTypeFromRoll(0)).toBe('xp');
    expect(dailyGiftTypeFromRoll(5499)).toBe('xp');
    expect(dailyGiftTypeFromRoll(5500)).toBe('leaves');
    expect(dailyGiftTypeFromRoll(9099)).toBe('leaves');
    expect(dailyGiftTypeFromRoll(9100)).toBe('leaves');
    expect(dailyGiftTypeFromRoll(9400)).toBe('frozen');
    expect(dailyGiftTypeFromRoll(9599)).toBe('frozen');
    expect(dailyGiftTypeFromRoll(9600)).toBe('golden');
    expect(dailyGiftTypeFromRoll(9799)).toBe('golden');
    expect(dailyGiftTypeFromRoll(9800)).toBe('legendary_border');
    expect(dailyGiftTypeFromRoll(9899)).toBe('legendary_border');
    expect(dailyGiftTypeFromRoll(9900)).toBe('mythic_title');
    expect(dailyGiftTypeFromRoll(9989)).toBe('mythic_title');
    expect(dailyGiftTypeFromRoll(9990)).toBe('secret');
    expect(dailyGiftTypeFromRoll(9999)).toBe('secret');
  });

  it('pool secreto nunca inclui borda_admin; fallbacks quando vazio', () => {
    const ownedAll = new Set(
      [
        ...legendaryBorderPool(new Set()),
        ...mythicTitlePool(new Set()),
        ...secretCosmeticPool(new Set()),
        ADMIN_MOLDURA_ID,
      ],
    );
    expect(secretCosmeticPool(ownedAll)).toHaveLength(0);
    expect(secretCosmeticPool(new Set()).includes(ADMIN_MOLDURA_ID)).toBe(false);

    const user = makeUser({
      cosmeticos: {
        ...DEFAULT_COSMETICOS,
        desbloqueados: [...ownedAll],
      },
    } as Partial<UserRecord>);

    const secret = rollDailyGiftReward(user, { rollBp: 9990 });
    expect(secret.type).toBe('golden');
    expect(secret.golden).toBe(DAILY_GIFT_SECRET_FALLBACK_GOLDEN);
    expect(secret.fallback).toBe(true);

    const mythic = rollDailyGiftReward(user, { rollBp: 9900 });
    expect(mythic.type).toBe('leaves');
    expect(mythic.leaves).toBe(DAILY_GIFT_MYTHIC_FALLBACK_LEAVES);
    expect(mythic.fallback).toBe(true);
  });

  it('reserva cosméticos já sorteados no mesmo lote', () => {
    const user = makeUser();
    const allMythicTitles = new Set(mythicTitlePool(new Set()));

    const reward = rollDailyGiftReward(user, {
      rollBp: 9900,
      excludedCosmeticIds: allMythicTitles,
    });

    expect(reward.type).toBe('leaves');
    expect(reward.leaves).toBe(DAILY_GIFT_MYTHIC_FALLBACK_LEAVES);
    expect(reward.fallback).toBe(true);
  });

  it('apply concede XP/folhas/gems/frozen/cosmetic sem consumir pool de atividade', () => {
    const user = makeUser();
    user.xp_diario.activity_ganho_hoje = ACTIVITY_NOTE_DAILY_XP_CAP;
    applyDailyGiftReward(user as never, { type: 'xp', xp: 35 });
    expect(user.gamificacao.nivel_xp).toBe(35);
    expect(user.xp_diario.activity_ganho_hoje).toBe(ACTIVITY_NOTE_DAILY_XP_CAP);

    applyDailyGiftReward(user as never, { type: 'leaves', leaves: 20 });
    expect(user.cosmeticos.moedas).toBe(20);

    applyDailyGiftReward(user as never, { type: 'golden', golden: 2 });
    expect(user.gems).toBe(2);

    applyDailyGiftReward(user as never, { type: 'frozen', frozen: 1 });
    expect(user.inventario.itens.some((i) => i.item_id === 'frozen_streak' && i.quantidade >= 1)).toBe(
      true,
    );

    const border = legendaryBorderPool(new Set())[0];
    if (border) {
      applyDailyGiftReward(user as never, { type: 'legendary_border', cosmetic_id: border });
      expect(user.cosmeticos.desbloqueados).toContain(border);
      expect(user.cosmeticos.desbloqueados).not.toContain(ADMIN_MOLDURA_ID);
    }
  });
});
