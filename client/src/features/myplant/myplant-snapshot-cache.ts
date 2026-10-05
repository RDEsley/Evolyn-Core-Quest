import type { PlantHomeSnapshot } from '@shared/myplant';

export const MYPLANT_SNAPSHOT_CACHE_VERSION = 4;

export function getMyPlantSnapshotCacheKey(userId: string | null | undefined): string {
  return `evolyn:myplant:snapshot:v${MYPLANT_SNAPSHOT_CACHE_VERSION}:${userId ?? 'anonymous'}`;
}

export function persistMyPlantSnapshot(cacheKey: string, snapshot: PlantHomeSnapshot): void {
  try {
    window.localStorage.setItem(cacheKey, JSON.stringify(snapshot));
  } catch {
    // Browser storage is a best-effort cache and cannot turn a confirmed save into an error.
  }
}
