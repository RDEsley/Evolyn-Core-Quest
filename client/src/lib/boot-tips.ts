import {
  advanceBootPhraseState,
  createInitialBootPhraseState,
  reshuffleBootPhrasesAvoidingRepeat,
  shuffleBootPhrases,
} from './app-boot-phrases';

/** Curiosidades do boot — linguagem simples, sem claims médicos. */
export const BOOT_TIPS = [
  'Dica: constância vale mais do que perfeição',
  'Você sabia? Pequenos hábitos ficam mais fáceis quando viram rotina',
  'Dica: beber água ao longo do dia é melhor do que tentar compensar tudo de uma vez',
  'Seu MyPlant cresce junto com a sua hidratação',
  'Folhas podem ser usadas para desbloqueios e recompensas no Evolyn',
  'Uma sequência começa com apenas um dia concluído',
  'Descansar também faz parte da evolução',
  'Metas menores e consistentes costumam ser mais fáceis de manter',
  'O Evolyn registra seu progresso para mostrar a evolução ao longo do tempo',
  'Completar atividades ajuda a construir seus Dias Ativos',
  'Sua evolução não precisa acontecer toda de uma vez',
  'O melhor treino é aquele que você consegue manter com consistência',
] as const;

export const BOOT_TIPS_HALLOWEEN = [
  'Até no Halloween a evolução continua',
  'Seu MyPlant também merece uma noite tranquila',
  'Um hábito por vez. Sem sustos',
] as const;

export const BOOT_TIP_ROTATE_MS = 4500;

export function createBootTipPool(halloween: boolean): readonly string[] {
  if (!halloween) return BOOT_TIPS;
  return [...BOOT_TIPS_HALLOWEEN, ...BOOT_TIPS];
}

export function createInitialBootTipState(halloween: boolean): { order: string[]; index: number } {
  const pool = createBootTipPool(halloween);
  const order = shuffleBootPhrases(pool);
  const index = Math.floor(Math.random() * order.length);
  return { order, index };
}

export function advanceBootTipState(
  order: readonly string[],
  index: number,
  halloween: boolean,
): { order: string[]; index: number } {
  const pool = createBootTipPool(halloween);
  const nextIndex = index + 1;
  if (nextIndex < order.length) {
    return { order: [...order], index: nextIndex };
  }
  const last = order[index] ?? order[order.length - 1];
  return {
    order: reshuffleBootPhrasesAvoidingRepeat(pool, last),
    index: 0,
  };
}

export function randomBootTip(halloween: boolean): string {
  const pool = createBootTipPool(halloween);
  return pool[Math.floor(Math.random() * pool.length)] ?? pool[0];
}

/** Reexport helpers legados usados por testes de shuffle. */
export {
  advanceBootPhraseState,
  createInitialBootPhraseState,
  reshuffleBootPhrasesAvoidingRepeat,
  shuffleBootPhrases,
};
