import { describe, expect, it } from 'vitest';
import {
  isValidDailyWorkoutXp,
  rollDailyWorkoutXp,
  WORKOUT_DAILY_XP_MAX,
  WORKOUT_DAILY_XP_MIN,
} from '../../shared/economy/workout-xp.js';
import { awardWorkoutDailyXp } from '../src/services/economy.js';
import { awardActivityXp, awardGiftXp, awardQuestXp } from '../src/services/economy.js';
import { ACTIVITY_NOTE_DAILY_XP_CAP } from '../../shared/economy/activity-xp.js';
import type { UserRecord } from '../src/domain/User.js';
import { DEFAULT_COSMETICOS, DEFAULT_XP_DIARIO } from '../../shared/types/index.js';
import { getTodaySaoPaulo } from '../../shared/utils/timezone.js';

const today = getTodaySaoPaulo();

function makeUser(): UserRecord {
  return {
    id: 'u-workout',
    email: 'w@test.local',
    nome: 'W',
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
    },
    inventario: { itens: [] },
    gems: 0,
    preferencias: {},
  } as UserRecord;
}

describe('rollDailyWorkoutXp', () => {
  it('nunca sai de 100–150 e é inteiro', () => {
    for (let i = 0; i < 200; i += 1) {
      const xp = rollDailyWorkoutXp((min, maxEx) => min + (i % (maxEx - min)));
      expect(Number.isInteger(xp)).toBe(true);
      expect(xp).toBeGreaterThanOrEqual(WORKOUT_DAILY_XP_MIN);
      expect(xp).toBeLessThanOrEqual(WORKOUT_DAILY_XP_MAX);
    }
  });

  it('100 e 150 são possíveis com RNG controlado', () => {
    expect(rollDailyWorkoutXp(() => WORKOUT_DAILY_XP_MIN)).toBe(100);
    expect(rollDailyWorkoutXp(() => WORKOUT_DAILY_XP_MAX)).toBe(150);
  });

  it('isValidDailyWorkoutXp', () => {
    expect(isValidDailyWorkoutXp(100)).toBe(true);
    expect(isValidDailyWorkoutXp(150)).toBe(true);
    expect(isValidDailyWorkoutXp(137)).toBe(true);
    expect(isValidDailyWorkoutXp(99)).toBe(false);
    expect(isValidDailyWorkoutXp(151)).toBe(false);
    expect(isValidDailyWorkoutXp(137.5)).toBe(false);
  });
});

describe('awardWorkoutDailyXp variável', () => {
  it('primeiro treino recebe o XP sorteado; segundo = 0', () => {
    const user = makeUser();
    expect(awardWorkoutDailyXp(user, 137)).toBe(137);
    expect(user.xp_diario.workout_awarded_today).toBe(true);
    expect(user.xp_diario.workout_reward_xp).toBe(137);
    expect(user.gamificacao.nivel_xp).toBe(137);
    expect(awardWorkoutDailyXp(user, 149)).toBe(0);
    expect(user.gamificacao.nivel_xp).toBe(137);
  });

  it('retry síncrono com mesmo user não duplica (idempotente por flag)', () => {
    const user = makeUser();
    expect(awardWorkoutDailyXp(user, 143)).toBe(143);
    expect(awardWorkoutDailyXp(user, 143)).toBe(0);
    expect(user.xp_diario.workout_reward_xp).toBe(143);
  });

  it('fica fora do pool de atividades e não bloqueia quest/gift XP', () => {
    const user = makeUser();
    for (let i = 0; i < 20; i += 1) awardActivityXp(user, 25);
    expect(user.xp_diario.activity_ganho_hoje).toBe(ACTIVITY_NOTE_DAILY_XP_CAP);

    expect(awardWorkoutDailyXp(user, 128)).toBe(128);
    expect(user.xp_diario.activity_ganho_hoje).toBe(ACTIVITY_NOTE_DAILY_XP_CAP);
    expect(user.gamificacao.nivel_xp).toBe(ACTIVITY_NOTE_DAILY_XP_CAP + 128);

    expect(awardQuestXp(user, 40)).toBe(40);
    expect(awardGiftXp(user, 35)).toBe(35);
    expect(user.xp_diario.activity_ganho_hoje).toBe(ACTIVITY_NOTE_DAILY_XP_CAP);
    expect(user.gamificacao.nivel_xp).toBe(ACTIVITY_NOTE_DAILY_XP_CAP + 128 + 40 + 35);
  });
});
