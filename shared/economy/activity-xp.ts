/**
 * Economy 2.0 — pool diário de XP de Atividades / Checks (Lembretes).
 * Treino, Missões e Presente Diário ficam fora deste teto.
 */
export const ACTIVITY_DAILY_XP_CAP = 250;

/** XP por conclusão completa (primeira do dia por atividade). */
export const ACTIVITY_XP_FULL = 30;

/**
 * XP por conclusão mínima.
 * Escolhido 10 (número redondo): 30 full / 10 min = 3×; teto 250 ≈ 8 full + residual.
 */
export const ACTIVITY_XP_MINIMUM = 10;

export {
  WORKOUT_DAILY_XP,
  WORKOUT_DAILY_XP_MIN,
  WORKOUT_DAILY_XP_MAX,
  rollDailyWorkoutXp,
  isValidDailyWorkoutXp,
} from './workout-xp.js';
