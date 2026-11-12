import { describe, expect, it } from 'vitest';
import {
  LEVEL_REWARD_TRACK_V1,
  resolveLevelReward,
} from '../src/data/level-reward-track.js';
import {
  LEVEL_REWARD_TRACK_VERSION,
  lastVisibleLevelFor,
} from '../../shared/progression/level-reward-types.js';
import { MAX_ACCOUNT_LEVEL } from '../../shared/types/xp-level.js';
import { COSMETIC_BY_ID } from '../../shared/cosmetics.js';

describe('LEVEL_REWARD_TRACK_V1', () => {
  it('defines exactly one immutable reward for every level 1–250', () => {
    expect(LEVEL_REWARD_TRACK_V1).toHaveLength(MAX_ACCOUNT_LEVEL);
    expect(LEVEL_REWARD_TRACK_V1.map((reward) => reward.level)).toEqual(
      Array.from({ length: MAX_ACCOUNT_LEVEL }, (_, index) => index + 1),
    );
    expect(LEVEL_REWARD_TRACK_V1.every((reward) => reward.items.length > 0)).toBe(true);
    expect(LEVEL_REWARD_TRACK_V1.every((reward) => reward.trackVersion === 1)).toBe(true);
    expect(Object.isFrozen(LEVEL_REWARD_TRACK_V1)).toBe(true);
  });

  it('never resolves a reward outside the account-level cap', () => {
    expect(resolveLevelReward(0)).toBeNull();
    expect(resolveLevelReward(251)).toBeNull();
    expect(resolveLevelReward(12.5)).toBeNull();
  });

  it('only references cosmetics that exist and belong to the level track', () => {
    const cosmeticIds = LEVEL_REWARD_TRACK_V1.flatMap((reward) =>
      reward.items.flatMap((item) => (item.type === 'cosmetic' ? [item.cosmeticId] : [])),
    );
    expect(cosmeticIds.length).toBeGreaterThan(0);
    for (const id of cosmeticIds) {
      expect(COSMETIC_BY_ID[id]?.unlock.tipo).toBe('level_track');
    }
  });

  it('only reveals the next ten levels', () => {
    expect(lastVisibleLevelFor(24)).toBe(34);
    expect(lastVisibleLevelFor(245)).toBe(250);
    expect(lastVisibleLevelFor(250)).toBe(250);
  });

  it('keeps the guaranteed economy catalog stable within the existing claim version', () => {
    const levels = [1, 5, 10, 25, 50, 100, 150, 200, 250];
    expect({
      version: LEVEL_REWARD_TRACK_VERSION,
      rewards: levels.map((level) => resolveLevelReward(level)),
    }).toMatchSnapshot();
  });

  it('keeps fixed rewards separate from gift XP and supports stronger milestone currency', () => {
    expect(LEVEL_REWARD_TRACK_V1.every((reward) =>
      reward.items.every((item) => item.type !== 'xp'),
    )).toBe(true);
    const totals = { free: 0, premium: 0 };
    for (const reward of LEVEL_REWARD_TRACK_V1) {
      const leaves = reward.items.find((item) => item.type === 'leaves');
      if (leaves?.type === 'leaves') totals[reward.lane] += leaves.amount;
      for (const item of reward.items) {
        if (item.type === 'cosmetic') continue;
        expect(Number.isSafeInteger(item.amount)).toBe(true);
        expect(item.amount).toBeGreaterThan(0);
        if (item.type === 'frozen_streak') expect(item.amount).toBeLessThanOrEqual(2);
        if (item.type === 'golden_leaves') expect(item.amount).toBeLessThanOrEqual(19);
      }
    }
    // One-time grants: protect against an accidental order-of-magnitude buff.
    expect(totals.free).toBeGreaterThan(4_195);
    expect(totals.free).toBeLessThan(8_000);
    expect(totals.premium).toBeGreaterThan(6_523);
    expect(totals.premium).toBeLessThan(12_000);
  });
});
