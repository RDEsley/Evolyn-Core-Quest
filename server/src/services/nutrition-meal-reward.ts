import { getSupabase } from '../db.js';
import type { sanitizeUser } from '../domain/User.js';
import {
  FoodLogs,
  NutritionDailyMealStates,
  NutritionProfiles,
} from '../repositories/nutrition-repository.js';
import {
  buildMealSlotProgress,
  countCompletedMealSlots,
  countSkippedMealSlots,
  isDailyMealProgressComplete,
  resolvePlannedMealSlots,
  type MealSlotProgress,
  type MealType,
} from '../../../shared/nutrition/index.js';
import { getTodaySaoPaulo } from '../../../shared/utils/timezone.js';
import type { DailyGiftRewardPayload } from './daily-gift.js';

export interface NutritionMealRewardStatus {
  day_key: string;
  planned_slots: MealType[];
  slots: MealSlotProgress[];
  completed_count: number;
  skipped_count: number;
  total_slots: number;
  complete: boolean;
  claimed: boolean;
  claimed_at: string | null;
  /** Preview label only — real reward comes from claim payload. */
  leaves: number;
  reward: DailyGiftRewardPayload | null;
}

async function getClaimRow(userId: string, dayKey: string) {
  const { data, error } = await getSupabase()
    .from('nutrition_daily_meal_claims')
    .select('*')
    .eq('user_id', userId)
    .eq('day_key', dayKey)
    .maybeSingle();
  if (error) throw error;
  return data as {
    user_id: string;
    day_key: string;
    claimed_at: string;
    leaves_awarded: number;
    slots_snapshot: unknown;
    reward_payload?: DailyGiftRewardPayload | null;
  } | null;
}

/** O presente das refeições é o mesmo da meta "Alimentação" do Início. */
async function getGoalClaimRow(userId: string, dayKey: string) {
  const { data, error } = await getSupabase()
    .from('daily_goal_claims')
    .select('reward, claimed_at')
    .eq('user_id', userId)
    .eq('day_key', dayKey)
    .eq('goal', 'alimentacao')
    .maybeSingle();
  if (error) throw error;
  return data as { reward: DailyGiftRewardPayload | null; claimed_at: string } | null;
}

export async function getNutritionMealRewardStatus(
  userId: string,
  dayKey: string = getTodaySaoPaulo(),
): Promise<NutritionMealRewardStatus> {
  const profile = await NutritionProfiles.getOrNull(userId);
  const planned = resolvePlannedMealSlots(profile?.preferences);
  const [logs, skippedMeals] = await Promise.all([
    FoodLogs.listDay(userId, dayKey),
    NutritionDailyMealStates.listSkippedMealTypes(userId, dayKey),
  ]);
  const counts: Partial<Record<MealType, number>> = {};
  for (const log of logs) {
    counts[log.meal_type] = (counts[log.meal_type] ?? 0) + 1;
  }
  const slots = buildMealSlotProgress(planned, counts, skippedMeals);
  const [claim, goalClaim] = await Promise.all([getClaimRow(userId, dayKey), getGoalClaimRow(userId, dayKey)]);
  const complete = isDailyMealProgressComplete(slots);
  const reward = (goalClaim?.reward ?? claim?.reward_payload ?? null) as DailyGiftRewardPayload | null;

  return {
    day_key: dayKey,
    planned_slots: planned,
    slots,
    completed_count: countCompletedMealSlots(slots),
    skipped_count: countSkippedMealSlots(slots),
    total_slots: slots.length,
    complete,
    claimed: Boolean(claim || goalClaim),
    claimed_at: goalClaim?.claimed_at ?? claim?.claimed_at ?? null,
    leaves: reward?.leaves ?? claim?.leaves_awarded ?? 0,
    reward,
  };
}

export async function claimNutritionMealReward(userId: string): Promise<{
  already_claimed: boolean;
  leaves: number;
  reward: DailyGiftRewardPayload;
  status: NutritionMealRewardStatus;
  user: ReturnType<typeof sanitizeUser>;
  level_up: { level_anterior: number; level_novo: number } | null;
}> {
  const dayKey = getTodaySaoPaulo();
  const status = await getNutritionMealRewardStatus(userId, dayKey);

  if (!status.complete) {
    throw Object.assign(
      new Error('Complete todas as refeições planejadas do dia para resgatar.'),
      { status: 400 },
    );
  }

  // Um só presente por dia para a alimentação: o da meta do Início.
  const { claimDailyGoal } = await import('./rewards.js');
  const result = await claimDailyGoal(userId, 'alimentacao');
  const refreshed = await getNutritionMealRewardStatus(userId, dayKey);
  return {
    already_claimed: result.status === 'already_claimed',
    leaves: Math.max(0, Number(result.reward.leaves ?? 0)),
    reward: result.reward,
    status: refreshed,
    user: result.user,
    level_up: result.level_up,
  };}
