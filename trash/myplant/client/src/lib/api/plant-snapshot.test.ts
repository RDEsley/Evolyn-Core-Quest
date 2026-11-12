import { describe, expect, it } from 'vitest';
import type { PlantHomeSnapshot } from '@shared/myplant';
import {
  normalizeOptionalPlantSnapshotResult,
  normalizePlantHomeSnapshot,
  normalizePlantSnapshotResult,
} from './plant-snapshot';

describe('normalizePlantHomeSnapshot', () => {
  it('fills collection fields omitted by an older API response', () => {
    const snapshot = normalizePlantHomeSnapshot({
      passive: { accrued_leaves: 0 },
    });

    expect(snapshot.pending_gifts).toEqual([]);
    expect(snapshot.passive.pending_leaves).toEqual([]);
    expect(snapshot.rewards).toEqual([]);
  });

  it('preserves arrays from the current response and rejects a missing core object', () => {
    const gift = { id: 'gift', kind: 'watering', source: 'watering', reward_day: null, created_at: 'now' };
    const leaf = { id: 'leaf', tone: 'common', created_at: 'now' };
    const snapshot = normalizePlantHomeSnapshot({
      passive: { pending_leaves: [leaf] },
      pending_gifts: [gift],
    } as unknown as PlantHomeSnapshot);

    expect(snapshot.pending_gifts).toEqual([gift]);
    expect(snapshot.passive.pending_leaves).toEqual([leaf]);
    expect(() => normalizePlantHomeSnapshot({})).toThrow('Resposta inválida ao carregar a planta.');
  });

  it('normalizes the embedded snapshot returned by actions', () => {
    const result = normalizePlantSnapshotResult<{ status: string; snapshot: unknown }>({
      status: 'claimed',
      snapshot: { passive: { accrued_leaves: 0 } },
    });

    expect(result.status).toBe('claimed');
    expect(result.snapshot.pending_gifts).toEqual([]);
    expect(result.snapshot.passive.pending_leaves).toEqual([]);
  });

  it('keeps a water receipt that has no follow-up snapshot', () => {
    const result = normalizeOptionalPlantSnapshotResult<{
      status: string;
      amount_ml: number;
      growth_advanced: boolean;
      snapshot?: unknown;
    }>({
      status: 'watered',
      amount_ml: 500,
      growth_advanced: false,
    });

    expect(result.snapshot).toBeUndefined();
    expect(result.amount_ml).toBe(500);
  });
});
