/** Abre o overlay de celebração do Presente Diário (GlobalEffectsHost). */
export function requestDailyGiftOpen(): void {
  window.dispatchEvent(new Event('evolyn:daily-gift-open'));
}

/** Pulso simples na pill de Folhas (`data-leaf-target`), se existir. */
export function emitLeafPulse(amount: number): void {
  if (amount <= 0) return;
  window.dispatchEvent(new CustomEvent('evolyn:leaf-pulse', { detail: { amount } }));
}

export const DAILY_GIFT_OPEN_EVENT = 'evolyn:daily-gift-open';
export const LEAF_PULSE_EVENT = 'evolyn:leaf-pulse';
