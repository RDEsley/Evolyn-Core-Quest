/**
 * Economy 2.0 — pool diário de XP de Atividades / Checks (Lembretes).
 * Treino, Missões e Presente Diário ficam fora deste teto.
 */
export const ACTIVITY_DAILY_XP_CAP = 100;

/** XP por conclusão completa (primeira do dia por atividade). */
export const ACTIVITY_XP_FULL = 20;

/**
 * XP por conclusão mínima.
 * 20 full / 10 min = 2×; teto 100 = 5 full exatas.
 */
export const ACTIVITY_XP_MINIMUM = 10;

export {
  WORKOUT_DAILY_XP,
  WORKOUT_DAILY_XP_MIN,
  WORKOUT_DAILY_XP_MAX,
  rollDailyWorkoutXp,
  isValidDailyWorkoutXp,
} from './workout-xp.js';
