import type { PetId } from '@shared/pets';

/**
 * Humores do pet. Os primeiros vêm das telas (Início, Treino, avisos); `sad` e `bliss`
 * vêm do estado do pet (dias parados, tocando); os outros são expressões que o pet
 * faz sozinho de vez em quando (ver `PET_IDLE_EXPRESSIONS`).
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
  | 'dizzy'
  | 'sad'
  | 'bliss';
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
  companheiro: ['love', 'laugh', 'wink'],
  tech: ['surprised', 'angry', 'love'],
  zen: ['bliss', 'proud', 'love'],
  bolha: ['surprised', 'laugh', 'shy'],
  aventureiro: ['proud', 'surprised', 'laugh'],
  vasinho: ['shy', 'love', 'yawn'],
  luminho: ['love', 'surprised', 'bliss'],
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
  violinista: ['proud', 'bliss', 'wink'],
};

/** Como cada pet reage ao toque (sorteia uma por vez). */
export const PET_TAP_MOODS: Record<PetId, BrotoMood[]> = {
  classico: ['laugh', 'surprised'],
  companheiro: ['love', 'laugh'],
  tech: ['surprised', 'wink'],
  zen: ['bliss', 'shy'],
  bolha: ['surprised', 'laugh'],
  aventureiro: ['proud', 'laugh'],
  vasinho: ['shy', 'love'],
  luminho: ['love', 'laugh'],
  neko: ['angry', 'love'],
  passaro: ['surprised', 'laugh'],
  cogumelo: ['shy', 'laugh'],
  espirito: ['surprised', 'laugh'],
  lutador: ['angry', 'proud'],
  sonolento: ['yawn', 'surprised'],
  preguica: ['shy', 'yawn'],
  estressado: ['dizzy', 'surprised'],
  introvertido: ['shy', 'love'],
  anime: ['proud', 'angry'],
  pixelado: ['surprised', 'laugh'],
  violinista: ['proud', 'wink'],
};

/**
 * Pets pagos com dinheiro: ganham a animação assinatura (em marcos e a cada três toques)
 * e um idle raro. É o que faz a compra valer na hora.
 */
export const PREMIUM_PETS: ReadonlySet<PetId> = new Set<PetId>(['violinista', 'luminho', 'espirito']);

export function isPremiumPet(pet: PetId): boolean {
  return PREMIUM_PETS.has(pet);
}

/**
 * Personalidade no movimento: ritmo da respiração (s), quanto sobe (px de 120) e o jeito
 * (`float` flutua, `bounce` saltita, `steps` é robótico, `jitter` treme).
 */
export interface PetMotion {
  breathe: number;
  lift: number;
  style?: 'float' | 'bounce' | 'steps' | 'jitter' | 'sway';
}

export const PET_MOTION: Record<PetId, PetMotion> = {
  classico: { breathe: 3.4, lift: 2 },
  companheiro: { breathe: 2.6, lift: 2.4, style: 'bounce' },
  tech: { breathe: 2.8, lift: 2, style: 'steps' },
  zen: { breathe: 5.2, lift: 5, style: 'float' },
  bolha: { breathe: 3.8, lift: 1.4 },
  aventureiro: { breathe: 3.2, lift: 2 },
  vasinho: { breathe: 4, lift: 1.6 },
  luminho: { breathe: 3.6, lift: 4, style: 'float' },
  neko: { breathe: 3.6, lift: 1.8 },
  passaro: { breathe: 2.4, lift: 2.6 },
  cogumelo: { breathe: 3.8, lift: 1.6 },
  espirito: { breathe: 4.4, lift: 6, style: 'float' },
  lutador: { breathe: 0.9, lift: 2.2, style: 'bounce' },
  sonolento: { breathe: 4.8, lift: 1.4 },
  preguica: { breathe: 6, lift: 1.4, style: 'sway' },
  estressado: { breathe: 2.2, lift: 1.4, style: 'jitter' },
  introvertido: { breathe: 4, lift: 1.4 },
  anime: { breathe: 2.6, lift: 2.4 },
  pixelado: { breathe: 1.6, lift: 4, style: 'steps' },
  violinista: { breathe: 3.6, lift: 1.6, style: 'sway' },
};
