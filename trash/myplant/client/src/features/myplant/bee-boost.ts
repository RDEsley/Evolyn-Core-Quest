import { MYPLANT_FREE_BOOST_MULTIPLIER, MYPLANT_FREE_BOOST_SECONDS } from '@shared/myplant';

export const BEE_BOOST_DURATION_MS = MYPLANT_FREE_BOOST_SECONDS * 1000;
export const BUTTERFLY_BOOST_DURATION_MS = 5 * 60 * 1000;
export const BUTTERFLY_CHECK_MS = 15 * 60 * 60 * 1000;
export const BEE_BOOST_CHANGED_EVENT = 'evolyn:myplant-bee-boost-changed';
export const BEE_BOOST_MULTIPLIER = MYPLANT_FREE_BOOST_MULTIPLIER;

/** Boosts are owned by the API. This helper only derives presentation state. */
export function getBeeBoostRemainingMs(boostUntil: string | number | null | undefined, now = Date.now()): number {
  const timestamp = typeof boostUntil === 'string' ? Date.parse(boostUntil) : Number(boostUntil) || 0;
  return Math.max(0, timestamp - now);
}

export function isBeeBoostActive(boostUntil: string | number | null | undefined, now = Date.now()): boolean {
  return getBeeBoostRemainingMs(boostUntil, now) > 0;
}

export function stepBeeRevealProgress(
  progress: number,
  boostActive: boolean,
  deltaSeconds: number,
  animated: boolean,
): number {
  const target = boostActive ? 1 : 0;
  if (!animated) return target;
  return progress + (target - progress) * Math.max(0, Math.min(1, deltaSeconds * 5));
}

export function isBeeActorVisible(revealProgress: number): boolean {
  return revealProgress > 0.01;
}

export function clearLegacyLocalBoostState(): void {
  try {
    localStorage.removeItem('evolyn:myplant-bee-boost');
    localStorage.removeItem('evolyn:myplant-butterfly');
  } catch {
    // Storage may be unavailable in private browsing; server state remains authoritative.
  }
}
