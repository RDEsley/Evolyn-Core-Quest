import { describe, expect, it } from 'vitest';
import {
  applyDailyXpUpdate,
  resetDailyXpForDay,
  resolveDailyXpValue,
} from '../../client/src/lib/daily-xp-state.js';
import {
  resolveAuthoritativeWalletTarget,
  walletBalanceAtProgress,
  walletBalanceTweenDuration,
} from '../../client/src/lib/wallet-balance-animation.js';

describe('Daily XP live state', () => {
  it('descarta os 175 XP locais na virada e não mantém presente pronto', () => {
    const yesterday = { dayKey: '2026-09-08', value: 175 };
    const today = resetDailyXpForDay(yesterday, '2026-09-09');
    expect(resolveDailyXpValue(today, null, 175)).toBe(0);

    const updated = applyDailyXpUpdate(today, {
      dayKey: '2026-09-09',
      activityXp: 25,
      cap: 100,
    });
    expect(resolveDailyXpValue(updated, null, 0)).toBe(25);
  });

  it('ignora evento atrasado do dia anterior após voltar do background', () => {
    const today = { dayKey: '2026-09-09', value: 0 };
    expect(
      applyDailyXpUpdate(today, {
        dayKey: '2026-09-08',
        activityXp: 100,
        cap: 100,
      }),
    ).toBe(today);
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

  it('não deixa uma resposta antiga de débito sobrescrever o saldo mais novo', () => {
    const latest = resolveAuthoritativeWalletTarget(null, { delta: -80, balanceAfter: 190 });
    const afterLateOlderResponse = resolveAuthoritativeWalletTarget(latest, {
      delta: -80,
      balanceAfter: 270,
    });
    expect(afterLateOlderResponse).toBe(190);
  });
});
