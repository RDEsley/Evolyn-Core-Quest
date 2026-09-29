import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clearAdminTestHomeCelebrations,
  consumeHomeCelebration,
  peekNextHomeCelebration,
  queueStreakUpCelebration,
} from './home-celebrations';

vi.mock('@/hooks/useLottieAsset', () => ({
  prewarmLottieAsset: vi.fn(async () => null),
}));

const streak = { streak_anterior: 7, streak_atual: 8 };

describe('home streak celebration queue', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it('deduplicates an event and does not replay it after acknowledgement or refresh', () => {
    queueStreakUpCelebration(streak, 'isolated-test-user', 'streak:test:once');
    queueStreakUpCelebration(streak, 'isolated-test-user', 'streak:test:once');
    expect(peekNextHomeCelebration()).toMatchObject({
      kind: 'streak_up',
      id: 'streak:test:once',
      streak_anterior: 7,
      streak_atual: 8,
    });

    consumeHomeCelebration('streak:test:once');
    queueStreakUpCelebration(streak, 'isolated-test-user', 'streak:test:once');

    expect(peekNextHomeCelebration()).toBeNull();
  });

  it('does not queue a celebration unless the streak increased', () => {
    queueStreakUpCelebration({ streak_anterior: 8, streak_atual: 8 }, 'isolated-test-user');
    expect(peekNextHomeCelebration()).toBeNull();
  });

  it('allows local admin QA events to be replayed after clearing their queue', () => {
    queueStreakUpCelebration(streak, 'isolated-test-user', 'qa:streak:replay');
    consumeHomeCelebration('qa:streak:replay');
    clearAdminTestHomeCelebrations();
    queueStreakUpCelebration(streak, 'isolated-test-user', 'qa:streak:replay');

    expect(peekNextHomeCelebration()?.id).toBe('qa:streak:replay');
  });
});
