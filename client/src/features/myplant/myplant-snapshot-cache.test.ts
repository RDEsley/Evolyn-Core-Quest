import { describe, expect, it, vi } from 'vitest';
import { getMyPlantSnapshotCacheKey, persistMyPlantSnapshot } from './myplant-snapshot-cache';

describe('persistMyPlantSnapshot', () => {
  it('versions the cache key so snapshots predating species selection revisions are ignored', () => {
    expect(getMyPlantSnapshotCacheKey('user-1')).toBe('evolyn:myplant:snapshot:v4:user-1');
  });

  it('does not let unavailable browser storage turn an in-memory server result into an error', () => {
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('storage is unavailable', 'QuotaExceededError');
    });

    expect(() => persistMyPlantSnapshot('plant-cache', { plant_id: 'p1' } as never)).not.toThrow();
    expect(setItem).toHaveBeenCalledTimes(1);
    setItem.mockRestore();
  });
});
