/**
 * Regras de XP da Rotina. O XP da rotina é pago uma vez por dia, quando todas as tarefas
 * daquele dia estão concluídas. Marcar e desmarcar depois disso não muda nada.
 * A RPC `complete_routine_block_atomic` usa os mesmos números (teste de paridade em
 * server/test/routine-blocks-sql.test.ts). Limites não aparecem na tela.
 */
export const ROUTINE_BLOCK_XP = 15;
export const ROUTINE_ON_TIME_BONUS_XP = 5;
/** Depois dos primeiros blocos do dia, cada bloco vale pouco: evita rotina inflada só por XP. */
export const ROUTINE_FULL_XP_BLOCKS_PER_DAY = 10;
export const ROUTINE_EXTRA_BLOCK_XP = 3;
export const ROUTINE_DAILY_XP_CAP = 280;
/** Bônus de dia perfeito, quando o dia tem pelo menos este número de tarefas. */
export const ROUTINE_PERFECT_DAY_XP = 30;
export const ROUTINE_PERFECT_DAY_MIN_TASKS = 3;

/** Dia perfeito (missões): todas as tarefas feitas, com o mínimo de tarefas no dia. */
export function isPerfectDay(tasks: number, done: number): boolean {
  return tasks >= ROUTINE_PERFECT_DAY_MIN_TASKS && done >= tasks;
}

/**
 * XP de um dia de rotina completo. `tasks` = tarefas do dia (todas concluídas);
 * `onTime` = quantas foram feitas no horário.
 */
export function routineDayXp(input: { tasks: number; onTime: number }): number {
  const tasks = Math.max(0, Math.floor(input.tasks));
  if (tasks === 0) return 0;
  const full = Math.min(tasks, ROUTINE_FULL_XP_BLOCKS_PER_DAY);
  const extra = tasks - full;
  const onTime = Math.min(Math.max(0, Math.floor(input.onTime)), ROUTINE_FULL_XP_BLOCKS_PER_DAY);
  const perfect = tasks >= ROUTINE_PERFECT_DAY_MIN_TASKS ? ROUTINE_PERFECT_DAY_XP : 0;
  return Math.min(
    ROUTINE_DAILY_XP_CAP,
    full * ROUTINE_BLOCK_XP + extra * ROUTINE_EXTRA_BLOCK_XP + onTime * ROUTINE_ON_TIME_BONUS_XP + perfect,
  );
}
