import { startOfDayKeySaoPaulo } from '../utils/timezone.js';
import { timeToMinutes, type RoutineBlock, type RoutineBlockLog } from './types.js';

/** Dia da semana (0 = domingo) de uma chave YYYY-MM-DD, sem depender do fuso do aparelho. */
export function weekdayOfDayKey(dayKey: string): number {
  const [y, m, d] = dayKey.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d, 12)).getUTCDay();
}

export function addDays(dayKey: string, amount: number): string {
  const [y, m, d] = dayKey.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + amount, 12)).toISOString().slice(0, 10);
}

/** Segunda-feira da semana da data (semana seg–dom). */
export function weekStartOf(dayKey: string): string {
  const weekday = weekdayOfDayKey(dayKey);
  return addDays(dayKey, -((weekday + 6) % 7));
}

export function weekDays(dayKey: string): string[] {
  const start = weekStartOf(dayKey);
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * O horário do bloco nesse dia já tinha terminado quando o bloco foi criado.
 * Ex.: plano montado às 20h não cobra o café das 07h30 do mesmo dia nem conta contra dias anteriores.
 */
function endedBeforeCreation(
  block: Pick<RoutineBlock, 'start_time' | 'duration_min' | 'created_at'>,
  dayKey: string,
): boolean {
  if (!block.created_at) return false;
  const created = Date.parse(block.created_at);
  if (!Number.isFinite(created)) return false;
  const dayStart = startOfDayKeySaoPaulo(dayKey).getTime();
  const end = block.start_time
    ? dayStart + (timeToMinutes(block.start_time) + (block.duration_min ?? 0)) * 60_000
    : dayStart + DAY_MS;
  return end <= created;
}

export function blockOccursOn(
  block: Pick<RoutineBlock, 'weekdays' | 'once_date' | 'archived_at'> &
    Partial<Pick<RoutineBlock, 'start_time' | 'duration_min' | 'created_at'>>,
  dayKey: string,
): boolean {
  if (block.archived_at) return false;
  const scheduled = block.once_date ? block.once_date === dayKey : block.weekdays.includes(weekdayOfDayKey(dayKey));
  if (!scheduled) return false;
  return !endedBeforeCreation({ start_time: block.start_time ?? null, duration_min: block.duration_min ?? 0, created_at: block.created_at }, dayKey);
}

/** Blocos do dia em ordem: com horário primeiro (por horário), depois "qualquer hora". */
export function blocksForDay<T extends RoutineBlock>(blocks: readonly T[], dayKey: string): T[] {
  return blocks
    .filter((block) => blockOccursOn(block, dayKey))
    .sort((a, b) => {
      if (a.start_time && b.start_time) return timeToMinutes(a.start_time) - timeToMinutes(b.start_time) || a.sort_order - b.sort_order;
      if (a.start_time) return -1;
      if (b.start_time) return 1;
      return a.sort_order - b.sort_order || a.title.localeCompare(b.title, 'pt-BR');
    });
}

export type BlockState = 'done' | 'skipped' | 'now' | 'late' | 'next' | 'anytime' | 'notice-past';

/**
 * Estado de um bloco no dia. `nowMinutes` só importa para o dia de hoje
 * (dias passados sem registro contam como "atrasado"; futuros como "a seguir").
 */
export function blockState(
  block: Pick<RoutineBlock, 'kind' | 'start_time' | 'duration_min'>,
  log: Pick<RoutineBlockLog, 'status'> | undefined,
  relation: 'past' | 'today' | 'future',
  nowMinutes: number,
): BlockState {
  if (log?.status === 'done') return 'done';
  if (log?.status === 'skipped') return 'skipped';
  if (!block.start_time) return block.kind === 'notice' ? 'next' : 'anytime';
  if (relation === 'future') return 'next';
  const start = timeToMinutes(block.start_time);
  const end = start + block.duration_min;
  const current = relation === 'past' ? Number.POSITIVE_INFINITY : nowMinutes;
  if (current < start) return 'next';
  if (current < end) return 'now';
  return block.kind === 'notice' ? 'notice-past' : 'late';
}

/** Concluir entre 30 min antes do início e 60 min depois do fim conta como "no horário". */
export function isOnTime(block: Pick<RoutineBlock, 'start_time' | 'duration_min'>, minutesOfDay: number): boolean {
  if (!block.start_time) return false;
  const start = timeToMinutes(block.start_time);
  return minutesOfDay >= start - 30 && minutesOfDay <= start + block.duration_min + 60;
}

/** Último registro de cada bloco no dia (o mais recente vence). */
export function latestLogByBlock(logs: readonly RoutineBlockLog[], dayKey: string): Map<string, RoutineBlockLog> {
  const map = new Map<string, RoutineBlockLog>();
  for (const log of logs) {
    if (log.day_key !== dayKey) continue;
    const previous = map.get(log.block_id);
    if (!previous || previous.completed_at <= log.completed_at) map.set(log.block_id, log);
  }
  return map;
}

export interface DayProgress {
  tasks: number;
  done: number;
  /** Tarefas concluídas no horário (entram no XP do dia). */
  onTime: number;
}

/** Progresso do dia: só tarefas contam; avisos não. */
export function dayProgress(blocks: readonly RoutineBlock[], logs: readonly RoutineBlockLog[], dayKey: string): DayProgress {
  const tasks = blocksForDay(blocks, dayKey).filter((block) => block.kind === 'task');
  const byBlock = latestLogByBlock(logs, dayKey);
  const done = tasks.filter((block) => byBlock.get(block.id)?.status === 'done');
  return {
    tasks: tasks.length,
    done: done.length,
    onTime: done.filter((block) => byBlock.get(block.id)?.on_time === true).length,
  };
}
