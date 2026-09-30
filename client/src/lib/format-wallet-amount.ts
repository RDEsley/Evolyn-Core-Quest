const walletAmountFormatter = new Intl.NumberFormat('pt-BR', {
  maximumFractionDigits: 0,
  useGrouping: false,
});

export function formatWalletAmount(value: number): string {
  const amount = walletAmountFormatter.format(Number.isFinite(value) ? Math.trunc(value) : 0);
  return amount.replace(/\B(?=(\d{3})+(?!\d))/g, '\u00A0');
}
