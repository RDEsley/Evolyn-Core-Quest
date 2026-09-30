import type { PlantHomeSnapshot } from '@shared/myplant';

export function normalizePlantHomeSnapshot(value: unknown): PlantHomeSnapshot {
  if (!value || typeof value !== 'object') {
    throw new Error('Resposta inválida ao carregar a planta.');
  }

  const snapshot = value as Partial<PlantHomeSnapshot>;
  if (!snapshot.passive || typeof snapshot.passive !== 'object') {
    throw new Error('Resposta inválida ao carregar a planta.');
  }

  return {
    ...snapshot,
    rewards: Array.isArray(snapshot.rewards) ? snapshot.rewards : [],
    pending_gifts: Array.isArray(snapshot.pending_gifts) ? snapshot.pending_gifts : [],
    passive: {
      ...snapshot.passive,
      pending_leaves: Array.isArray(snapshot.passive.pending_leaves)
        ? snapshot.passive.pending_leaves
        : [],
    },
  } as PlantHomeSnapshot;
}

export function normalizePlantSnapshotResult<T extends { snapshot: unknown }>(
  value: T,
): Omit<T, 'snapshot'> & { snapshot: PlantHomeSnapshot } {
  return {
    ...value,
    snapshot: normalizePlantHomeSnapshot(value.snapshot),
  } as Omit<T, 'snapshot'> & { snapshot: PlantHomeSnapshot };
}

export function normalizeOptionalPlantSnapshotResult<T extends { snapshot?: unknown }>(
  value: T,
): Omit<T, 'snapshot'> & { snapshot?: PlantHomeSnapshot } {
  return value.snapshot == null
    ? value as Omit<T, 'snapshot'> & { snapshot?: PlantHomeSnapshot }
    : normalizePlantSnapshotResult(value as T & { snapshot: unknown });
}
