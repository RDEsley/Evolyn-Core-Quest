import { beforeEach, describe, expect, it, vi } from 'vitest';

const rpc = vi.fn();
const from = vi.fn();
const findById = vi.fn();

vi.mock('../src/db.js', () => ({ getSupabase: () => ({ from, rpc }) }));
vi.mock('../src/domain/User.js', () => ({ User: { findById } }));

const { claimAllLevelRewards, claimLevelReward, getLevelRewardTrack } = await import(
  '../src/services/level-rewards.js'
);
const { xpFloorForLevel } = await import('../../shared/types/xp-level.js');

function claimsQuery(rows: unknown[] = []) {
  const terminal = Promise.resolve({ data: rows, error: null });
  const query: Record<string, unknown> = {};
  for (const method of ['select', 'eq', 'lte', 'order']) {
    query[method] = vi.fn(() => query);
  }
  (query as { then: typeof terminal.then }).then = terminal.then.bind(terminal);
  return query;
}

const awarded = {
  status: 'awarded',
  claimed_levels: [1],
  already_claimed_levels: [],
  rewards: [],
  summary: { leaves: 20, goldenLeaves: 0, frozenStreak: 0, fallbackLeaves: 0, cosmeticIds: [] },
};

describe('level reward claims', () => {
  beforeEach(() => {
    rpc.mockReset();
    from.mockReset();
    findById.mockReset();
    findById.mockResolvedValue({ gamificacao: { nivel_xp: 0 } });
    from.mockImplementation(() => claimsQuery());
  });

  it('resolves reward server-side and sends no client-controlled amount', async () => {
    rpc.mockResolvedValue({ data: awarded, error: null });
    const result = await claimLevelReward('user-1', 1);

    expect(result.summary.leaves).toBe(20);
    expect(rpc).toHaveBeenCalledWith(
      'claim_level_rewards',
      expect.objectContaining({
        p_user_id: 'user-1',
        p_track_version: 1,
        p_rewards: [expect.objectContaining({ level: 1, xpFloor: 0 })],
      }),
    );
  });

  it('rejects a future level before invoking the transaction', async () => {
    await expect(claimLevelReward('user-1', 2)).rejects.toThrow(/bloqueada/i);
    expect(rpc).not.toHaveBeenCalled();
  });

  it('normalizes an idempotent retry without granting twice', async () => {
    rpc.mockResolvedValue({
      data: { ...awarded, status: 'already_claimed', claimed_levels: [], already_claimed_levels: [1], summary: { leaves: 0, goldenLeaves: 0, frozenStreak: 0, fallbackLeaves: 0, cosmeticIds: [] } },
      error: null,
    });
    const result = await claimLevelReward('user-1', 1);
    expect(result.alreadyClaimed).toBe(true);
    expect(result.summary.leaves).toBe(0);
  });

  it('keeps concurrent requests exactly-once according to the locked RPC', async () => {
    rpc
      .mockResolvedValueOnce({ data: awarded, error: null })
      .mockResolvedValueOnce({ data: { ...awarded, status: 'already_claimed', claimed_levels: [], already_claimed_levels: [1], summary: { leaves: 0, goldenLeaves: 0, frozenStreak: 0, fallbackLeaves: 0, cosmeticIds: [] } }, error: null });
    const [first, retry] = await Promise.all([
      claimLevelReward('user-1', 1),
      claimLevelReward('user-1', 1),
    ]);
    expect([first, retry].filter((result) => !result.alreadyClaimed)).toHaveLength(1);
    expect(first.summary.leaves + retry.summary.leaves).toBe(20);
  });

  it('claims retroactive levels in one batch RPC', async () => {
    findById.mockResolvedValue({ gamificacao: { nivel_xp: 5_000 } });
    rpc.mockImplementation(async (_name: string, args: { p_rewards: Array<{ level: number }> }) => ({
      data: { ...awarded, claimed_levels: args.p_rewards.map((reward) => reward.level) },
      error: null,
    }));
    const result = await claimAllLevelRewards('user-1');
    const payload = rpc.mock.calls[0]?.[1] as { p_rewards: Array<{ level: number }> };
    expect(payload.p_rewards.length).toBeGreaterThan(1);
    expect(result.claimedLevels).toEqual(payload.p_rewards.map((reward) => reward.level));
    expect(rpc).toHaveBeenCalledTimes(1);
  });

  it('keeps rewards beyond the next ten levels out of the API payload', async () => {
    findById.mockResolvedValue({ gamificacao: { nivel_xp: xpFloorForLevel(24) } });

    const track = await getLevelRewardTrack('user-1');

    expect(track.currentLevel).toBe(24);
    expect(track.lastRevealedLevel).toBe(34);
    expect(track.hiddenFromLevel).toBe(35);
    expect(track.nodes.at(-1)?.level).toBe(34);
    expect(JSON.stringify(track)).not.toContain('"level":35');
  });
});
