import { randomInt } from 'node:crypto';
import { getSupabase } from '../db.js';
import { User, sanitizeUser } from '../domain/User.js';
import { hasTrainedToday } from './gamification.js';
import { rollDailyGiftReward } from './daily-gift.js';
import { getNutritionMealRewardStatus } from './nutrition-meal-reward.js';
import { NutritionProfiles } from '../repositories/nutrition-repository.js';
import { listRoutineBlocks, listRoutineLogs } from './routine.js';
import { HARVEST_KEEP_DAYS, rollHarvest, type HarvestRoll } from '../../../shared/economy/daily-harvest.js';
import { dayProgress, addDays, weekdayOfDayKey } from '../../../shared/routine/index.js';
import { getTodaySaoPaulo } from '../../../shared/utils/timezone.js';
import { FOLGA_MAX_STOCK, FOLGA_PRICE_LEAVES } from '../../../shared/economy/folga.js';
import { DAILY_GIFT_FROZEN_FALLBACK_LEAVES } from '../../../shared/economy/daily-gift.js';
import { xpLevelFromTotal } from '../types/index.js';

function httpError(status: number, message: string) {
  return Object.assign(new Error(message), { status });
}

const secureRandom = () => randomInt(0, 1_000_000) / 1_000_000;

function folgaCount(user: { inventario?: { itens?: Array<{ item_id: string; quantidade?: number }> } | null }): number {
  return (user.inventario?.itens ?? [])
    .filter((item) => item.item_id === 'frozen_streak' || item.item_id === 'energy_drink')
    .reduce((sum, item) => sum + Math.max(0, item.quantidade ?? 0), 0);
}

// ——— Colheita diária ———

export async function getHarvestStatus(userId: string) {
  const today = getTodaySaoPaulo();
  const from = addDays(today, -(HARVEST_KEEP_DAYS - 1));
  const user = await User.findById(userId, { lean: true });
  if (!user) throw httpError(404, 'Usuário não encontrado.');
  const { data, error } = await getSupabase()
    .from('daily_harvest_claims')
    .select('day_key')
    .eq('user_id', userId)
    .gte('day_key', from);
  if (error) throw error;
  const claimed = new Set((data ?? []).map((row) => String(row.day_key).slice(0, 10)));
  // Conta nova não acumula dias antes de existir.
  const createdDay = user.createdAt ? getTodaySaoPaulo(new Date(user.createdAt)) : from;
  const pending = Array.from({ length: HARVEST_KEEP_DAYS }, (_, i) => addDays(today, -i))
    .filter((day) => day >= createdDay && !claimed.has(day));
  return { pending_days: pending.length, ready: pending.length > 0, days: pending };
}

/** Colhe todos os dias pendentes (até 3). Cada dia tem seu próprio sorteio. */
export async function claimHarvest(userId: string) {
  // Só os dias realmente pendentes: hoje pode já ter sido colhido e ontem não.
  const { days } = await getHarvestStatus(userId);
  const results: Array<HarvestRoll & { day_key: string }> = [];
  for (const day of days) {
    const roll = rollHarvest(secureRandom);
    const { data, error } = await getSupabase().rpc('claim_daily_harvest_atomic', {
      p_user_id: userId,
      p_day_key: day,
      p_leaves: roll.leaves,
      p_golden: roll.golden,
      p_jackpot: roll.jackpot,
    });
    if (error) throw error;
    if ((data as { status?: string })?.status === 'claimed') results.push({ ...roll, day_key: day });
  }
  const user = await User.findById(userId);
  if (!user) throw httpError(404, 'Usuário não encontrado.');
  return {
    harvests: results,
    leaves: results.reduce((sum, item) => sum + item.leaves, 0),
    golden: results.reduce((sum, item) => sum + item.golden, 0),
    jackpot: results.some((item) => item.jackpot),
    user: sanitizeUser(user),
  };
}

// ——— Metas do dia ———

export type DailyGoalId = 'rotina' | 'treino' | 'alimentacao';

export interface DailyGoalStatus {
  id: DailyGoalId;
  label: string;
  progress: number;
  target: number;
  complete: boolean;
  claimed: boolean;
}

export async function getDailyGoals(userId: string): Promise<{ day_key: string; goals: DailyGoalStatus[] }> {
  const today = getTodaySaoPaulo();
  const user = await User.findById(userId, { lean: true });
  if (!user) throw httpError(404, 'Usuário não encontrado.');
  const [blocks, logs, trained, nutrition, claims] = await Promise.all([
    listRoutineBlocks(userId),
    listRoutineLogs(userId, today, today),
    hasTrainedToday(userId),
    NutritionProfiles.getOrNull(userId).catch(() => null),
    getSupabase().from('daily_goal_claims').select('goal').eq('user_id', userId).eq('day_key', today),
  ]);
  if (claims.error) throw claims.error;
  const claimed = new Set((claims.data ?? []).map((row) => String(row.goal)));
  const goals: DailyGoalStatus[] = [];

  const routine = dayProgress(blocks, logs, today);
  if (routine.tasks > 0) {
    const target = Math.min(3, routine.tasks);
    goals.push({ id: 'rotina', label: 'Rotina', progress: Math.min(routine.done, target), target, complete: routine.done >= target, claimed: claimed.has('rotina') });
  }

  const trainingDays = user.ab_training_profile_v2?.training_days ?? [];
  if (trainingDays.includes(weekdayOfDayKey(today))) {
    goals.push({ id: 'treino', label: 'Treino', progress: trained ? 1 : 0, target: 1, complete: trained, claimed: claimed.has('treino') });
  }

  if (nutrition?.setup_completed_at) {
    const meals = await getNutritionMealRewardStatus(userId, today).catch(() => null);
    if (meals && meals.total_slots > 0) {
      goals.push({
        id: 'alimentacao',
        label: 'Alimentação',
        progress: meals.completed_count + meals.skipped_count,
        target: meals.total_slots,
        complete: meals.complete,
        claimed: claimed.has('alimentacao'),
      });
    }
  }
  return { day_key: today, goals };
}

/** Abre o presente de uma meta cumprida hoje. O sorteio usa as faixas do Presente Diário. */
export async function claimDailyGoal(userId: string, goalId: string) {
  const { day_key, goals } = await getDailyGoals(userId);
  const goal = goals.find((item) => item.id === goalId);
  if (!goal) throw httpError(404, 'Meta não encontrada.');
  if (!goal.complete) throw httpError(409, 'Meta ainda não concluída.');
  const before = await User.findById(userId, { lean: true });
  if (!before) throw httpError(404, 'Usuário não encontrado.');
  let reward = rollDailyGiftReward(before);
  if (reward.type === 'frozen' && folgaCount(before) >= FOLGA_MAX_STOCK) {
    reward = { type: 'leaves', leaves: DAILY_GIFT_FROZEN_FALLBACK_LEAVES, fallback: true };
  }
  const { data, error } = await getSupabase().rpc('claim_daily_goal_atomic', {
    p_user_id: userId,
    p_day_key: day_key,
    p_goal: goal.id,
    p_reward: reward,
    p_xp: reward.xp ?? 0,
    p_leaves: reward.leaves ?? 0,
    p_golden: reward.golden ?? 0,
    p_frozen: reward.frozen ?? 0,
    p_cosmetic_id: reward.cosmetic_id ?? null,
  });
  if (error) throw error;
  const result = data as { status: string; reward: typeof reward };
  const user = await User.findById(userId);
  if (!user) throw httpError(404, 'Usuário não encontrado.');
  const levelBefore = xpLevelFromTotal(before.gamificacao.nivel_xp);
  const levelAfter = xpLevelFromTotal(user.gamificacao.nivel_xp);
  return {
    status: result.status,
    reward: result.reward ?? reward,
    level_up: levelAfter > levelBefore ? { level_anterior: levelBefore, level_novo: levelAfter } : null,
    user: sanitizeUser(user),
  };
}

// ——— Códigos ———

export async function purchaseFolga(userId: string) {
  const { data, error } = await getSupabase().rpc('purchase_folga_atomic', {
    p_user_id: userId,
    p_price: FOLGA_PRICE_LEAVES,
    p_max: FOLGA_MAX_STOCK,
  });
  if (error) throw error;
  const result = data as { status: string; folgas?: number; balance?: number };
  if (result.status === 'profile_missing') throw httpError(404, 'Usuário não encontrado.');
  if (result.status === 'full') throw httpError(409, `Você já tem ${FOLGA_MAX_STOCK} Folgas guardadas.`);
  if (result.status === 'insufficient') throw httpError(409, `Você precisa de ${FOLGA_PRICE_LEAVES} Folhas.`);
  const user = await User.findById(userId);
  if (!user) throw httpError(404, 'Usuário não encontrado.');
  return {
    folgas: result.folgas ?? 0,
    user: sanitizeUser(user),
    wallet_event: { currency: 'leaves', delta: -FOLGA_PRICE_LEAVES, balanceAfter: result.balance ?? 0, source: 'shop' },
  };
}

export async function redeemRewardCode(userId: string, rawCode: string) {
  const code = String(rawCode ?? '').trim().toLowerCase();
  if (!/^[a-z0-9]{3,32}$/.test(code)) throw httpError(400, 'Código inválido.');
  const { data, error } = await getSupabase().rpc('redeem_reward_code_atomic', { p_user_id: userId, p_code: code });
  if (error) throw error;
  const result = data as { status: string; reward?: Record<string, unknown> };
  if (result.status === 'invalid') throw httpError(404, 'Código inválido ou expirado.');
  if (result.status === 'already_redeemed') throw httpError(409, 'Você já usou este código.');
  const user = await User.findById(userId);
  if (!user) throw httpError(404, 'Usuário não encontrado.');
  return { reward: result.reward ?? {}, user: sanitizeUser(user) };
}
