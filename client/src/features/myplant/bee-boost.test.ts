import { describe, expect, it } from 'vitest';
import { BEE_BOOST_MULTIPLIER, getBeeBoostRemainingMs, isBeeActorVisible, isBeeBoostActive, stepBeeRevealProgress } from './bee-boost';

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

  it('shows the 3D bee only while the server boost is active, with a reduced-motion instant state', () => {
    const entering = stepBeeRevealProgress(0, true, 0.1, true);
    expect(entering).toBeCloseTo(0.5);
    expect(isBeeActorVisible(0)).toBe(false);
    expect(isBeeActorVisible(entering)).toBe(true);
    expect(stepBeeRevealProgress(entering, false, 0.1, true)).toBeCloseTo(0.25);
    expect(stepBeeRevealProgress(0, true, 0.1, false)).toBe(1);
  });
});
