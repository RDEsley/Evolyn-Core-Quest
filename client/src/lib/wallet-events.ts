export const WALLET_CHANGED_EVENT = 'evolyn:wallet-changed';

export interface WalletChangedDetail {
  currency: 'leaves' | 'golden_leaves';
  delta: number;
  balanceAfter: number;
  source: 'shop' | 'streak_recovery' | 'reward' | 'gift_code' | 'daily_gift';
}

export function emitWalletChanged(detail: WalletChangedDetail): void {
  window.dispatchEvent(new CustomEvent<WalletChangedDetail>(WALLET_CHANGED_EVENT, { detail }));
}
