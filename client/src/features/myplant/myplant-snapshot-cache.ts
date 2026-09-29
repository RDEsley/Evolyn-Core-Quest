import type { PlantHomeSnapshot } from '@shared/myplant';

export function persistMyPlantSnapshot(cacheKey: string, snapshot: PlantHomeSnapshot): void {
  try {
    window.localStorage.setItem(cacheKey, JSON.stringify(snapshot));
  } catch {
    // Browser storage is a best-effort cache and cannot turn a confirmed save into an error.
  }
}
