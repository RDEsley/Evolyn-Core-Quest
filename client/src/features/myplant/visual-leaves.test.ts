import { describe, expect, it } from 'vitest';
import { spotForSlot } from './visual-leaves';

describe('spotForSlot landing bands', () => {
  it('keeps grass leaves within the platform scene', () => {
    for (let slot = 0; slot < 24; slot += 1) {
      const spot = spotForSlot(slot, 42 + slot, 6, { preferPlatform: false });
      expect(spot.onPlatform).toBe(false);
      expect(spot.yPct).toBeGreaterThanOrEqual(6);
      expect(spot.yPct).toBeLessThanOrEqual(36);
      expect(spot.xPct).toBeGreaterThanOrEqual(14);
      expect(spot.xPct).toBeLessThanOrEqual(86);
    }
  });

  it('keeps occasional leaves near the tree on the island', () => {
    for (let slot = 0; slot < 16; slot += 1) {
      const spot = spotForSlot(slot, 99 + slot, 6, { preferPlatform: true });
      expect(spot.onPlatform).toBe(true);
      expect(spot.yPct).toBeGreaterThanOrEqual(20);
      expect(spot.yPct).toBeLessThanOrEqual(34);
      expect(spot.xPct).toBeGreaterThanOrEqual(36);
      expect(spot.xPct).toBeLessThanOrEqual(64);
    }
  });
});
