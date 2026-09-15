import { describe, expect, it, beforeEach } from 'vitest';
import {
  __resetGiftOpenPendingForTests,
  consumePendingGiftOpen,
  peekPendingGiftOpen,
  requestGiftOpen,
} from '../../client/src/lib/daily-gift-ui.ts';

describe('requestGiftOpen pending queue', () => {
  beforeEach(() => {
    __resetGiftOpenPendingForTests();
  });

  it('keeps a pending request when overlay is not mounted yet', () => {
    const detail = requestGiftOpen('nutrition_day');
    expect(peekPendingGiftOpen()?.requestId).toBe(detail.requestId);
    expect(peekPendingGiftOpen()?.source).toBe('nutrition_day');

    const consumed = consumePendingGiftOpen();
    expect(consumed?.requestId).toBe(detail.requestId);
    expect(consumePendingGiftOpen()).toBeNull();
  });

  it('replaces pending with the latest click (single pending slot)', () => {
    requestGiftOpen('daily_goal');
    const second = requestGiftOpen('nutrition_day');
    expect(peekPendingGiftOpen()?.requestId).toBe(second.requestId);
    expect(peekPendingGiftOpen()?.source).toBe('nutrition_day');
  });
});
