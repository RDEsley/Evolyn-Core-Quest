/**
 * Pets do Evolyn: o assistente que aparece no app inteiro (Início, carregamentos, avisos,
 * tutoriais e compartilhamentos). Cada conta escolhe um; o padrão é o Clássico.
 * Preço e regra de desbloqueio vêm daqui e são conferidos no servidor.
 */

export const PET_IDS = [
  'classico',
  'companheiro',
  'tech',
  'zen',
  'bolha',
  'aventureiro',
  'vasinho',
  'luminho',
  'neko',
  'passaro',
  'cogumelo',
  'espirito',
] as const;

export type PetId = (typeof PET_IDS)[number];

export const DEFAULT_PET_ID: PetId = 'classico';

export type PetRarity = 'comum' | 'raro' | 'epico' | 'lendario' | 'mitico';

export type PetUnlock =
  | { tipo: 'gratis' }
  | { tipo: 'folhas'; preco: number }
  | { tipo: 'douradas'; preco: number }
  | { tipo: 'conquista'; conquista_id: string };

export interface PetDefinition {
  id: PetId;
  nome: string;
  descricao: string;
  raridade: PetRarity;
  unlock: PetUnlock;
}

export const PETS: readonly PetDefinition[] = [
  { id: 'classico', nome: 'Clássico', descricao: 'O Broto de sempre: óculos, gravatinha e muita vontade de ajudar.', raridade: 'comum', unlock: { tipo: 'gratis' } },
  { id: 'companheiro', nome: 'Companheiro', descricao: 'Sorriso fácil e patinhas prontas para a próxima tarefa.', raridade: 'comum', unlock: { tipo: 'gratis' } },
  { id: 'vasinho', nome: 'Vasinho', descricao: 'Cresce bem plantado, um dia de cada vez.', raridade: 'raro', unlock: { tipo: 'folhas', preco: 1500 } },
  { id: 'bolha', nome: 'Bolha', descricao: 'Mora num terrário e mantém tudo sob controle.', raridade: 'raro', unlock: { tipo: 'folhas', preco: 2000 } },
  { id: 'neko', nome: 'Neko-Plant', descricao: 'Meio gato, meio planta, todo fofura.', raridade: 'epico', unlock: { tipo: 'folhas', preco: 3500 } },
  { id: 'cogumelo', nome: 'Cogumelo', descricao: 'Chapéu de bolinhas e calma de floresta.', raridade: 'epico', unlock: { tipo: 'folhas', preco: 3500 } },
  { id: 'tech', nome: 'Tech', descricao: 'Visor brilhante e avisos na hora exata.', raridade: 'lendario', unlock: { tipo: 'folhas', preco: 6000 } },
  { id: 'zen', nome: 'Zen', descricao: 'Respira fundo e segue a rotina. Para quem fecha 25 blocos.', raridade: 'raro', unlock: { tipo: 'conquista', conquista_id: 'atividades_25' } },
  { id: 'passaro', nome: 'Pássaro Verde', descricao: 'Acorda cedo e voa alto. Para quem treina antes das 8h.', raridade: 'epico', unlock: { tipo: 'conquista', conquista_id: 'early_bird' } },
  { id: 'aventureiro', nome: 'Aventureiro', descricao: 'Mochila nas costas e 4 semanas seguidas no currículo.', raridade: 'epico', unlock: { tipo: 'conquista', conquista_id: 'streak_7' } },
  { id: 'luminho', nome: 'Luminho', descricao: 'Brilha no escuro e ilumina qualquer semana.', raridade: 'lendario', unlock: { tipo: 'douradas', preco: 60 } },
  { id: 'espirito', nome: 'Espírito Evolyn', descricao: 'A essência da evolução, raro de se ver.', raridade: 'mitico', unlock: { tipo: 'douradas', preco: 150 } },
];

export const PET_BY_ID: Record<PetId, PetDefinition> = Object.fromEntries(PETS.map((pet) => [pet.id, pet])) as Record<PetId, PetDefinition>;

export function isPetId(value: unknown): value is PetId {
  return typeof value === 'string' && (PET_IDS as readonly string[]).includes(value);
}

export function resolvePetId(value: unknown): PetId {
  return isPetId(value) ? value : DEFAULT_PET_ID;
}

/** Id do item de desbloqueio guardado em `cosmeticos.desbloqueados`. */
export function petUnlockKey(id: PetId): string {
  return `pet_${id}`;
}

/** Pets que a conta tem: grátis, comprados ou ganhos por conquista. */
export function ownedPetIds(input: { desbloqueados?: readonly string[] | null; conquistas?: readonly string[] | null }): Set<PetId> {
  const unlocked = new Set(input.desbloqueados ?? []);
  const conquistas = new Set(input.conquistas ?? []);
  const owned = new Set<PetId>();
  for (const pet of PETS) {
    if (pet.unlock.tipo === 'gratis') owned.add(pet.id);
    else if (pet.unlock.tipo === 'conquista' && conquistas.has(pet.unlock.conquista_id)) owned.add(pet.id);
    else if (unlocked.has(petUnlockKey(pet.id))) owned.add(pet.id);
  }
  return owned;
}

/** Ícone de aviso (web push) e imagem de compartilhamento de cada pet. */
export function petNotificationIcon(id: unknown): string {
  return `/media/pets/${resolvePetId(id)}-192.png`;
}

export function petShareImage(id: unknown): string {
  return `/media/og/pet-${resolvePetId(id)}.jpg`;
}

export const PET_RARITY_LABEL: Record<PetRarity, string> = {
  comum: 'Comum',
  raro: 'Raro',
  epico: 'Épico',
  lendario: 'Lendário',
  mitico: 'Mítico',
};
