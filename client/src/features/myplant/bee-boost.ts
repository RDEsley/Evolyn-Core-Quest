const BOOST_KEY = 'evolyn:myplant-bee-boost';
const BUTTERFLY_KEY = 'evolyn:myplant-butterfly';
export const BEE_BOOST_DURATION_MS = 5 * 60 * 1000;
export const BUTTERFLY_CHECK_MS = 15 * 60 * 60 * 1000;
export const BEE_BOOST_CHANGED_EVENT = 'evolyn:myplant-bee-boost-changed';
export const BEE_BOOST_MULTIPLIER = 1.5;

type BeeBoostState = {
  dayKey: string;
  freeUsed: boolean;
  boostUntil: number;
};

function todayKey(timeZone = 'America/Sao_Paulo'): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function readState(): BeeBoostState {
  try {
    const raw = JSON.parse(localStorage.getItem(BOOST_KEY) ?? 'null') as Partial<BeeBoostState> | null;
    const dayKey = todayKey();
    if (!raw || raw.dayKey !== dayKey) {
      return { dayKey, freeUsed: false, boostUntil: 0 };
    }
    return {
      dayKey,
      freeUsed: Boolean(raw.freeUsed),
      boostUntil: Number(raw.boostUntil) || 0,
    };
  } catch {
    return { dayKey: todayKey(), freeUsed: false, boostUntil: 0 };
  }
}

function writeState(state: BeeBoostState) {
  localStorage.setItem(BOOST_KEY, JSON.stringify(state));
  window.dispatchEvent(new Event(BEE_BOOST_CHANGED_EVENT));
}

type ButterflyState = { nextCheckAt: number; available: boolean };

function readButterflyState(): ButterflyState {
  try {
    const raw = JSON.parse(localStorage.getItem(BUTTERFLY_KEY) ?? 'null') as Partial<ButterflyState> | null;
    return {
      nextCheckAt: Number(raw?.nextCheckAt) || 0,
      available: raw?.available === true,
    };
  } catch {
    return { nextCheckAt: 0, available: false };
  }
}

function writeButterflyState(state: ButterflyState): void {
  localStorage.setItem(BUTTERFLY_KEY, JSON.stringify(state));
}

export function getButterflyOpportunity(
  now = Date.now(),
  roll: () => number = Math.random,
): ButterflyState {
  const current = readButterflyState();
  if (current.available) return current;
  if (current.nextCheckAt === 0) {
    const scheduled = { available: false, nextCheckAt: now + BUTTERFLY_CHECK_MS };
    writeButterflyState(scheduled);
    return scheduled;
  }
  if (now < current.nextCheckAt) return current;
  const available = roll() < 0.1;
  const next = {
    available,
    nextCheckAt: available ? current.nextCheckAt : now + BUTTERFLY_CHECK_MS,
  };
  writeButterflyState(next);
  return next;
}

export function claimButterflyBoost(now = Date.now()): { remainingMs: number } | null {
  const butterfly = readButterflyState();
  if (!butterfly.available) return null;
  const boost = readState();
  const boostUntil = Math.max(now, boost.boostUntil) + BEE_BOOST_DURATION_MS;
  writeState({ ...boost, boostUntil });
  writeButterflyState({ available: false, nextCheckAt: now + BUTTERFLY_CHECK_MS });
  return { remainingMs: boostUntil - now };
}

export function getBeeBoostRemainingMs(now = Date.now()): number {
  const state = readState();
  return Math.max(0, state.boostUntil - now);
}

export function isBeeBoostActive(now = Date.now()): boolean {
  return getBeeBoostRemainingMs(now) > 0;
}

export function hasUsedFreeBeeBoostToday(): boolean {
  return readState().freeUsed;
}

export type BeeBoostActivation =
  | { status: 'activated'; remainingMs: number; usedAd: boolean }
  | { status: 'already_active'; remainingMs: number }
  | { status: 'needs_ad' };

/** Ativa o boost gratuito do dia. Se já usou, retorna needs_ad. */
export function tryActivateFreeBeeBoost(now = Date.now()): BeeBoostActivation {
  const remaining = getBeeBoostRemainingMs(now);
  if (remaining > 0) return { status: 'already_active', remainingMs: remaining };
  const state = readState();
  if (state.freeUsed) return { status: 'needs_ad' };
  const next = { dayKey: todayKey(), freeUsed: true, boostUntil: now + BEE_BOOST_DURATION_MS };
  writeState(next);
  return { status: 'activated', remainingMs: BEE_BOOST_DURATION_MS, usedAd: false };
}

/** Após “assistir anúncio” (stub), libera outro boost no mesmo dia. */
export function activateBeeBoostFromAd(now = Date.now()): BeeBoostActivation {
  const remaining = getBeeBoostRemainingMs(now);
  if (remaining > 0) return { status: 'already_active', remainingMs: remaining };
  const next = { dayKey: todayKey(), freeUsed: true, boostUntil: now + BEE_BOOST_DURATION_MS };
  writeState(next);
  return { status: 'activated', remainingMs: BEE_BOOST_DURATION_MS, usedAd: true };
}
