/** Compatibilidade de leitura para linhas antigas de atividade no histórico de treinos. */
export interface LegacyActivityHistorySnapshot {
  atividade_id?: string;
  nome?: string;
  metricas?: Record<string, number | string>;
  obs?: string;
}

export function isActivityHistoryRow(history: { atividade?: unknown }): boolean {
  return history.atividade != null;
}

export function isWorkoutHistoryRow(history: { atividade?: unknown }): boolean {
  return !isActivityHistoryRow(history);
}

export function splitHistorySessions<T extends { atividade?: unknown }>(histories: T[]): {
  workouts: T[];
  activities: T[];
} {
  const workouts: T[] = [];
  const activities: T[] = [];
  for (const history of histories) {
    if (isActivityHistoryRow(history)) activities.push(history);
    else workouts.push(history);
  }
  return { workouts, activities };
}
