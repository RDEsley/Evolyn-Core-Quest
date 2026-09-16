import { describe, expect, it } from 'vitest';
import { spotForSlot } from './visual-leaves';

describe('spotForSlot landing bands', () => {
  it('keeps table leaves on the low shelf band', () => {
    for (let slot = 0; slot < 24; slot += 1) {
      const spot = spotForSlot(slot, 42 + slot, 6, { preferPot: false });
      expect(spot.onPot).toBe(false);
      expect(spot.yPct).toBeGreaterThanOrEqual(6);
      expect(spot.yPct).toBeLessThanOrEqual(36);
      expect(spot.xPct).toBeGreaterThanOrEqual(4);
      expect(spot.xPct).toBeLessThanOrEqual(96);
    }
  });

  it('keeps pot leaves centered above the table band', () => {
    for (let slot = 0; slot < 16; slot += 1) {
      const spot = spotForSlot(slot, 99 + slot, 6, { preferPot: true });
      expect(spot.onPot).toBe(true);
      expect(spot.yPct).toBeGreaterThanOrEqual(18);
      expect(spot.yPct).toBeLessThanOrEqual(30);
      expect(spot.xPct).toBeGreaterThanOrEqual(36);
      expect(spot.xPct).toBeLessThanOrEqual(64);
    }
  });
});
