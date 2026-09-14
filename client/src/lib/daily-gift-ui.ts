/** Abre o overlay de celebração de presente (GlobalEffectsHost). */
export type EvolynGiftSource = 'daily_goal' | 'nutrition_day';

export type GiftOpenDetail = { source: EvolynGiftSource };

export function requestGiftOpen(source: EvolynGiftSource = 'daily_goal'): void {
  window.dispatchEvent(
    new CustomEvent<GiftOpenDetail>(DAILY_GIFT_OPEN_EVENT, { detail: { source } }),
  );
}

/** @deprecated Prefer requestGiftOpen('daily_goal') */
export function requestDailyGiftOpen(): void {
  requestGiftOpen('daily_goal');
}

/** Pulso na pill de Folhas / Folhas douradas — `tone` evita cruzar as duas. */
export function emitLeafPulse(amount: number, tone: 'leaf' | 'golden' = 'leaf'): void {
  if (amount <= 0) return;
  window.dispatchEvent(new CustomEvent('evolyn:leaf-pulse', { detail: { amount, tone } }));
}

export const DAILY_GIFT_OPEN_EVENT = 'evolyn:daily-gift-open';
export const NUTRITION_GIFT_CLAIMED_EVENT = 'evolyn:nutrition-gift-claimed';
export const LEAF_PULSE_EVENT = 'evolyn:leaf-pulse';
