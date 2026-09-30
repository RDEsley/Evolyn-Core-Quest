import { describe, expect, it } from 'vitest';
import type { WorkoutQueueItem } from '@/types';
import { isValidWorkoutVariation } from './workout-swap';

const item = (slug: string) => ({ slug }) as WorkoutQueueItem;
const eligible = new Set(['plank', 'deadbug', 'side-plank', 'bird-dog', 'hollow-hold']);

describe('isValidWorkoutVariation', () => {
  it('rejects an identical queue and accepts a visible replacement', () => {
    expect(isValidWorkoutVariation([item('plank'), item('deadbug')], [item('plank'), item('deadbug')], {
      pinnedSlugs: [], blockedSlugs: [], eligibleSlugs: eligible,
    })).toBe(false);
    expect(isValidWorkoutVariation([item('plank'), item('deadbug')], [item('side-plank'), item('bird-dog')], {
      pinnedSlugs: [], blockedSlugs: [], eligibleSlugs: eligible,
    })).toBe(true);
  });

  it('preserves pinned exercises and rejects blocked or ineligible exercises', () => {
    const current = [item('plank'), item('deadbug')];
    const constraints = { pinnedSlugs: ['plank'], blockedSlugs: ['hollow-hold'], eligibleSlugs: eligible };
    expect(isValidWorkoutVariation(current, [item('plank'), item('side-plank')], constraints)).toBe(true);
    expect(isValidWorkoutVariation(current, [item('side-plank'), item('bird-dog')], constraints)).toBe(false);
    expect(isValidWorkoutVariation(current, [item('plank'), item('hollow-hold')], constraints)).toBe(false);
    expect(isValidWorkoutVariation(current, [item('plank'), item('unknown')], constraints)).toBe(false);
  });
});
