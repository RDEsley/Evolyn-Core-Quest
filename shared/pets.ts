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
  'lutador',
  'sonolento',
  'preguica',
  'estressado',
  'introvertido',
  'anime',
  'pixelado',
  'violinista',
] as const;

export type PetId = (typeof PET_IDS)[number];

export const DEFAULT_PET_ID: PetId = 'classico';

export type PetRarity = 'comum' | 'raro' | 'epico' | 'lendario' | 'mitico' | 'secreto';

export type PetUnlock =
  | { tipo: 'gratis' }
  | { tipo: 'folhas'; preco: number }
  | { tipo: 'douradas'; preco: number }
  | { tipo: 'conquista'; conquista_id: string }
  /** Só com dinheiro de verdade; `caixa` = também pode sair nos presentes das metas. */
  | { tipo: 'dinheiro'; price_cents: number; caixa?: boolean };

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
  { id: 'aventureiro', nome: 'Aventureiro', descricao: 'Chapéu de explorador e 4 semanas seguidas no currículo.', raridade: 'epico', unlock: { tipo: 'conquista', conquista_id: 'streak_7' } },
  { id: 'introvertido', nome: 'Introvertido', descricao: 'Moletom, óculos e foco total. Fala pouco, faz muito.', raridade: 'raro', unlock: { tipo: 'folhas', preco: 1800 } },
  { id: 'sonolento', nome: 'Sonolento', descricao: 'Touca de dormir e travesseiro sempre por perto. Mas não falta um dia.', raridade: 'raro', unlock: { tipo: 'folhas', preco: 2500 } },
  { id: 'preguica', nome: 'Preguiça', descricao: 'Fantasia de bicho-preguiça: devagar, mas sempre chega.', raridade: 'raro', unlock: { tipo: 'folhas', preco: 2500 } },
  { id: 'lutador', nome: 'Lutador', descricao: 'Faixa na testa, luvas nas mãos e cara de quem não desiste.', raridade: 'epico', unlock: { tipo: 'folhas', preco: 4000 } },
  { id: 'estressado', nome: 'Estressado', descricao: 'Notebook, papéis voando e um prazo para ontem. Respira!', raridade: 'epico', unlock: { tipo: 'folhas', preco: 4500 } },
  { id: 'anime', nome: 'Anime', descricao: 'Cabelo espetado, bandana ninja e katana nas costas.', raridade: 'lendario', unlock: { tipo: 'douradas', preco: 40 } },
  { id: 'pixelado', nome: 'Pixelado', descricao: 'Direto de um jogo de 8 bits, pixel por pixel.', raridade: 'lendario', unlock: { tipo: 'douradas', preco: 50 } },
  { id: 'luminho', nome: 'Luminho', descricao: 'Brilha no escuro e ilumina qualquer semana.', raridade: 'lendario', unlock: { tipo: 'dinheiro', price_cents: 1990 } },
  { id: 'espirito', nome: 'Espírito Evolyn', descricao: 'A essência da evolução, raro de se ver.', raridade: 'mitico', unlock: { tipo: 'dinheiro', price_cents: 1990 } },
  { id: 'violinista', nome: 'Violinista', descricao: 'Terno, gravata-borboleta e um violino afinado. Quase ninguém tem.', raridade: 'secreto', unlock: { tipo: 'dinheiro', price_cents: 3900, caixa: true } },
];

/** Pet secreto que pode sair nos presentes das metas (0,001%). */
export const LOOT_SECRET_PET_ID: PetId = 'violinista';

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

/**
 * Pet que a conta mostra em qualquer lugar (app, perfil público, convite, avisos):
 * o escolhido, se ainda for dela; senão o padrão. Nunca exibe pet que a conta não tem.
 */
export function equippedPetId(input: {
  pet_equipado?: unknown;
  desbloqueados?: readonly string[] | null;
  conquistas?: readonly string[] | null;
}): PetId {
  const chosen = resolvePetId(input.pet_equipado);
  return ownedPetIds(input).has(chosen) ? chosen : DEFAULT_PET_ID;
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
  secreto: 'Secreto',
};

/** Como o pet está por causa da atividade da pessoa: bem, triste ou cansado. */
export type PetCondition = 'ok' | 'sad' | 'tired';

/** Dias inteiros sem atividade (antes de hoje) para o pet ficar triste e, depois, cansado. */
export const PET_SAD_AFTER_DAYS = 2;
export const PET_TIRED_AFTER_DAYS = 5;

function dayNumber(dayKey: string): number {
  const [y, m, d] = dayKey.slice(0, 10).split('-').map(Number);
  return Math.floor(Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1) / 86_400_000);
}

/** Dias inteiros sem atividade entre o último dia ativo e hoje (hoje ainda não conta). */
export function missedActiveDays(today: string, lastActiveDay: string | null | undefined): number {
  if (!lastActiveDay) return 0;
  return Math.max(0, dayNumber(today) - dayNumber(lastActiveDay) - 1);
}

export function petConditionFor(today: string, lastActiveDay: string | null | undefined): PetCondition {
  const missed = missedActiveDays(today, lastActiveDay);
  if (missed >= PET_TIRED_AFTER_DAYS) return 'tired';
  if (missed >= PET_SAD_AFTER_DAYS) return 'sad';
  return 'ok';
}
