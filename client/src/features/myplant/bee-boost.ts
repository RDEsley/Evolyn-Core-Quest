const BOOST_KEY = 'evolyn:myplant-bee-boost';
const BOOST_MS = 5 * 60 * 1000;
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
  const next = { dayKey: todayKey(), freeUsed: true, boostUntil: now + BOOST_MS };
  writeState(next);
  return { status: 'activated', remainingMs: BOOST_MS, usedAd: false };
}

/** Após “assistir anúncio” (stub), libera outro boost no mesmo dia. */
export function activateBeeBoostFromAd(now = Date.now()): BeeBoostActivation {
  const remaining = getBeeBoostRemainingMs(now);
  if (remaining > 0) return { status: 'already_active', remainingMs: remaining };
  const next = { dayKey: todayKey(), freeUsed: true, boostUntil: now + BOOST_MS };
  writeState(next);
  return { status: 'activated', remainingMs: BOOST_MS, usedAd: true };
}
