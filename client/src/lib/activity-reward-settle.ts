import {
  ACTIVITY_META_ORB_EVENT,
  ACTIVITY_META_ORB_LANDED_EVENT,
  XP_EARNED_EVENT,
  XP_ORB_LANDED_EVENT,
  type ActivityMetaOrbDetail,
  type XpEarnedDetail,
  type XpOrbLandedDetail,
} from './xp-orbs';

/** Timeout de segurança — acima do voo XP (~0.72s+stagger) + meta (~1.07s). */
export const ACTIVITY_REWARD_SETTLE_SAFETY_MS = 3200;
export const ACTIVITY_REWARD_SETTLE_REDUCED_MS = 160;

export interface WaitActivityRewardFlightsOptions {
  reduceMotion?: boolean;
  safetyMs?: number;
  signal?: AbortSignal;
}

/**
 * Resolve quando os pousos relevantes (XP navbar + pontos da Meta) terminaram,
 * ou no timeout de segurança — para nunca prender o lock de completion.
 *
 * Deve ser armado ANTES de `onComplete` / emits de reward para não perder eventos.
 */
export function waitActivityRewardFlights(
  options: WaitActivityRewardFlightsOptions = {},
): Promise<void> {
  const reduceMotion = Boolean(options.reduceMotion);
  const safetyMs =
    options.safetyMs ??
    (reduceMotion ? ACTIVITY_REWARD_SETTLE_REDUCED_MS : ACTIVITY_REWARD_SETTLE_SAFETY_MS);

  return new Promise((resolve) => {
    let settled = false;
    let expectXp: number | null = null;
    let landedXp = 0;
    let expectMeta = false;
    let metaLanded = false;
    /** Após a janela de arm, se nenhum flight foi emitido, libera (ex.: falha silenciosa). */
    let sawAnyFlight = false;

    const finish = () => {
      if (settled) return;
      settled = true;
      clearTimeout(safetyTimer);
      window.removeEventListener(XP_EARNED_EVENT, onXpEarned);
      window.removeEventListener(XP_ORB_LANDED_EVENT, onXpLanded);
      window.removeEventListener(ACTIVITY_META_ORB_EVENT, onMetaOrb);
      window.removeEventListener(ACTIVITY_META_ORB_LANDED_EVENT, onMetaLanded);
      options.signal?.removeEventListener('abort', onAbort);
      resolve();
    };

    const tryFinish = () => {
      if (!sawAnyFlight) return;
      const xpDone = expectXp == null || landedXp >= expectXp;
      const metaDone = !expectMeta || metaLanded;
      if (xpDone && metaDone) finish();
    };

    const onXpEarned = (event: Event) => {
      const detail = (event as CustomEvent<XpEarnedDetail>).detail;
      const amount = detail?.amount ?? 0;
      if (amount <= 0) return;
      sawAnyFlight = true;
      expectXp = (expectXp ?? 0) + amount;
      tryFinish();
    };

    const onXpLanded = (event: Event) => {
      const amount = (event as CustomEvent<XpOrbLandedDetail>).detail?.amount ?? 0;
      if (amount <= 0) return;
      landedXp += amount;
      tryFinish();
    };

    const onMetaOrb = (event: Event) => {
      const detail = (event as CustomEvent<ActivityMetaOrbDetail>).detail;
      if (!detail) return;
      sawAnyFlight = true;
      expectMeta = true;
      tryFinish();
    };

    const onMetaLanded = () => {
      metaLanded = true;
      tryFinish();
    };

    const onAbort = () => finish();

    window.addEventListener(XP_EARNED_EVENT, onXpEarned);
    window.addEventListener(XP_ORB_LANDED_EVENT, onXpLanded);
    window.addEventListener(ACTIVITY_META_ORB_EVENT, onMetaOrb);
    window.addEventListener(ACTIVITY_META_ORB_LANDED_EVENT, onMetaLanded);
    options.signal?.addEventListener('abort', onAbort, { once: true });

    const safetyTimer = setTimeout(finish, safetyMs);
  });
}
