import { beforeEach, describe, expect, it } from 'vitest';
import {
  BEE_BOOST_DURATION_MS,
  BUTTERFLY_CHECK_MS,
  claimButterflyBoost,
  getBeeBoostRemainingMs,
  getButterflyOpportunity,
  tryActivateFreeBeeBoost,
} from './bee-boost';

describe('MyPlant butterfly boost', () => {
  beforeEach(() => localStorage.clear());

  it('rolls only after each 15-hour window', () => {
    const now = new Date('2026-09-15T12:00:00-03:00').getTime();
    expect(getButterflyOpportunity(now, () => 0).available).toBe(false);
    expect(getButterflyOpportunity(now + BUTTERFLY_CHECK_MS - 1, () => 0).available).toBe(false);
    expect(getButterflyOpportunity(now + BUTTERFLY_CHECK_MS, () => 0.09).available).toBe(true);
  });

  it('adds time to an active boost without consuming another free use', () => {
    const now = new Date('2026-09-15T12:00:00-03:00').getTime();
    getButterflyOpportunity(now, () => 1);
    getButterflyOpportunity(now + BUTTERFLY_CHECK_MS, () => 0);
    const claimAt = now + BUTTERFLY_CHECK_MS;
    expect(tryActivateFreeBeeBoost(claimAt).status).toBe('activated');
    const claimed = claimButterflyBoost(claimAt);
    expect(claimed?.remainingMs).toBe(BEE_BOOST_DURATION_MS * 2);
    expect(getBeeBoostRemainingMs(claimAt)).toBe(BEE_BOOST_DURATION_MS * 2);
  });
});
