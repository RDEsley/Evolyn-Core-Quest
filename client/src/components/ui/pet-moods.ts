import type { PetId } from '@shared/pets';

/**
 * Humores do pet. Os seis primeiros vêm das telas (Início, Treino, avisos);
 * os outros são expressões que o pet faz sozinho de vez em quando (ver `PET_IDLE_EXPRESSIONS`).
 */
export type BrotoMood =
  | 'happy'
  | 'wink'
  | 'party'
  | 'sleepy'
  | 'worried'
  | 'yawn'
  | 'angry'
  | 'surprised'
  | 'love'
  | 'laugh'
  | 'shy'
  | 'proud'
  | 'dizzy';
export type PetAccessory = 'dumbbell' | 'agenda' | 'cutlery' | 'none';

/** Cena em que o pet aparece: define o que ele segura, como se move e os efeitos dos pets raros. */
export type PetScene = 'routine' | 'training' | 'nutrition';

export const SCENE_ACCESSORY: Record<PetScene, PetAccessory> = {
  routine: 'agenda',
  training: 'dumbbell',
  nutrition: 'cutlery',
};

/** Expressões de cada pet além de piscar: tocam sozinhas, uma por vez, quando o pet está feliz. */
export const PET_IDLE_EXPRESSIONS: Record<PetId, BrotoMood[]> = {
  classico: ['surprised', 'laugh', 'love'],
  companheiro: ['love', 'laugh', 'yawn'],
  tech: ['surprised', 'angry', 'love'],
  zen: ['yawn', 'proud', 'love'],
  bolha: ['surprised', 'laugh', 'shy'],
  aventureiro: ['proud', 'surprised', 'laugh'],
  vasinho: ['shy', 'love', 'yawn'],
  luminho: ['love', 'surprised', 'laugh'],
  neko: ['yawn', 'angry', 'love'],
  passaro: ['surprised', 'laugh', 'yawn'],
  cogumelo: ['shy', 'yawn', 'surprised'],
  espirito: ['surprised', 'laugh', 'shy'],
  lutador: ['angry', 'proud', 'laugh'],
  sonolento: ['yawn', 'surprised', 'love'],
  preguica: ['yawn', 'shy', 'laugh'],
  estressado: ['angry', 'surprised', 'dizzy'],
  introvertido: ['shy', 'surprised', 'love'],
  anime: ['angry', 'proud', 'surprised'],
  pixelado: ['surprised', 'laugh', 'angry'],
  violinista: ['proud', 'love', 'laugh'],
};
