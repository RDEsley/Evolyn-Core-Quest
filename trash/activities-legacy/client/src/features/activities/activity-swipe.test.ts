import { describe, expect, it } from 'vitest';
import { activitySwipeAction, activitySwipeThreshold } from './activity-swipe';

describe('activity swipe', () => {
  it.each([320, 360, 440, 600])('aligns commit and reveal at width %i', (width) => {
    const threshold = activitySwipeThreshold(width);
    expect(threshold).toBeLessThanOrEqual(110);
    expect(activitySwipeAction({ width, x: threshold, y: 2, velocity: 10 })).toBe('complete');
    expect(activitySwipeAction({ width, x: threshold - 1, y: 2, velocity: 10 })).toBeNull();
    expect(activitySwipeAction({ width, x: -threshold, y: 2, velocity: -10 })).toBe('archive');
  });
  it('requires meaningful fast swipe distance and matching direction', () => {
    expect(activitySwipeAction({ width: 320, x: 40, y: 0, velocity: 600 })).toBe('complete');
    expect(activitySwipeAction({ width: 320, x: 39, y: 0, velocity: 600 })).toBeNull();
    expect(activitySwipeAction({ width: 320, x: 45, y: 0, velocity: -600 })).toBeNull();
  });
  it('does not complete vertical/diagonal/cancelled gestures', () => {
    for (const input of [{ x: 90, y: 100 }, { x: 90, y: 80 }, { x: 200, y: 0, cancelled: true }]) {
      expect(activitySwipeAction({ width: 320, velocity: 600, ...input })).toBeNull();
    }
  });
});
