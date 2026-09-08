export const WALLET_BALANCE_TWEEN_MS = 480;

export function walletBalanceTweenDuration(reducedMotion: boolean): number {
  return reducedMotion ? 0 : WALLET_BALANCE_TWEEN_MS;
}

export function walletBalanceAtProgress(from: number, to: number, progress: number): number {
  const bounded = Math.max(0, Math.min(1, progress));
  const eased = 1 - Math.pow(1 - bounded, 3);
  return Math.round(from + (to - from) * eased);
}

export function resolveAuthoritativeWalletTarget(
  currentTarget: number | null,
  update: { delta: number; balanceAfter: number },
): number {
  const nextTarget = Math.max(0, update.balanceAfter);
  if (currentTarget == null) return nextTarget;
  if (update.delta < 0) return Math.min(currentTarget, nextTarget);
  if (update.delta > 0) return Math.max(currentTarget, nextTarget);
  return currentTarget;
}
