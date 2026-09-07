import { describe, expect, it } from 'vitest';
import { resolveLevelCelebrationTier } from '../../shared/progression/level-celebration.js';

describe('resolveLevelCelebrationTier', () => {
  it.each([
    [1, 2, 'sprout', 'standard', 2_500],
    [4, 5, 'sprout', 'minor', 2_700],
    [9, 10, 'sprout', 'checkpoint', 3_200],
    [24, 25, 'growing', 'major', 4_000],
    [49, 50, 'flourishing', 'prestige', 4_700],
    [99, 100, 'canopy', 'prestige', 5_000],
    [149, 150, 'ancient', 'prestige', 5_500],
    [199, 200, 'legendary', 'prestige', 6_000],
    [249, 250, 'maximum', 'final', 7_600],
  ] as const)(
    '%i → %i resolves %s/%s',
    (previous, next, range, checkpoint, durationMs) => {
      expect(resolveLevelCelebrationTier(previous, next)).toMatchObject({
        range,
        checkpoint,
        durationMs,
        reducedDurationMs: 1_100,
        highlightLevel: next,
      });
    },
  );

  it('uses the greatest checkpoint crossed by a multi-level jump', () => {
    const result = resolveLevelCelebrationTier(49, 51);
    expect(result.checkpoint).toBe('prestige');
    expect(result.highlightLevel).toBe(50);
    expect(result.crossedLevels).toEqual([50, 51]);
  });
});
