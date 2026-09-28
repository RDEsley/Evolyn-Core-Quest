import { describe, expect, it } from 'vitest';
import { resolvePlantTreeGrowth, seededTreeOffset } from './plant-tree-growth';

describe('plant tree growth', () => {
  it('resolves the eight macro phases across the existing 30-day journey', () => {
    const sampleDays = [0, 4, 9, 13, 17, 22, 26, 30];
    expect(sampleDays.map((day) => resolvePlantTreeGrowth(day, 'seedling').phase)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
  });

  it('maps 30 days to eight growth phases and clamps invalid ranges', () => {
    expect(resolvePlantTreeGrowth(0, 'seedling')).toMatchObject({ day: 0, phase: 0, scale: 0.48 });
    expect(resolvePlantTreeGrowth(30, 'evolved')).toMatchObject({ day: 30, phase: 7, scale: 1, canopyCount: 10 });
    expect(resolvePlantTreeGrowth(44, 'mature').day).toBe(30);
    expect(resolvePlantTreeGrowth(-4, 'young').day).toBe(0);
  });

  it('keeps seeded canopy variation stable', () => {
    expect(seededTreeOffset('plant-qa', 4)).toBe(seededTreeOffset('plant-qa', 4));
    expect(seededTreeOffset('plant-qa', 4)).not.toBe(seededTreeOffset('plant-qa', 5));
  });
});
