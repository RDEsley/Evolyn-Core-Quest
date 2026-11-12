import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchJson } from './client';
import { waterMyPlant } from './plant';

vi.mock('./client', () => ({ fetchJson: vi.fn() }));

describe('waterMyPlant', () => {
  beforeEach(() => vi.clearAllMocks());

  it('normalizes an older embedded snapshot after a successful water action', async () => {
    vi.mocked(fetchJson).mockResolvedValueOnce({
      status: 'watered',
      amount_ml: 500,
      growth_advanced: false,
      snapshot: { passive: { accrued_leaves: 0 } },
    });

    const result = await waterMyPlant('qa-water-key', 500);

    expect(result.amount_ml).toBe(500);
    expect(result.snapshot?.pending_gifts).toEqual([]);
    expect(result.snapshot?.passive.pending_leaves).toEqual([]);
    expect(fetchJson).toHaveBeenCalledWith('/plant/water', {
      method: 'POST',
      body: JSON.stringify({ amount_ml: 500, idempotency_key: 'qa-water-key' }),
    });
  });
});
