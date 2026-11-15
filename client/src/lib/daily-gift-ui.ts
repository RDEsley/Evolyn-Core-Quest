/** Abre o overlay de celebração de presente (GlobalEffectsHost). */
import type { DailyGiftRewardPayload } from '@shared/economy/daily-gift';

/** `preview` só mostra a animação (painel de testes do admin): não chama o servidor nem credita nada. */
export type EvolynGiftSource = 'daily_goal' | 'nutrition_day' | 'goal:rotina' | 'goal:treino' | 'goal:alimentacao' | 'preview';

/** Disparado quando um presente de meta do dia (1.0) foi aberto. */
export const DAILY_GOAL_CLAIMED_EVENT = 'evolyn:daily-goal-claimed';

export type GiftOpenDetail = { source: EvolynGiftSource; requestId: string; preview?: DailyGiftRewardPayload };

export const DAILY_GIFT_OPEN_EVENT = 'evolyn:daily-gift-open';
export const NUTRITION_GIFT_CLAIMED_EVENT = 'evolyn:nutrition-gift-claimed';
export const LEAF_PULSE_EVENT = 'evolyn:leaf-pulse';

type PendingGiftOpen = GiftOpenDetail & { createdAt: number };

let pendingGiftOpen: PendingGiftOpen | null = null;
let requestSeq = 0;

function nextRequestId(): string {
  requestSeq += 1;
  const rand =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  return `gift-open-${requestSeq}-${rand}`;
}

/** Registra + emite. Overlay montado consome; se ainda lazy, a pending sobrevive. */
export function requestGiftOpen(source: EvolynGiftSource = 'daily_goal', preview?: DailyGiftRewardPayload): GiftOpenDetail {
  const detail: GiftOpenDetail = { source, requestId: nextRequestId(), ...(preview ? { preview } : {}) };
  pendingGiftOpen = { ...detail, createdAt: Date.now() };
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent<GiftOpenDetail>(DAILY_GIFT_OPEN_EVENT, { detail }));
  }
  return detail;
}

/** Consome a solicitação pendente exatamente uma vez (mount ou event). */
export function consumePendingGiftOpen(): GiftOpenDetail | null {
  const pending = pendingGiftOpen;
  pendingGiftOpen = null;
  if (!pending) return null;
  return { source: pending.source, requestId: pending.requestId, ...(pending.preview ? { preview: pending.preview } : {}) };
}

/** Peek sem consumir — útil em testes. */
export function peekPendingGiftOpen(): GiftOpenDetail | null {
  if (!pendingGiftOpen) return null;
  return { source: pendingGiftOpen.source, requestId: pendingGiftOpen.requestId };
}

/** @deprecated Prefer requestGiftOpen('daily_goal') */
export function requestDailyGiftOpen(): GiftOpenDetail {
  return requestGiftOpen('daily_goal');
}

/** Pulso na pill de Folhas / Folhas douradas — `tone` evita cruzar as duas. */
export function emitLeafPulse(amount: number, tone: 'leaf' | 'golden' = 'leaf'): void {
  if (amount <= 0) return;
  window.dispatchEvent(new CustomEvent('evolyn:leaf-pulse', { detail: { amount, tone } }));
}

/** Test-only reset. */
export function __resetGiftOpenPendingForTests(): void {
  pendingGiftOpen = null;
  requestSeq = 0;
}
