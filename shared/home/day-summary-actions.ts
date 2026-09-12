/**
 * Contagem humana do Status do Dia (Home).
 * Uma Activity concluída conta 1x, mesmo que alimente 1+ rotinas.
 * Treino conta à parte. Não inventa “rotina concluída” como ação extra.
 */

export interface DaySummaryActionInput {
  treino_hoje?: boolean | null;
  occurrences?: Array<{ activity_id: string; status: string }> | null;
}

export function countUniqueCompletedActivities(day: DaySummaryActionInput | null | undefined): number {
  if (!day?.occurrences?.length) return 0;
  const ids = new Set<string>();
  for (const occ of day.occurrences) {
    if (occ.status !== 'done' || !occ.activity_id) continue;
    ids.add(occ.activity_id);
  }
  return ids.size;
}

/** Ações que uma pessoa razoavelmente entende como “o que eu fiz hoje”. */
export function countDaySummaryActions(day: DaySummaryActionInput | null | undefined): number {
  const activities = countUniqueCompletedActivities(day);
  const workout = day?.treino_hoje ? 1 : 0;
  return activities + workout;
}
