import { describe, expect, it } from 'vitest';
import { resolveDailyGiftReadyState } from '../../shared/economy/daily-gift-ready.js';

describe('resolveDailyGiftReadyState', () => {
  it('100/100 com status ainda loading NÃO marca gift claimable', () => {
    const state = resolveDailyGiftReadyState(null, 100, 100);
    expect(state.resolved).toBe(false);
    expect(state.ready).toBe(false);
    expect(state.claimed).toBe(false);
  });

  it('status claimado não fica ready mesmo com XP no teto', () => {
    const state = resolveDailyGiftReadyState(
      { unlocked: true, claimed: true },
      100,
      100,
    );
    expect(state.resolved).toBe(true);
    expect(state.ready).toBe(false);
    expect(state.claimed).toBe(true);
  });

  it('status unlocked e não claimado fica ready', () => {
    const state = resolveDailyGiftReadyState(
      { unlocked: true, claimed: false },
      100,
      100,
    );
    expect(state.resolved).toBe(true);
    expect(state.ready).toBe(true);
    expect(state.claimed).toBe(false);
  });
});
