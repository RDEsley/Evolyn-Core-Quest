/**
 * Extrator MVP de planos alimentares em texto (PDF selecionável / TXT).
 * Sem OCR — PDFs escaneados retornam flag scanned.
 */

import { foldText } from '../utils/text-fold.js';
import { MEAL_TYPE_LABELS, type MealType } from './types.js';

export interface ImportedMealItem {
  raw_line: string;
  food_query: string;
  quantity: number | null;
  unit: string | null;
  matched_food_name: string | null;
  status: 'matched' | 'unmatched';
}

export interface ImportedMealBlock {
  meal_type: MealType;
  label: string;
  time: string | null;
  items: ImportedMealItem[];
}

export interface ParsedNutritionPlan {
  source: 'pdf' | 'txt' | 'text';
  scanned: boolean;
  message: string | null;
  meals: ImportedMealBlock[];
  raw_excerpt: string;
}

const MEAL_PATTERNS: Array<{ meal_type: MealType; re: RegExp }> = [
  { meal_type: 'breakfast', re: /(caf[eé]\s*da\s*manh[aã]|desayuno|breakfast)/i },
  { meal_type: 'lunch', re: /(almo[cç]o|lunch)/i },
  { meal_type: 'snack', re: /(lanche|colacao|colação|snack)/i },
  { meal_type: 'dinner', re: /(jantar|dinner|janta)/i },
  { meal_type: 'supper', re: /(ceia|supper)/i },
];

const TIME_RE = /\b([01]?\d|2[0-3])[:hH]([0-5]\d)\b/;
const QTY_RE = /^(\d+\/\d+|\d+(?:[.,]\d+)?)\s*(g|kg|ml|l|un|unidade|unidades|colher|colheres|x[ií]cara|xicara|fatia|fatias|por[cç][aã]o|porcao)?\s*(?:de\s+)?(.+)$/i;

function stripListMarker(line: string): string {
  // A bare leading number is a quantity ("2 ovos"), not a list marker.
  return line.replace(/^(?:[-*•]\s+|\d+[.)]\s+)/, '').trim();
}

function parseQuantity(raw: string): number | null {
  const normalized = raw.replace(',', '.');
  if (normalized.includes('/')) {
    const [numerator, denominator] = normalized.split('/').map(Number);
    if (Number.isFinite(numerator) && Number.isFinite(denominator) && denominator !== 0) {
      return numerator / denominator;
    }
  }
  const value = Number(normalized);
  return Number.isFinite(value) ? value : null;
}

function normalizeQuantity(quantity: number | null, unit: string | null) {
  if (quantity == null || !unit) return { quantity, unit };
  const normalized = unit.toLowerCase();
  if (normalized === 'kg') return { quantity: quantity * 1000, unit: 'g' };
  if (normalized === 'l') return { quantity: quantity * 1000, unit: 'ml' };
  return { quantity, unit: normalized };
}

function detectMealHeader(line: string): { meal_type: MealType; time: string | null } | null {
  for (const pattern of MEAL_PATTERNS) {
    if (!pattern.re.test(line)) continue;
    const timeMatch = TIME_RE.exec(line);
    const time = timeMatch
      ? `${String(timeMatch[1]).padStart(2, '0')}:${timeMatch[2]}`
      : null;
    return { meal_type: pattern.meal_type, time };
  }
  return null;
}

function parseItemLine(line: string): Omit<ImportedMealItem, 'matched_food_name' | 'status'> | null {
  const cleaned = stripListMarker(line);
  if (cleaned.length < 2) return null;
  if (detectMealHeader(cleaned)) return null;

  const qty = QTY_RE.exec(cleaned);
  if (qty) {
    const normalized = normalizeQuantity(parseQuantity(String(qty[1])), qty[2] ? String(qty[2]) : null);
    return {
      raw_line: cleaned,
      food_query: String(qty[3] ?? '').trim(),
      quantity: normalized.quantity,
      unit: normalized.unit,
    };
  }
  return {
    raw_line: cleaned,
    food_query: cleaned,
    quantity: null,
    unit: null,
  };
}

export function parseNutritionPlanText(
  text: string,
  source: ParsedNutritionPlan['source'] = 'text',
): ParsedNutritionPlan {
  const normalized = text.replace(/\r\n/g, '\n').replace(/\u0000/g, '').trim();
  const letterCount = (normalized.match(/[A-Za-zÀ-ÿ]/g) ?? []).length;

  if (normalized.length < 20 || letterCount < 12) {
    return {
      source,
      scanned: source === 'pdf',
      message:
        source === 'pdf'
          ? 'Não foi possível ler texto deste PDF. PDFs escaneados (imagem) não são suportados nesta versão — use um PDF selecionável ou um arquivo TXT.'
          : 'Texto insuficiente para montar um plano.',
      meals: [],
      raw_excerpt: normalized.slice(0, 400),
    };
  }

  const lines = normalized
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

  const meals: ImportedMealBlock[] = [];
  let current: ImportedMealBlock | null = null;

  for (const line of lines) {
    const header = detectMealHeader(line);
    if (header) {
      current = {
        meal_type: header.meal_type,
        label: MEAL_TYPE_LABELS[header.meal_type],
        time: header.time,
        items: [],
      };
      meals.push(current);
      continue;
    }
    const item = parseItemLine(line);
    if (!item) continue;
    if (!current) {
      current = {
        meal_type: 'other',
        label: MEAL_TYPE_LABELS.other,
        time: null,
        items: [],
      };
      meals.push(current);
    }
    current.items.push({
      ...item,
      matched_food_name: null,
      status: 'unmatched',
    });
  }

  return {
    source,
    scanned: false,
    message: meals.length === 0 ? 'Nenhuma refeição reconhecida no texto.' : null,
    meals,
    raw_excerpt: normalized.slice(0, 600),
  };
}

export function matchImportedItemsToFoods<T extends { name: string; name_fold: string }>(
  plan: ParsedNutritionPlan,
  foods: T[],
): ParsedNutritionPlan {
  const byFold = new Map(foods.map((food) => [food.name_fold, food.name]));

  const meals = plan.meals.map((meal) => ({
    ...meal,
    items: meal.items.map((item) => {
      const fold = foldText(item.food_query);
      let matched: string | null = byFold.get(fold) ?? null;
      if (!matched) {
        const candidates = [...byFold.entries()]
          .filter(([key]) => fold.includes(key) || key.includes(fold))
          .map(([, name]) => name);
        // Keep ambiguous matches pending instead of silently choosing the first.
        if (candidates.length === 1) matched = candidates[0] ?? null;
      }
      return {
        ...item,
        matched_food_name: matched,
        status: matched ? ('matched' as const) : ('unmatched' as const),
      };
    }),
  }));

  return { ...plan, meals };
}
