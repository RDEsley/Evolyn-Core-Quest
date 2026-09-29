const walletAmountFormatter = new Intl.NumberFormat('pt-BR', {
  maximumFractionDigits: 0,
  useGrouping: true,
});

export function formatWalletAmount(value: number): string {
  return walletAmountFormatter.format(Number.isFinite(value) ? Math.trunc(value) : 0);
}
