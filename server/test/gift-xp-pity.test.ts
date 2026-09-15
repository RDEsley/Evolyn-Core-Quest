import { describe, expect, it } from 'vitest';
import { dailyGiftTypeFromRoll } from '../../shared/economy/daily-gift.js';
import {
  GIFT_XP_PITY_MAX_STREAK,
  mustForceNonXpGift,
  resolveGiftRewardWithPity,
} from '../../shared/economy/gift-xp-pity.js';

describe('gift XP pity', () => {
  const xp = { type: 'xp' as const, xp: 25 };
  const leaves = { type: 'leaves' as const, leaves: 12 };

  it('forces non-XP after 4 consecutive XP rolls', () => {
    let pity = 0;
    for (let i = 0; i < GIFT_XP_PITY_MAX_STREAK; i += 1) {
      const step = resolveGiftRewardWithPity(pity, xp, leaves);
      expect(step.reward).toEqual(xp);
      expect(step.forcedNonXp).toBe(false);
      pity = step.nextPity;
    }
    expect(pity).toBe(4);
    expect(mustForceNonXpGift(pity)).toBe(true);

    const forced = resolveGiftRewardWithPity(pity, xp, leaves);
    expect(forced.reward).toEqual(leaves);
    expect(forced.forcedNonXp).toBe(true);
    expect(forced.nextPity).toBe(0);
  });

  it('resets pity on any non-XP outcome', () => {
    const mid = resolveGiftRewardWithPity(2, leaves, leaves);
    expect(mid.nextPity).toBe(0);
    expect(mid.reward).toEqual(leaves);
  });

  it('renormalizes non-XP pool without collapsing to golden', () => {
    const counts: Record<string, number> = {};
    for (let roll = 0; roll < 10_000; roll += 1) {
      const type = dailyGiftTypeFromRoll(roll, { allowXp: false });
      counts[type] = (counts[type] ?? 0) + 1;
      expect(type).not.toBe('xp');
    }
    expect(counts.leaves).toBeGreaterThan(7000);
    expect(counts.frozen).toBeGreaterThan(800);
    expect(counts.golden).toBeGreaterThan(300);
    expect(counts.secret).toBeGreaterThan(0);
    expect(counts.secret).toBeLessThan(50);
  });
});
