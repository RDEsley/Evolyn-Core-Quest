/**
 * Economy 2.0 — XP do primeiro treino do dia (fora do pool de atividades).
 * Sorteio uniforme inteiro [MIN, MAX], server-authoritative + idempotente por dia SP.
 */

export const WORKOUT_DAILY_XP_MIN = 100;
export const WORKOUT_DAILY_XP_MAX = 150;

/** @deprecated Prefer WORKOUT_DAILY_XP_MIN — era o valor fixo pré-variável. */
export const WORKOUT_DAILY_XP = WORKOUT_DAILY_XP_MIN;

export type WorkoutXpRng = (minInclusive: number, maxExclusive: number) => number;

/**
 * Sorteia XP do treino diário (uniforme, inclusive 100 e 150).
 * Injete `rng` nos testes — produção usa crypto no servidor.
 */
export function rollDailyWorkoutXp(rng: WorkoutXpRng): number {
  const span = WORKOUT_DAILY_XP_MAX - WORKOUT_DAILY_XP_MIN + 1;
  const rolled = rng(WORKOUT_DAILY_XP_MIN, WORKOUT_DAILY_XP_MIN + span);
  const clamped = Math.min(
    WORKOUT_DAILY_XP_MAX,
    Math.max(WORKOUT_DAILY_XP_MIN, Math.floor(rolled)),
  );
  return clamped;
}

export function isValidDailyWorkoutXp(value: number): boolean {
  return (
    Number.isInteger(value) &&
    value >= WORKOUT_DAILY_XP_MIN &&
    value <= WORKOUT_DAILY_XP_MAX
  );
}
