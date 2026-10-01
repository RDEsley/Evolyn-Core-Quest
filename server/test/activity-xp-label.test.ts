import { describe, expect, it } from 'vitest';
import {
  formatActivityMetaPointsLabel,
  formatActivityXpLabel,
} from '../../shared/economy/activity-xp-label.js';

describe('activity reward labels', () => {
  it('hides both rewards for a completed activity', () => {
    expect(formatActivityXpLabel('a1', [], 0, 'done')).toBeNull();
    expect(formatActivityMetaPointsLabel('a1', [], 0, 'done')).toBeNull();
  });

  it('shows full and minimum first-tier XP labels', () => {
    expect(formatActivityXpLabel('a1', [], 0, 'pending', 'full')).toBe('+50 XP');
    expect(formatActivityXpLabel('a1', [], 0, 'pending', 'minimum')).toBe('+25 XP');
  });

  it('shows 5 XP after the first five distinct activities', () => {
    const logs = ['a1', 'a2', 'a3', 'a4', 'a5'].map((activity_id) => ({ activity_id }));
    expect(formatActivityXpLabel('a6', logs, 250, 'pending', 'full')).toBe('+5 XP');
    expect(formatActivityXpLabel('a6', logs, 250, 'pending', 'minimum')).toBe('+5 XP');
  });

  it('shows only the remaining XP near the internal cap, then hides at the cap', () => {
    expect(formatActivityXpLabel('a1', [], 498, 'pending')).toBe('+2 XP');
    expect(formatActivityXpLabel('a1', [], 500, 'pending')).toBeNull();
  });

  it('does not offer another reward for an activity id already completed today', () => {
    expect(formatActivityXpLabel('a1', [{ activity_id: 'a1' }], 50, 'pending')).toBeNull();
    expect(formatActivityMetaPointsLabel('a1', [{ activity_id: 'a1' }], 20, 'pending')).toBeNull();
  });

  it('shows the separate Meta points hint only until the 100 point target', () => {
    expect(formatActivityMetaPointsLabel('a1', [], 0, 'pending')).toBe('+20 pts');
    expect(formatActivityMetaPointsLabel('a1', [], 100, 'pending')).toBeNull();
  });
});
