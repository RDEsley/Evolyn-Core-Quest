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
  'banana comum': '🍌',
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
  'mamao formosa': '🥭',
  'cenoura crua': '🥕',
  cenoura: '🥕',
  legumes: '🥕',
  legume: '🥕',
  'brocolis cozido': '🥦',
  brocolis: '🥦',
  alface: '🥬',
  'espinafre refogado': '🥬',
  'couve refogada': '🥬',
  'salada de frutas': '🥗',
  salada: '🥬',
  tomate: '🍅',
  'cuscuz de milho cozido': '🌽',
  'cuscuz com ovo': '🌽',
  cuscuz: '🌽',
  milho: '🌽',
  'batata cozida': '🥔',
  batata: '🥔',
  'batata-doce cozida': '🍠',
  'batata doce cozida': '🍠',
  'batata-doce': '🍠',
  'batata doce': '🍠',
  'mandioca cozida': '🥔',
  'arroz branco cozido': '🍚',
  'arroz integral cozido': '🍚',
  'arroz parboilizado cozido': '🍚',
  arroz: '🍚',
  'feijao carioca cozido': '🫘',
  'feijao preto cozido': '🫘',
  feijao: '🫘',
  'lentilha cozida': '🫘',
  'grao-de-bico cozido': '🫘',
  quinoa: '🌾',
  tofu: '🧈',
  hummus: '🫘',
  'macarrao cozido': '🍝',
  macarrao: '🍝',
  massas: '🍝',
  massa: '🍝',
  'pao frances': '🍞',
  'pao integral': '🍞',
  'pao de forma integral': '🍞',
  pao: '🍞',
  'ovo cozido': '🥚',
  'ovos mexidos': '🍳',
  'omelete simples 2 ovos': '🍳',
  ovo: '🥚',
  'frango grelhado': '🍗',
  frango: '🍗',
  'peito de peru': '🦃',
  'carne bovina magra grelhada': '🥩',
  'carne moida magra cozida': '🥩',
  'carne moida': '🥩',
  carne: '🥩',
  'peixe grelhado tilapia': '🐟',
  peixe: '🐟',
  'atum em agua lata escorrida': '🐟',
  atum: '🐟',
  'queijo minas frescal': '🧀',
  'queijo mussarela': '🧀',
  'queijo cottage': '🧀',
  cottage: '🧀',
  'requeijao light': '🧀',
  queijo: '🧀',
  'leite integral': '🥛',
  'leite desnatado': '🥛',
  'leite em po integral': '🥛',
  leite: '🥛',
  'iogurte natural': '🥣',
  'iogurte grego natural': '🥣',
  'iogurte com frutas': '🥣',
  'iogurte com granola e banana': '🥣',
  iogurte: '🥣',
  'aveia em flocos': '🥣',
  'mingau de aveia': '🥣',
  'overnight oats': '🥣',
  overnight: '🥣',
  aveia: '🥣',
  granola: '🥣',
  cereal: '🥣',
  'pasta de amendoim': '🥜',
  'amendoim torrado': '🥜',
  'castanha de caju torrada': '🥜',
  'castanha do para': '🥜',
  castanhas: '🥜',
  amendoim: '🥜',
  castanha: '🥜',
  gergelim: '🌱',
  'whey protein scoop medio': '🥤',
  whey: '🥤',
  vitamina: '🥤',
  'vitamina de banana com leite': '🥤',
  smoothie: '🥤',
  shake: '🥤',
  bebida: '🥤',
  sobremesa: '🍮',
  'tapioca goma hidratada': '🫓',
  'tapioca com ovo': '🫓',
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
  'pao com ovo': '🍳',
  'sanduiche natural de frango': '🥪',
  sanduiche: '🥪',
  wrap: '🌯',
  'wrap de frango e salada': '🌯',
  'sopa de legumes': '🍲',
  sopa: '🍲',
  mingau: '🥣',
  fruta: '🍎',
  frutas: '🍎',
};

/** Tokens ordenados do mais específico (mais longo) ao mais curto. */
const TOKEN_RULES: ReadonlyArray<{ token: string; emoji: string }> = Object.entries(
  FOOD_EMOJI_BY_FOLD,
)
  .map(([token, emoji]) => ({ token, emoji }))
  .sort((a, b) => b.token.length - a.token.length);

/** Fallbacks por categoria quando nenhum token específico casou. */
const CATEGORY_TOKEN_RULES: ReadonlyArray<{ token: string; emoji: string }> = [
  { token: 'sobremesa', emoji: '🍮' },
  { token: 'massas', emoji: '🍝' },
  { token: 'massa', emoji: '🍝' },
  { token: 'macarrao', emoji: '🍝' },
  { token: 'bebidas', emoji: '🥤' },
  { token: 'bebida', emoji: '🥤' },
  { token: 'cereais', emoji: '🥣' },
  { token: 'cereal', emoji: '🥣' },
  { token: 'saladas', emoji: '🥬' },
  { token: 'salada', emoji: '🥬' },
  { token: 'frutas', emoji: '🍎' },
  { token: 'fruta', emoji: '🍎' },
];

function matchTokenRules(
  fold: string,
  rules: ReadonlyArray<{ token: string; emoji: string }>,
): string | null {
  for (const rule of rules) {
    if (rule.token.length < 3) continue;
    if (fold === rule.token || fold.includes(rule.token)) return rule.emoji;
  }
  return null;
}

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

  const specific = matchTokenRules(fold, TOKEN_RULES);
  if (specific) return specific;

  const category = matchTokenRules(fold, CATEGORY_TOKEN_RULES);
  if (category) return category;

  return FOOD_EMOJI_FALLBACK;
}
