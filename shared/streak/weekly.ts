import { addDays, weekStartOf } from '../routine/schedule.js';

/** Sequência semanal: a semana (seg–dom) conta quando tem pelo menos N dias ativos. */
export const WEEKLY_GOAL_DEFAULT = 3;
export const WEEKLY_GOAL_MIN = 1;
export const WEEKLY_GOAL_MAX = 7;

export function normalizeWeeklyGoal(raw: unknown): number {
  const value = Math.round(Number(raw));
  return Number.isFinite(value) ? Math.min(WEEKLY_GOAL_MAX, Math.max(WEEKLY_GOAL_MIN, value)) : WEEKLY_GOAL_DEFAULT;
}

export interface WeeklyStreak {
  /** Semanas seguidas cumpridas (a semana atual entra só depois de garantida). */
  current: number;
  best: number;
  thisWeek: { start: string; activeDays: number; goal: number; secured: boolean };
  /** Semanas passadas sem a meta que uma Folga poderia cobrir para manter a sequência. */
  bridgeWeeks: string[];
}

/**
 * `activeDays`: chaves YYYY-MM-DD com Dia Ativo. `protectedWeeks`: segundas-feiras já
 * cobertas por Folga. `maxBridge`: Folgas disponíveis (ponte só vale se fechar inteira).
 */
export function computeWeeklyStreak(
  activeDays: readonly string[],
  today: string,
  goal: number,
  protectedWeeks: readonly string[] = [],
  maxBridge = 0,
): WeeklyStreak {
  const target = normalizeWeeklyGoal(goal);
  const perWeek = new Map<string, number>();
  for (const day of new Set(activeDays)) {
    const week = weekStartOf(day);
    perWeek.set(week, (perWeek.get(week) ?? 0) + 1);
  }
  const protectedSet = new Set(protectedWeeks);
  const met = (week: string) => (perWeek.get(week) ?? 0) >= target || protectedSet.has(week);
  const currentWeek = weekStartOf(today);
  const thisWeekDays = perWeek.get(currentWeek) ?? 0;
  const secured = thisWeekDays >= target;

  let current = 0;
  let cursor = addDays(currentWeek, -7);
  while (met(cursor)) {
    current += 1;
    cursor = addDays(cursor, -7);
  }
  if (secured) current += 1;

  // Ponte de Folgas: semanas sem meta logo antes da atual, até achar uma cumprida.
  const bridgeWeeks: string[] = [];
  if (maxBridge > 0) {
    let probe = addDays(currentWeek, -7);
    while (!met(probe) && bridgeWeeks.length <= maxBridge) {
      bridgeWeeks.push(probe);
      probe = addDays(probe, -7);
      if (bridgeWeeks.length > 52) break;
    }
    const closes = met(probe) && bridgeWeeks.length > 0 && bridgeWeeks.length <= maxBridge;
    if (!closes) bridgeWeeks.length = 0;
  }

  const weeks = [...new Set([...perWeek.keys(), ...protectedSet])].sort();
  let best = 0;
  let run = 0;
  let previous: string | null = null;
  for (const week of weeks) {
    if (!met(week) || week === currentWeek) continue;
    run = previous && addDays(previous, 7) === week ? run + 1 : 1;
    previous = week;
    best = Math.max(best, run);
  }

  return {
    current,
    best: Math.max(best, current),
    thisWeek: { start: currentWeek, activeDays: thisWeekDays, goal: target, secured },
    bridgeWeeks,
  };
}
