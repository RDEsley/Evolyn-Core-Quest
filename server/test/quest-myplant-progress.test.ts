import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ from: vi.fn() }));

vi.mock('../src/db.js', () => ({
  getSupabase: () => ({ from: mocks.from }),
}));

const { readMyPlantQuestProgress } = await import('../src/services/quest-myplant-progress.js');

function makeQuery(result: { data: unknown; error: unknown }) {
  const query: Record<string, unknown> = {};
  query.select = vi.fn(() => query);
  query.eq = vi.fn(() => query);
  query.maybeSingle = vi.fn(async () => result);
  return query;
}

describe('MyPlant mission evidence', () => {
  beforeEach(() => mocks.from.mockReset());

  it('uses the equipped plant and server-persisted daily watering aggregate', async () => {
    const plantQuery = makeQuery({ data: { id: 'plant-1' }, error: null });
    const progressQuery = makeQuery({ data: { water_ml: 250 }, error: null });
    mocks.from.mockReturnValueOnce(plantQuery).mockReturnValueOnce(progressQuery);

    await expect(readMyPlantQuestProgress('user-1', '2026-09-29')).resolves.toEqual({
      hasMyPlant: true,
      wateredToday: true,
    });
    expect(mocks.from.mock.calls.map(([table]) => table)).toEqual([
      'user_plants',
      'plant_daily_progress',
    ]);
    expect(plantQuery.eq).toHaveBeenNthCalledWith(1, 'user_id', 'user-1');
    expect(plantQuery.eq).toHaveBeenNthCalledWith(2, 'equipped', true);
    expect(progressQuery.eq).toHaveBeenNthCalledWith(1, 'user_plant_id', 'plant-1');
    expect(progressQuery.eq).toHaveBeenNthCalledWith(2, 'day_key', '2026-09-29');
  });

  it('does not fabricate eligibility or query progress before a plant exists', async () => {
    mocks.from.mockReturnValueOnce(makeQuery({ data: null, error: null }));

    await expect(readMyPlantQuestProgress('user-1', '2026-09-29')).resolves.toEqual({
      hasMyPlant: false,
      wateredToday: false,
    });
    expect(mocks.from).toHaveBeenCalledTimes(1);
  });
});
