/** Shared by the reveal and commit; wide cards must not need an unreachable swipe. */
export function activitySwipeThreshold(width: number): number {
  return Math.min(110, Math.max(72, width * 0.25));
}

export function activitySwipeAction(input: {
  width: number; x: number; y: number; velocity: number; cancelled?: boolean;
}): 'complete' | 'archive' | null {
  if (input.cancelled || Math.abs(input.x) < Math.abs(input.y) * 1.25) return null;
  const threshold = activitySwipeThreshold(input.width);
  const fast = Math.abs(input.velocity) >= 520 && Math.sign(input.velocity) === Math.sign(input.x);
  if (Math.abs(input.x) < (fast ? threshold / 2 : threshold)) return null;
  return input.x > 0 ? 'complete' : 'archive';
}
