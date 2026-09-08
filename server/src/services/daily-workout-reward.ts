import crypto from 'crypto';
import { getSupabase } from '../db.js';
import type { UserRecord } from '../domain/User.js';
import {
  isValidDailyWorkoutXp,
  rollDailyWorkoutXp,
  WORKOUT_DAILY_XP_MAX,
  WORKOUT_DAILY_XP_MIN,
  type WorkoutXpRng,
} from '../../../shared/economy/workout-xp.js';
import { getTodaySaoPaulo } from '../utils/timezone.js';

export interface DailyWorkoutRewardRow {
  user_id: string;
  day_key: string;
  xp_awarded: number;
  workout_history_id: string | null;
  created_at: string;
}

const cryptoWorkoutRng: WorkoutXpRng = (minInclusive, maxExclusive) =>
  crypto.randomInt(minInclusive, maxExclusive);

function isUniqueViolation(error: { code?: string } | null): boolean {
  return error?.code === '23505';
}

export async function getDailyWorkoutReward(
  userId: string,
  dayKey: string = getTodaySaoPaulo(),
): Promise<DailyWorkoutRewardRow | null> {
  const { data, error } = await getSupabase()
    .from('daily_workout_rewards')
    .select('*')
    .eq('user_id', userId)
    .eq('day_key', dayKey)
    .maybeSingle();
  if (error) throw error;
  return (data as DailyWorkoutRewardRow | null) ?? null;
}

/**
 * Tenta gravar a recompensa diária do treino (unique user+day).
 * Vencedor: inserted=true com xp sorteado.
 * Perdedor / retry: inserted=false com xp já persistido (não creditar de novo).
 */
export async function tryInsertDailyWorkoutReward(
  userId: string,
  dayKey: string,
  xpAwarded: number,
  workoutHistoryId?: string | null,
): Promise<{ inserted: boolean; xp: number }> {
  if (!isValidDailyWorkoutXp(xpAwarded)) {
    throw new Error(`XP de treino inválido: ${xpAwarded}`);
  }

  const db = getSupabase();
  const { data, error } = await db
    .from('daily_workout_rewards')
    .insert({
      user_id: userId,
      day_key: dayKey,
      xp_awarded: xpAwarded,
      workout_history_id: workoutHistoryId ?? null,
    })
    .select('*')
    .maybeSingle();

  if (!error && data) {
    return { inserted: true, xp: Number((data as DailyWorkoutRewardRow).xp_awarded) };
  }

  if (error && !isUniqueViolation(error)) throw error;

  const existing = await getDailyWorkoutReward(userId, dayKey);
  if (!existing) {
    throw error ?? new Error('Falha ao reclamar recompensa diária de treino.');
  }
  return { inserted: false, xp: Number(existing.xp_awarded) };
}

/**
 * Recompensa do primeiro treino válido do dia.
 * Server-authoritative: insert único por (user, day_key) + crédito no user.
 * Segundo treino / concorrente perdedor → 0 XP (flags sincronizadas).
 */
export async function awardFirstWorkoutXpOfDay(
  user: UserRecord,
  options?: {
    dayKey?: string;
    historyId?: string | null;
    rng?: WorkoutXpRng;
  },
): Promise<{ xp: number; first_workout_today: boolean; leaves: number }> {
  const dayKey = options?.dayKey ?? getTodaySaoPaulo();
  if (!options?.historyId) throw new Error('Histórico obrigatório para finalizar XP do treino.');
  const candidate = rollDailyWorkoutXp(options?.rng ?? cryptoWorkoutRng);
  const { data, error } = await getSupabase().rpc('finalize_daily_workout_reward', {
    p_user_id: String(user.id),
    p_history_id: options.historyId,
    p_day_key: dayKey,
    p_candidate_xp: candidate,
  });
  if (error) throw error;
  const result = data as {
    xp?: number;
    first_workout_today?: boolean;
    grant?: { leaves?: number } | null;
  } | null;
  return {
    xp: Math.max(0, Number(result?.xp ?? 0)),
    first_workout_today: result?.first_workout_today === true,
    leaves: Math.max(0, Number(result?.grant?.leaves ?? 0)),
  };
}

export { WORKOUT_DAILY_XP_MIN, WORKOUT_DAILY_XP_MAX, rollDailyWorkoutXp };
