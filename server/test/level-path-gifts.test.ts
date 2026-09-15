import { describe, expect, it } from 'vitest';
import { levelPathNormalGiftRollCount } from '../../shared/progression/level-path-gifts.js';
import {
  resolveLevelReward,
  resolveMegaPlantReward,
} from '../src/data/level-reward-track.js';

describe('Level Path gifts + Mega base', () => {
  it('matches free/premium gift counts including Mega multiples of 5', () => {
    expect(levelPathNormalGiftRollCount(1, 'free')).toBe(1);
    expect(levelPathNormalGiftRollCount(2, 'premium')).toBe(3);
    expect(levelPathNormalGiftRollCount(5, 'free')).toBe(0);
    expect(levelPathNormalGiftRollCount(5, 'premium')).toBe(2);
    expect(levelPathNormalGiftRollCount(10, 'premium')).toBe(2);
  });

  it('keeps fixed economy items beside Mega Plant drops', () => {
    const reward = resolveLevelReward(5)!;
    const baseEconomy = reward.items.filter((item) => item.type !== 'cosmetic');
    expect(baseEconomy.length).toBeGreaterThan(0);

    const resolved = resolveMegaPlantReward(reward, () => 0);
    for (const item of baseEconomy) {
      expect(resolved.items).toEqual(expect.arrayContaining([item]));
    }
    expect(resolved.megaPlant?.resolved).toBe(true);
    expect((resolved.megaPlant?.drops.length ?? 0) >= 3).toBe(true);
  });
});
