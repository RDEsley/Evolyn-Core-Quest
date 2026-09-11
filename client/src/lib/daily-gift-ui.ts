/** Abre o overlay de celebração do Presente Diário (GlobalEffectsHost). */
export function requestDailyGiftOpen(): void {
  window.dispatchEvent(new Event('evolyn:daily-gift-open'));
}

/** Pulso na pill de Folhas / Folhas douradas — `tone` evita cruzar as duas. */
export function emitLeafPulse(amount: number, tone: 'leaf' | 'golden' = 'leaf'): void {
  if (amount <= 0) return;
  window.dispatchEvent(new CustomEvent('evolyn:leaf-pulse', { detail: { amount, tone } }));
}

export const DAILY_GIFT_OPEN_EVENT = 'evolyn:daily-gift-open';
export const LEAF_PULSE_EVENT = 'evolyn:leaf-pulse';
