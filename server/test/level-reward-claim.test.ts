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
const { canClaimLevelReward, laneForLevel } = await import('../src/data/level-reward-track.js');

function claimsQuery(rows: unknown[] = []) {
  const terminal = Promise.resolve({ data: rows, error: null });
  const query: Record<string, unknown> = {};
  for (const method of ['select', 'eq', 'lte', 'order', 'is', 'update']) {
    query[method] = vi.fn(() => query);
  }
  (query as { then: typeof terminal.then }).then = terminal.then.bind(terminal);
  return query;
}

function profileQuery(profile: { has_level_pass?: boolean; level_pass_legacy_through?: number | null }) {
  const terminal = Promise.resolve({ data: profile, error: null });
  const query: Record<string, unknown> = {};
  for (const method of ['select', 'eq', 'maybeSingle', 'update', 'is']) {
    query[method] = vi.fn(() => query);
  }
  query.maybeSingle = vi.fn(() => terminal);
  (query as { then: typeof terminal.then }).then = terminal.then.bind(terminal);
  return query;
}

const awarded = {
  status: 'awarded',
  claimed_levels: [1],
  already_claimed_levels: [],
  rewards: [],
  summary: { leaves: 32, goldenLeaves: 0, frozenStreak: 0, fallbackLeaves: 0, cosmeticIds: [] },
};

describe('level reward claims', () => {
  beforeEach(() => {
    rpc.mockReset();
    from.mockReset();
    findById.mockReset();
    findById.mockResolvedValue({ gamificacao: { nivel_xp: 0 } });
    from.mockImplementation((table: string) => {
      if (table === 'profiles') {
        return profileQuery({ has_level_pass: false, level_pass_legacy_through: 0 });
      }
      return claimsQuery();
    });
  });

  it('resolves reward server-side and sends no client-controlled amount', async () => {
    rpc.mockResolvedValue({ data: awarded, error: null });
    const result = await claimLevelReward('user-1', 1);

    expect(result.summary.leaves).toBe(32);
    expect(rpc).toHaveBeenCalledWith(
      'claim_level_rewards',
      expect.objectContaining({
        p_user_id: 'user-1',
        p_track_version: 1,
        p_rewards: [expect.objectContaining({
          level: 1, xpFloor: 0, lane: 'free', items: [{ type: 'leaves', amount: 32 }],
        })],
      }),
    );
  });

  it('rejects a future level before invoking the transaction', async () => {
    await expect(claimLevelReward('user-1', 2)).rejects.toThrow(/bloqueada/i);
    expect(rpc).not.toHaveBeenCalled();
  });

  it('blocks a new ad reward when no verified video is available', async () => {
    findById.mockResolvedValue({ gamificacao: { nivel_xp: xpFloorForLevel(4) } });
    from.mockImplementation((table: string) => {
      if (table === 'profiles') {
        return profileQuery({ has_level_pass: false, level_pass_legacy_through: 0 });
      }
      return claimsQuery();
    });
    await expect(claimLevelReward('user-1', 2)).rejects.toThrow(/an\u00fancio/i);
    expect(rpc).not.toHaveBeenCalled();
  });

  it('does not let an obsolete pass grant a new reward without an ad', async () => {
    findById.mockResolvedValue({ gamificacao: { nivel_xp: xpFloorForLevel(4) } });
    from.mockImplementation((table: string) => table === 'profiles'
      ? profileQuery({ has_level_pass: true, level_pass_legacy_through: 0 })
      : claimsQuery());

    await expect(claimLevelReward('user-1', 2)).rejects.toThrow(/an\u00fancio/i);
    expect(rpc).not.toHaveBeenCalled();
  });

  it('claim-all skips ad rewards without a verified video', async () => {
    findById.mockResolvedValue({ gamificacao: { nivel_xp: xpFloorForLevel(4) } });
    from.mockImplementation((table: string) => {
      if (table === 'profiles') {
        return profileQuery({ has_level_pass: false, level_pass_legacy_through: 0 });
      }
      return claimsQuery();
    });
    rpc.mockImplementation(async (_name: string, args: { p_rewards: Array<{ level: number }> }) => ({
      data: { ...awarded, claimed_levels: args.p_rewards.map((reward) => reward.level) },
      error: null,
    }));
    const result = await claimAllLevelRewards('user-1');
    const payload = rpc.mock.calls[0]?.[1] as { p_rewards: Array<{ level: number; lane: string }> };
    expect(payload.p_rewards.every((reward) => reward.lane === 'free')).toBe(true);
    expect(payload.p_rewards.map((reward) => reward.level)).toEqual([1, 3]);
    expect(result.claimedLevels).toEqual([1, 3]);
  });

  it('claim-all cannot use an obsolete pass to bypass video verification', async () => {
    findById.mockResolvedValue({ gamificacao: { nivel_xp: xpFloorForLevel(4) } });
    from.mockImplementation((table: string) => {
      if (table === 'profiles') {
        return profileQuery({ has_level_pass: true, level_pass_legacy_through: 0 });
      }
      return claimsQuery();
    });
    rpc.mockImplementation(async (_name: string, args: { p_rewards: Array<{ level: number }> }) => ({
      data: { ...awarded, claimed_levels: args.p_rewards.map((reward) => reward.level) },
      error: null,
    }));
    await claimAllLevelRewards('user-1');
    const payload = rpc.mock.calls[0]?.[1] as { p_rewards: Array<{ level: number }> };
    expect(payload.p_rewards.map((r) => r.level)).toEqual([1, 3]);
  });

  it('preserves V1 claims: already claimed premium is not re-granted', async () => {
    findById.mockResolvedValue({ gamificacao: { nivel_xp: xpFloorForLevel(4) } });
    from.mockImplementation((table: string) => {
      if (table === 'profiles') {
        return profileQuery({ has_level_pass: true, level_pass_legacy_through: 0 });
      }
      return claimsQuery([
        {
          level: 2,
          claimed_at: '2026-01-01T00:00:00Z',
          reward_snapshot: { level: 2 },
        },
      ]);
    });
    rpc.mockImplementation(async (_name: string, args: { p_rewards: Array<{ level: number }> }) => ({
      data: { ...awarded, claimed_levels: args.p_rewards.map((reward) => reward.level) },
      error: null,
    }));
    await claimAllLevelRewards('user-1');
    const payload = rpc.mock.calls[0]?.[1] as { p_rewards: Array<{ level: number }> };
    expect(payload.p_rewards.map((r) => r.level)).toEqual([1, 3]);
  });

  it('normalizes an idempotent retry without granting twice', async () => {
    rpc.mockResolvedValue({
      data: {
        ...awarded,
        status: 'already_claimed',
        claimed_levels: [],
        already_claimed_levels: [1],
        summary: { leaves: 0, goldenLeaves: 0, frozenStreak: 0, fallbackLeaves: 0, cosmeticIds: [] },
      },
      error: null,
    });
    const result = await claimLevelReward('user-1', 1);
    expect(result.alreadyClaimed).toBe(true);
    expect(result.summary.leaves).toBe(0);
  });

  it('returns a collected legacy ad-lane receipt without requiring another unlock', async () => {
    findById.mockResolvedValue({ gamificacao: { nivel_xp: xpFloorForLevel(4) } });
    const receipt = { level: 2, lane: 'premium', items: [{ type: 'leaves', amount: 13 }] };
    from.mockImplementation((table: string) => table === 'profiles'
      ? profileQuery({ has_level_pass: false, level_pass_legacy_through: 0 })
      : claimsQuery([{ level: 2, claimed_at: '2026-09-01T00:00:00Z', reward_snapshot: receipt }]));
    const track = await getLevelRewardTrack('user-1');
    const result = await claimLevelReward('user-1', 2);

    expect(track.nodes.find((node) => node.level === 2)).toMatchObject({
      status: 'claimed', claimed: true, canClaim: false, lockedByAd: false,
    });
    expect(result.alreadyClaimed).toBe(true);
    expect(result.rewards).toEqual([receipt]);
    expect(result.summary.leaves).toBe(0);
    expect(rpc).not.toHaveBeenCalled();
  });

  it('returns the original free-level snapshot after the fixed currency catalog improves', async () => {
    const receipt = {
      level: 1, trackVersion: 1, lane: 'free',
      items: [{ type: 'leaves', amount: 24 }],
      giftRolls: [{ type: 'leaves', leaves: 12 }],
      grant: { leaves: 36, goldenLeaves: 0, frozenStreak: 0, fallbackLeaves: 0, cosmeticIds: [] },
    };
    from.mockImplementation((table: string) => table === 'profiles'
      ? profileQuery({ level_pass_legacy_through: 0 })
      : claimsQuery([{ level: 1, claimed_at: '2026-09-01T00:00:00Z', reward_snapshot: receipt }]));

    const result = await claimLevelReward('user-1', 1);

    expect(result.alreadyClaimed).toBe(true);
    expect(result.rewards).toEqual([receipt]);
    expect(result.summary.leaves).toBe(0);
    expect(rpc).not.toHaveBeenCalled();
  });

  it('resolves Mega Plant drops on the server before the atomic claim', async () => {
    findById.mockResolvedValue({ gamificacao: { nivel_xp: xpFloorForLevel(5) } });
    rpc.mockImplementation(async (_name: string, args: { p_rewards: Array<Record<string, unknown>> }) => ({
      data: {
        ...awarded,
        claimed_levels: [5],
        rewards: args.p_rewards,
      },
      error: null,
    }));

    const result = await claimLevelReward('user-1', 5);
    const persistedCandidate = (rpc.mock.calls[0]?.[1] as { p_rewards: Array<{ megaPlant?: { resolved: boolean; drops: unknown[] } }> }).p_rewards[0];
    expect(persistedCandidate.megaPlant?.resolved).toBe(true);
    expect(persistedCandidate.megaPlant?.drops.length).toBeGreaterThanOrEqual(3);
    expect(persistedCandidate.megaPlant?.drops.length).toBeLessThanOrEqual(5);
    expect(result.rewards[0]?.megaPlant?.drops).toEqual(persistedCandidate.megaPlant?.drops);
  });

  it('returns the persisted Mega Plant pack on retry instead of the new candidate', async () => {
    findById.mockResolvedValue({ gamificacao: { nivel_xp: xpFloorForLevel(5) } });
    let persisted: Record<string, unknown> | undefined;
    rpc.mockImplementation(async (_name: string, args: { p_rewards: Array<Record<string, unknown>> }) => {
      if (!persisted) {
        persisted = args.p_rewards[0];
        return { data: { ...awarded, claimed_levels: [5], rewards: [persisted] }, error: null };
      }
      return {
        data: {
          ...awarded,
          status: 'already_claimed',
          claimed_levels: [],
          already_claimed_levels: [5],
          rewards: [persisted],
          summary: { leaves: 0, goldenLeaves: 0, frozenStreak: 0, fallbackLeaves: 0, cosmeticIds: [] },
        },
        error: null,
      };
    });

    const first = await claimLevelReward('user-1', 5);
    const retry = await claimLevelReward('user-1', 5);
    expect(retry.alreadyClaimed).toBe(true);
    expect(retry.rewards[0]?.megaPlant?.drops).toEqual(first.rewards[0]?.megaPlant?.drops);
    expect(retry.summary).toEqual({ leaves: 0, goldenLeaves: 0, frozenStreak: 0, fallbackLeaves: 0, cosmeticIds: [] });
  });

  it('keeps concurrent requests exactly-once according to the locked RPC', async () => {
    rpc
      .mockResolvedValueOnce({ data: awarded, error: null })
      .mockResolvedValueOnce({
        data: {
          ...awarded,
          status: 'already_claimed',
          claimed_levels: [],
          already_claimed_levels: [1],
          summary: { leaves: 0, goldenLeaves: 0, frozenStreak: 0, fallbackLeaves: 0, cosmeticIds: [] },
        },
        error: null,
      });
    const [first, retry] = await Promise.all([
      claimLevelReward('user-1', 1),
      claimLevelReward('user-1', 1),
    ]);
    expect([first, retry].filter((result) => !result.alreadyClaimed)).toHaveLength(1);
    expect(first.summary.leaves + retry.summary.leaves).toBe(32);
  });

  it('keeps rewards beyond the next ten levels out of the API payload', async () => {
    findById.mockResolvedValue({ gamificacao: { nivel_xp: xpFloorForLevel(24) } });

    const track = await getLevelRewardTrack('user-1');

    expect(track.currentLevel).toBe(24);
    expect(track.lastRevealedLevel).toBe(34);
    expect(track.hiddenFromLevel).toBe(35);
    expect(track.catalogRevision).toBe('v2-lanes');
    expect(track.hasLevelPass).toBe(false);
    expect(track.cloudFromLevel).toBeTruthy();
    expect(track.nodes.at(-1)?.level).toBe(34);
    expect(JSON.stringify(track)).not.toContain('"level":35');
  });

  it('reports unavailable ads and excludes their rewards from collectable totals', async () => {
    findById.mockResolvedValue({ gamificacao: { nivel_xp: xpFloorForLevel(4) } });
    from.mockImplementation((table: string) => {
      if (table === 'profiles') {
        return profileQuery({ has_level_pass: false, level_pass_legacy_through: 0 });
      }
      return claimsQuery();
    });
    const track = await getLevelRewardTrack('user-1');
    expect(track.unclaimedFreeCount).toBe(2);
    expect(track.unclaimedPremiumCount).toBe(0);
    expect(track.unclaimedCount).toBe(2);
    expect(track.rewardedAdsAvailable).toBe(false);
    expect(track.nodes.find((n) => n.level === 2)?.lockedByAd).toBe(true);
    expect(track.nodes.find((n) => n.level === 2)?.lockedByPass).toBe(true);
    expect(track.nodes.find((n) => n.level === 2)?.canClaim).toBe(false);
  });

  it('a legacy watermark does not authorize a new ad reward without video verification', async () => {
    findById.mockResolvedValue({ gamificacao: { nivel_xp: xpFloorForLevel(4) } });
    from.mockImplementation((table: string) => {
      if (table === 'profiles') {
        return profileQuery({ has_level_pass: false, level_pass_legacy_through: 4 });
      }
      return claimsQuery();
    });
    await expect(claimLevelReward('user-1', 2)).rejects.toThrow(/an\u00fancio/i);
    expect(rpc).not.toHaveBeenCalled();
  });

  it('null watermark falls back to 0 (new user) and does not freeze current level', async () => {
    findById.mockResolvedValue({ gamificacao: { nivel_xp: xpFloorForLevel(10) } });
    from.mockImplementation((table: string) => {
      if (table === 'profiles') {
        return profileQuery({ has_level_pass: false, level_pass_legacy_through: null });
      }
      return claimsQuery();
    });
    await expect(claimLevelReward('user-1', 2)).rejects.toThrow(/an\u00fancio/i);
    expect(rpc).not.toHaveBeenCalled();
  });
});

describe('level reward lanes', () => {
  it('alternates free / premium deterministically', () => {
    expect(laneForLevel(1)).toBe('free');
    expect(laneForLevel(2)).toBe('premium');
    expect(laneForLevel(3)).toBe('free');
    expect(laneForLevel(4)).toBe('premium');
  });

  it('a watermark cannot substitute for a verified ad in a new claim', () => {
    expect(
      canClaimLevelReward(2, {
        currentLevel: 10,
        claimed: false,
        legacyThrough: 10,
      }),
    ).toBe(false);
    expect(
      canClaimLevelReward(2, {
        currentLevel: 10,
        claimed: false,
        legacyThrough: 0,
      }),
    ).toBe(false);
  });
});
