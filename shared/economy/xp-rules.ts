/**
 * Regras de XP da Rotina 1.0. A RPC `complete_routine_block_atomic` usa os mesmos números
 * (teste de paridade em server/test/routine-xp-parity.test.ts). Limites não aparecem na tela.
 */
export const ROUTINE_BLOCK_XP = 15;
export const ROUTINE_ON_TIME_BONUS_XP = 5;
/** Depois dos primeiros blocos do dia, cada bloco vale pouco: evita rotina inflada só por XP. */
export const ROUTINE_FULL_XP_BLOCKS_PER_DAY = 10;
export const ROUTINE_EXTRA_BLOCK_XP = 3;
export const ROUTINE_DAILY_XP_CAP = 280;
/** Todas as tarefas do dia feitas (mínimo de tarefas no dia). */
export const ROUTINE_PERFECT_DAY_XP = 30;
export const ROUTINE_PERFECT_DAY_MIN_TASKS = 3;

/** XP previsto de um bloco (o servidor confirma). `doneBefore` = blocos já concluídos naquele dia. */
export function routineBlockXp(input: { doneBefore: number; onTime: boolean; xpToday: number }): number {
  const base =
    input.doneBefore < ROUTINE_FULL_XP_BLOCKS_PER_DAY
      ? ROUTINE_BLOCK_XP + (input.onTime ? ROUTINE_ON_TIME_BONUS_XP : 0)
      : ROUTINE_EXTRA_BLOCK_XP;
  return Math.max(0, Math.min(base, ROUTINE_DAILY_XP_CAP - Math.max(0, input.xpToday)));
}

export function isPerfectDay(tasks: number, done: number): boolean {
  return tasks >= ROUTINE_PERFECT_DAY_MIN_TASKS && done >= tasks;
}
