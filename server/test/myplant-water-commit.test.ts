import { beforeEach, describe, expect, it, vi } from 'vitest';

const rpc = vi.fn();
vi.mock('../src/db.js', () => ({ getSupabase: () => ({ rpc }) }));

const { waterMyPlant } = await import('../src/services/myplant.js');

describe('waterMyPlant committed response', () => {
  beforeEach(() => rpc.mockReset());

  it('keeps a primary water RPC failure as a real failure', async () => {
    const databaseError = new Error('water RPC unavailable');
    rpc.mockResolvedValueOnce({ data: null, error: databaseError });

    await expect(waterMyPlant('user-1', 250, 'request-1')).rejects.toBe(databaseError);
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(rpc).toHaveBeenCalledWith('water_myplant_atomic', expect.objectContaining({ p_amount_ml: 250 }));
  });

  it('returns committed watering when only the follow-up snapshot read fails', async () => {
    const snapshotError = new Error('home snapshot temporarily unavailable');
    rpc
      .mockResolvedValueOnce({
        data: { status: 'watered', amount_ml: 250, growth_advanced: false },
        error: null,
      })
      .mockResolvedValueOnce({ data: null, error: snapshotError });
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    try {
      await expect(waterMyPlant('user-1', 250, 'request-1')).resolves.toEqual({
        status: 'watered',
        amount_ml: 250,
        growth_advanced: false,
        sync_pending: true,
      });
      expect(rpc).toHaveBeenNthCalledWith(1, 'water_myplant_atomic', expect.any(Object));
      expect(rpc).toHaveBeenNthCalledWith(2, 'myplant_home_atomic', expect.any(Object));
      expect(log).toHaveBeenCalledWith('[MyPlant] watering committed; snapshot refresh failed', snapshotError);
    } finally {
      log.mockRestore();
    }
  });
});
