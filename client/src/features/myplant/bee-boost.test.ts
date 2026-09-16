import { describe, expect, it } from 'vitest';
import { BEE_BOOST_MULTIPLIER, getBeeBoostRemainingMs, isBeeBoostActive } from './bee-boost';

describe('server-authoritative MyPlant boost presentation', () => {
  it('derives the countdown from the server timestamp', () => {
    const now = Date.parse('2026-09-15T12:00:00Z');
    expect(getBeeBoostRemainingMs('2026-09-15T12:15:00Z', now)).toBe(15 * 60 * 1000);
    expect(isBeeBoostActive('2026-09-15T12:15:00Z', now)).toBe(true);
    expect(isBeeBoostActive('2026-09-15T11:59:59Z', now)).toBe(false);
  });

  it('keeps the product multiplier as display metadata only', () => {
    expect(BEE_BOOST_MULTIPLIER).toBe(3);
  });
});
