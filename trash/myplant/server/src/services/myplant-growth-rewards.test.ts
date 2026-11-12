import { describe, expect, it } from 'vitest';
import { buildGrowthRewardWalletEvents, resolvePlantGrowthRewardFlow } from './myplant.js';

describe('MyPlant growth reward flow', () => {
  it.each([9, 11, 21, 29])('claims common day %i directly', (day) => {
    expect(resolvePlantGrowthRewardFlow(day)).toBe('direct');
  });

  it.each([10, 20, 30])('keeps milestone day %i as a persistent gift', (day) => {
    expect(resolvePlantGrowthRewardFlow(day)).toBe('gift');
  });

  it('keeps a pending legacy common-day gift openable', () => {
    expect(resolvePlantGrowthRewardFlow(9, true)).toBe('legacy-gift');
  });

  it('emits wallet events only for the first server-confirmed direct claim', () => {
    const reward = { leaves: 20, golden_leaves: 1 };
    const balances = { leaves: 140, goldenLeaves: 8 };

    expect(buildGrowthRewardWalletEvents('claimed', reward, balances)).toEqual([
      { currency: 'leaves', delta: 20, balanceAfter: 140, source: 'reward' },
      { currency: 'golden_leaves', delta: 1, balanceAfter: 8, source: 'reward' },
    ]);
    expect(buildGrowthRewardWalletEvents('already_claimed', reward, balances)).toEqual([]);
  });
});
