import { getSupabase } from '../db.js';
import { User, sanitizeUser } from '../domain/User.js';
import {
  FoodLogs,
  NutritionDailyMealStates,
  NutritionProfiles,
} from '../repositories/nutrition-repository.js';
import {
  NUTRITION_MEAL_REWARD_LEAVES,
  buildMealSlotProgress,
  countCompletedMealSlots,
  countSkippedMealSlots,
  isDailyMealProgressComplete,
  resolvePlannedMealSlots,
  type MealSlotProgress,
  type MealType,
} from '../../../shared/nutrition/index.js';
import { getTodaySaoPaulo } from '../../../shared/utils/timezone.js';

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
  leaves: number;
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
    leaves: NUTRITION_MEAL_REWARD_LEAVES,
  };
}

export async function claimNutritionMealReward(userId: string): Promise<{
  already_claimed: boolean;
  leaves: number;
  status: NutritionMealRewardStatus;
  user: ReturnType<typeof sanitizeUser>;
}> {
  const dayKey = getTodaySaoPaulo();
  const status = await getNutritionMealRewardStatus(userId, dayKey);

  if (!status.complete) {
    throw Object.assign(
      new Error('Complete todas as refeições planejadas do dia para resgatar.'),
      { status: 400 },
    );
  }

  const { data, error } = await getSupabase().rpc('claim_nutrition_meal_reward_atomic', {
    p_user_id: userId,
    p_day_key: dayKey,
    p_slots_snapshot: status.slots,
  });
  if (error) throw error;

  const result = data as {
    status: 'awarded' | 'already_claimed';
    leaves: number;
    claimed_at: string;
  };

  const user = await User.findById(userId);
  if (!user) throw Object.assign(new Error('Usuário não encontrado.'), { status: 404 });

  const refreshed = await getNutritionMealRewardStatus(userId, dayKey);
  return {
    already_claimed: result.status === 'already_claimed',
    leaves: result.leaves ?? NUTRITION_MEAL_REWARD_LEAVES,
    status: refreshed,
    user: sanitizeUser(user),
  };
}
