import { getSupabase } from '../db.js';
import { User, sanitizeUser } from '../domain/User.js';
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
import { xpLevelFromTotal } from '../types/index.js';
import {
  rollDailyGiftRewardPair,
  type DailyGiftRewardPayload,
} from './daily-gift.js';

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
  const claim = await getClaimRow(userId, dayKey);
  const complete = isDailyMealProgressComplete(slots);
  const reward = (claim?.reward_payload as DailyGiftRewardPayload | null) ?? null;

  return {
    day_key: dayKey,
    planned_slots: planned,
    slots,
    completed_count: countCompletedMealSlots(slots),
    skipped_count: countSkippedMealSlots(slots),
    total_slots: slots.length,
    complete,
    claimed: Boolean(claim),
    claimed_at: claim?.claimed_at ?? null,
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

  const user = await User.findById(userId);
  if (!user) throw Object.assign(new Error('Usuário não encontrado.'), { status: 404 });
  const levelBefore = xpLevelFromTotal(user.gamificacao.nivel_xp);

  // Candidates only used when the atomic RPC awards; retries return the
  // persisted reward_payload from the claim row (idempotent). Pity is resolved
  // inside the RPC under the profile row lock.
  const rewardPair = rollDailyGiftRewardPair(user);
  const { data, error } = await getSupabase().rpc('claim_nutrition_meal_reward_atomic', {
    p_user_id: userId,
    p_day_key: dayKey,
    p_reward: rewardPair.candidate,
    p_slots_snapshot: status.slots,
    p_reward_non_xp: rewardPair.nonXp,
  });
  if (error) throw error;

  const result = data as {
    status: 'awarded' | 'already_claimed';
    reward: DailyGiftRewardPayload;
    leaves?: number;
    claimed_at: string;
  } | null;
  if (!result?.reward) throw new Error('Falha ao resgatar o presente das refeições.');

  const refreshedUser = await User.findById(userId);
  if (!refreshedUser) throw Object.assign(new Error('Usuário não encontrado.'), { status: 404 });
  const levelAfter = xpLevelFromTotal(refreshedUser.gamificacao.nivel_xp);
  const refreshed = await getNutritionMealRewardStatus(userId, dayKey);
  const leaves = Math.max(0, Number(result.reward.leaves ?? result.leaves ?? 0));

  return {
    already_claimed: result.status === 'already_claimed',
    leaves,
    reward: result.reward,
    status: refreshed,
    user: sanitizeUser(refreshedUser),
    level_up:
      result.status === 'awarded' && levelAfter > levelBefore
        ? { level_anterior: levelBefore, level_novo: levelAfter }
        : null,
  };
}
