export const BOOT_PHRASES = [
  'Plantando a sua evolução.',
  'Pequenos passos criam raízes.',
  'Seu progresso está crescendo.',
  'Preparando o seu próximo passo.',
  'Constância também se cultiva.',
  'Mais um dia para florescer.',
] as const;

/** Fisher–Yates shuffle on a copy (does not mutate the source). */
export function shuffleBootPhrases<T>(items: readonly T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

/** Reshuffle after a full cycle; first item avoids repeating `avoidFirst` when possible. */
export function reshuffleBootPhrasesAvoidingRepeat<T>(
  items: readonly T[],
  avoidFirst: T,
): T[] {
  if (items.length <= 1) return [...items];
  for (let attempt = 0; attempt < 24; attempt++) {
    const next = shuffleBootPhrases(items);
    if (next[0] !== avoidFirst) return next;
  }
  const fallback = shuffleBootPhrases(items);
  const swapIdx = fallback.findIndex((item) => item !== avoidFirst);
  if (swapIdx > 0) {
    const tmp = fallback[0];
    fallback[0] = fallback[swapIdx];
    fallback[swapIdx] = tmp;
  }
  return fallback;
}

export function createInitialBootPhraseState(): {
  order: string[];
  index: number;
} {
  const order = shuffleBootPhrases(BOOT_PHRASES);
  const index = Math.floor(Math.random() * order.length);
  return { order, index };
}

export function advanceBootPhraseState(
  order: readonly string[],
  index: number,
): { order: string[]; index: number } {
  const nextIndex = index + 1;
  if (nextIndex < order.length) {
    return { order: [...order], index: nextIndex };
  }
  const lastPhrase = order[index] ?? order[order.length - 1];
  return {
    order: reshuffleBootPhrasesAvoidingRepeat(BOOT_PHRASES, lastPhrase),
    index: 0,
  };
}

export function randomBootPhrase(): string {
  const idx = Math.floor(Math.random() * BOOT_PHRASES.length);
  return BOOT_PHRASES[idx] ?? BOOT_PHRASES[0];
}
