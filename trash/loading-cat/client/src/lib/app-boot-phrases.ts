export const BOOT_PHRASES = [
  'Seu cérebro trata um hábito repetido como atalho — menos esforço a cada dia',
  'Plantas crescem no escuro das raízes antes de aparecer acima da terra',
  'Dormir bem consolida memória muscular quase tanto quanto o treino',
  'Beber água primeiro pela manhã acorda o metabolismo mais rápido que o café',
  'Constância de 10 minutos vence intensidade ocasional de uma hora',
  'O músculo do core estabiliza até a respiração quando você fica em pé',
  'Um dia ativo planta a sequência — o streak é só a memória disso',
  'Proteína no café da manhã reduz a fome até o almoço com mais eficiência',
  'Alongar após o treino melhora amplitude, não só “relaxa” o corpo',
  'Folhas fazem fotossíntese; você faz progresso — ambos precisam de ritmo',
  'Trocar o celular por 5 minutos de movimento já muda o humor do cérebro',
  'Missões diárias existem para caber na vida real, não para te atrapalhar',
  'O intestino e o humor conversam: fibra e rotina ajudam os dois',
  'Recorde pessoal começa com “mais um” — não com perfeição',
  'Plantar evolução é repetir o básico até ele parecer natural',
  'Mesmo em dias curtos, uma ação válida mantém a raiz viva',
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
