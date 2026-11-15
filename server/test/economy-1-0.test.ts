import { describe, expect, it } from 'vitest';
import { rollHarvest, HARVEST_JACKPOT_GOLDEN, HARVEST_JACKPOT_LEAVES } from '../../shared/economy/daily-harvest.js';
import { computeWeeklyStreak } from '../../shared/streak/weekly.js';
import { MAX_ACCOUNT_LEVEL, xpLevelFromTotal, xpRequiredForNextLevel, xpFloorForLevel } from '../../shared/types/xp-level.js';
import { QUEST_REWARDS, selectQuestsForUser, isAssignmentCurrent, type QuestContext } from '../../shared/quests/catalog.js';

const seq = (...values: number[]) => () => values.shift() ?? 0.99;

describe('colheita diária', () => {
  it('Folhas entre 9 e 99, nunca douradas junto', () => {
    expect(rollHarvest(seq(0.5, 0)).leaves).toBe(9);
    expect(rollHarvest(seq(0.5, 0.99999)).leaves).toBe(99);
    expect(rollHarvest(seq(0.5, 0.5))).toMatchObject({ kind: 'leaves', golden: 0, jackpot: false });
  });
  it('valores altos de Folhas são raros', () => {
    // metade das colheitas fica abaixo de 25 Folhas
    expect(rollHarvest(seq(0.5, 0.5)).leaves).toBeLessThan(25);
  });
  it('douradas: 1% de chance, de 2 a 10, sem Folhas', () => {
    expect(rollHarvest(seq(0.0001, 0))).toMatchObject({ kind: 'golden', golden: 2, leaves: 0, jackpot: false });
    expect(rollHarvest(seq(0.0100, 0.99999))).toMatchObject({ kind: 'golden', golden: 10 });
    expect(rollHarvest(seq(0.0101, 0.5)).kind).toBe('leaves');
  });
  it('jackpot de 0,01%: 20 douradas ou 200 Folhas', () => {
    expect(rollHarvest(seq(0.00009, 0.2))).toMatchObject({ jackpot: true, kind: 'golden', golden: HARVEST_JACKPOT_GOLDEN, leaves: 0 });
    expect(rollHarvest(seq(0.00009, 0.7))).toMatchObject({ jackpot: true, kind: 'leaves', leaves: HARVEST_JACKPOT_LEAVES, golden: 0 });
    expect(rollHarvest(seq(0.0001, 0.5)).jackpot).toBe(false);
  });
});

describe('sequência semanal', () => {
  const today = '2026-11-12'; // quinta
  it('conta semanas com 3 dias ativos e só soma a atual depois de garantida', () => {
    const days = ['2026-11-02', '2026-11-03', '2026-11-04', '2026-10-26', '2026-10-27', '2026-10-28', '2026-11-09', '2026-11-10'];
    expect(computeWeeklyStreak(days, today, 3)).toMatchObject({ current: 2, thisWeek: { activeDays: 2, secured: false } });
    expect(computeWeeklyStreak([...days, '2026-11-11'], today, 3)).toMatchObject({ current: 3, thisWeek: { secured: true } });
  });
  it('semana sem a meta quebra a sequência; Folga cobre se fechar a ponte', () => {
    const days = ['2026-10-26', '2026-10-27', '2026-10-28', '2026-11-03'];
    const broken = computeWeeklyStreak(days, today, 3, [], 1);
    expect(broken.current).toBe(0);
    expect(broken.bridgeWeeks).toEqual(['2026-11-02']);
    expect(computeWeeklyStreak(days, today, 3, ['2026-11-02']).current).toBe(2);
  });
  it('sem Folgas suficientes não cobre nada', () => {
    expect(computeWeeklyStreak(['2026-10-19', '2026-10-20', '2026-10-21'], today, 3, [], 1).bridgeWeeks).toEqual([]);
  });
});

describe('nível 1.0', () => {
  it('máximo 100 e custo fixo de 7 500 a partir do 50', () => {
    expect(MAX_ACCOUNT_LEVEL).toBe(100);
    expect(xpRequiredForNextLevel(50)).toBe(7_500);
    expect(xpRequiredForNextLevel(99)).toBe(7_500);
    expect(xpLevelFromTotal(xpFloorForLevel(100) + 10_000_000)).toBe(100);
  });
  it('curva até o 50 não muda (ninguém perde nível)', () => {
    expect(xpFloorForLevel(10)).toBe(2_700);
    expect(xpFloorForLevel(50)).toBe(136_200);
  });
});

describe('missões 1.0', () => {
  const ctx: QuestContext = {
    routineTasksToday: 4, routineDoneToday: 0, routineOnTimeToday: 0, routineDoneThisWeek: 0, routineDoneThisMonth: 0,
    routineDaysThisWeek: 0, perfectDaysThisMonth: 0, hasRoutineTasks: true, trainedToday: false, trainingDayToday: true,
    weeklyTrainingDays: 3, workoutsThisWeek: 0, workoutsThisMonth: 0, activeToday: false, activeDaysThisWeek: 0,
    activeDaysThisMonth: 0, weeklyGoal: 3, daysRemainingInMonth: 18, dayOfMonth: 12, nutritionSetup: true,
    mealsLoggedToday: 0, nutritionDaysThisWeek: 0, nutritionDaysThisMonth: 0,
  };
  it('3 por período, estáveis, com recompensa do período', () => {
    const quests = selectQuestsForUser('u1', ctx, new Date('2026-11-12T15:00:00Z'));
    expect(quests.filter((q) => q.scope === 'daily')).toHaveLength(3);
    expect(quests.filter((q) => q.scope === 'weekly')).toHaveLength(3);
    expect(quests.filter((q) => q.scope === 'monthly')).toHaveLength(3);
    expect(quests.find((q) => q.scope === 'monthly')).toMatchObject(QUEST_REWARDS.monthly);
    expect(selectQuestsForUser('u1', ctx, new Date('2026-11-12T20:00:00Z')).map((q) => q.id)).toEqual(quests.map((q) => q.id));
  });
  it('sem rotina nem plano ainda tem missões válidas', () => {
    const empty = { ...ctx, routineTasksToday: 0, hasRoutineTasks: false, trainingDayToday: false, weeklyTrainingDays: 0, nutritionSetup: false };
    const quests = selectQuestsForUser('u2', empty);
    expect(quests.length).toBeGreaterThanOrEqual(3);
    expect(isAssignmentCurrent(quests.map((q) => q.id))).toBe(true);
    expect(isAssignmentCurrent(['daily_1_activity'])).toBe(false);
  });
});
