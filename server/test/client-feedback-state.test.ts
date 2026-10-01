import { describe, expect, it } from 'vitest';
import {
  applyDailyActivityMetaUpdate,
  resetDailyActivityMetaForDay,
  resolveDailyActivityMetaValue,
} from '../../client/src/lib/daily-activity-meta-state.js';
import {
  resolveAuthoritativeWalletTarget,
  walletBalanceAtProgress,
  walletBalanceTweenDuration,
} from '../../client/src/lib/wallet-balance-animation.js';

describe('Daily Activity Meta live state', () => {
  it('resets points at the day boundary instead of carrying XP into the goal', () => {
    const yesterday = { dayKey: '2026-09-08', value: 80 };
    const today = resetDailyActivityMetaForDay(yesterday, '2026-09-09');
    expect(resolveDailyActivityMetaValue(today, null, 80)).toBe(0);

    const updated = applyDailyActivityMetaUpdate(today, {
      dayKey: '2026-09-09',
      activityPoints: 25,
      target: 100,
    });
    expect(resolveDailyActivityMetaValue(updated, null, 0)).toBe(25);
  });

  it('ignores delayed point events from the previous day', () => {
    const today = { dayKey: '2026-09-09', value: 0 };
    expect(applyDailyActivityMetaUpdate(today, {
      dayKey: '2026-09-08',
      activityPoints: 100,
      target: 100,
    })).toBe(today);
  });
});

describe('wallet balance feedback', () => {
  it('faz tween curto até o balanceAfter exato', () => {
    expect(walletBalanceAtProgress(350, 270, 0)).toBe(350);
    expect(walletBalanceAtProgress(350, 270, 0.5)).toBeLessThan(350);
    expect(walletBalanceAtProgress(350, 270, 1)).toBe(270);
    expect(walletBalanceTweenDuration(false)).toBeGreaterThanOrEqual(350);
    expect(walletBalanceTweenDuration(false)).toBeLessThanOrEqual(600);
  });

  it('troca diretamente com reduced motion', () => {
    expect(walletBalanceTweenDuration(true)).toBe(0);
  });

  it('nÃ£o deixa uma resposta antiga de dÃ©bito sobrescrever o saldo mais novo', () => {
    const latest = resolveAuthoritativeWalletTarget(null, { delta: -80, balanceAfter: 190 });
    const afterLateOlderResponse = resolveAuthoritativeWalletTarget(latest, {
      delta: -80,
      balanceAfter: 270,
    });
    expect(afterLateOlderResponse).toBe(190);
  });
});
