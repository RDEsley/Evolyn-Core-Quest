import { describe, expect, it } from 'vitest';
import { resolveDailyGiftReadyState } from '../../shared/economy/daily-gift-ready.js';

describe('resolveDailyGiftReadyState', () => {
  it('keeps the gift unavailable while status is loading', () => {
    expect(resolveDailyGiftReadyState(null)).toEqual({ resolved: false, ready: false, claimed: false });
  });

  it('does not keep a claimed gift ready', () => {
    expect(resolveDailyGiftReadyState({ unlocked: true, claimed: true })).toEqual({
      resolved: true,
      ready: false,
      claimed: true,
    });
  });

  it('marks an unlocked, unclaimed gift as ready', () => {
    expect(resolveDailyGiftReadyState({ unlocked: true, claimed: false })).toEqual({
      resolved: true,
      ready: true,
      claimed: false,
    });
  });
});
