/**
 * Identidade visual de alimentos via emoji Unicode.
 * `name` permanece limpo — emoji é campo/resolver separado.
 */

import { foldFoodName } from './macros.js';

export const FOOD_EMOJI_FALLBACK = '🍽️';

/** Mapa name_fold (ou token forte) → emoji. Tokens longos primeiro na resolução por substring. */
export const FOOD_EMOJI_BY_FOLD: Readonly<Record<string, string>> = {
  melancia: '🍉',
  'banana prata': '🍌',
  banana: '🍌',
  maca: '🍎',
  laranja: '🍊',
  'suco de laranja natural': '🧃',
  'suco de uva integral': '🧃',
  uva: '🍇',
  morango: '🍓',
  manga: '🥭',
  abacate: '🥑',
  'mamao papaia': '🥭',
  'cenoura crua': '🥕',
  cenoura: '🥕',
  'brocolis cozido': '🥦',
  brocolis: '🥦',
  alface: '🥬',
  'espinafre refogado': '🥬',
  'couve refogada': '🥬',
  tomate: '🍅',
  'cuscuz de milho cozido': '🌽',
  cuscuz: '🌽',
  milho: '🌽',
  'batata cozida': '🥔',
  batata: '🥔',
  'batata-doce cozida': '🍠',
  'batata-doce': '🍠',
  'mandioca cozida': '🥔',
  'arroz branco cozido': '🍚',
  'arroz integral cozido': '🍚',
  arroz: '🍚',
  'feijao carioca cozido': '🫘',
  feijao: '🫘',
  'lentilha cozida': '🫘',
  'grao-de-bico cozido': '🫘',
  'macarrao cozido': '🍝',
  macarrao: '🍝',
  'pao frances': '🍞',
  'pao integral': '🍞',
  'pao de forma integral': '🍞',
  pao: '🍞',
  'ovo cozido': '🥚',
  ovo: '🥚',
  'frango grelhado': '🍗',
  frango: '🍗',
  'peito de peru': '🦃',
  'carne bovina magra grelhada': '🥩',
  carne: '🥩',
  'peixe grelhado tilapia': '🐟',
  peixe: '🐟',
  'atum em agua lata escorrida': '🐟',
  'queijo minas frescal': '🧀',
  'queijo mussarela': '🧀',
  'queijo cottage': '🧀',
  'requeijao light': '🧀',
  queijo: '🧀',
  'leite integral': '🥛',
  'leite desnatado': '🥛',
  'leite em po integral': '🥛',
  leite: '🥛',
  'iogurte natural': '🥣',
  'iogurte grego natural': '🥣',
  iogurte: '🥣',
  'aveia em flocos': '🥣',
  aveia: '🥣',
  granola: '🥣',
  'pasta de amendoim': '🥜',
  'amendoim torrado': '🥜',
  'castanha de caju torrada': '🥜',
  amendoim: '🥜',
  castanha: '🥜',
  gergelim: '🌱',
  'whey protein scoop medio': '🥤',
  whey: '🥤',
  vitamina: '🥤',
  shake: '🥤',
  'tapioca goma hidratada': '🫓',
  tapioca: '🫓',
  'cafe preto sem acucar': '☕',
  cafe: '☕',
  'azeite de oliva': '🫒',
  azeite: '🫒',
  'chocolate 70%': '🍫',
  chocolate: '🍫',
  mel: '🍯',
  'beterraba cozida': '🟣',
  acai: '🫐',
  goiaba: '🟢',
  maracuja: '🟡',
  pitaya: '🐉',
  caju: '🥜',
  acerola: '🍒',
  jabuticaba: '🟣',
  abacaxi: '🍍',
  mexerica: '🍊',
  tangerina: '🍊',
  pera: '🍐',
  kiwi: '🥝',
  melao: '🍈',
  coco: '🥥',
  omelete: '🍳',
  sanduiche: '🥪',
  wrap: '🌯',
  sopa: '🍲',
  mingau: '🥣',
};

/** Tokens ordenados do mais específico (mais longo) ao mais curto. */
const TOKEN_RULES: ReadonlyArray<{ token: string; emoji: string }> = Object.entries(
  FOOD_EMOJI_BY_FOLD,
)
  .map(([token, emoji]) => ({ token, emoji }))
  .sort((a, b) => b.token.length - a.token.length);

export function resolveFoodEmoji(input: {
  emoji?: string | null;
  name?: string | null;
  name_fold?: string | null;
}): string {
  const stored = typeof input.emoji === 'string' ? input.emoji.trim() : '';
  if (stored) return stored;

  const fold =
    (input.name_fold && input.name_fold.trim()) ||
    (input.name ? foldFoodName(input.name) : '');
  if (!fold) return FOOD_EMOJI_FALLBACK;

  const exact = FOOD_EMOJI_BY_FOLD[fold];
  if (exact) return exact;

  for (const rule of TOKEN_RULES) {
    // Evita match em substrings curtas demais (ex.: "pa" dentro de palavra).
    if (rule.token.length < 3) continue;
    if (fold === rule.token || fold.includes(rule.token)) return rule.emoji;
  }

  return FOOD_EMOJI_FALLBACK;
}
