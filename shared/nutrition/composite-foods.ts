import { foldFoodName } from './macros.js';
import type { FoodRecord } from './types.js';

/** Linha editável de uma refeição (recomendação, cesta ou composto). */
export interface MealComposerLine {
  key: string;
  food_id: string | null;
  name: string;
  quantity: number;
  calories?: number;
  protein_g?: number;
  carbs_g?: number;
  fat_g?: number;
  serving_description?: string;
  emoji?: string | null;
  name_fold?: string | null;
  /** Quantidade original importada; mantida até o usuário confirmar a equivalência. */
  source_quantity?: number | null;
  source_unit?: string | null;
  needs_quantity_review?: boolean;
  /** true quando veio de um alimento composto expandido */
  from_composite?: boolean;
  composite_parent_id?: string | null;
}

export interface CompositeComponentSpec {
  name_fold: string;
  quantity: number;
}

/**
 * Mapa explícito de alimentos de catálogo “combo” → componentes simples.
 * Usado quando o alimento é flat no banco mas representa uma composição real.
 */
export const COMPOSITE_FOOD_COMPONENTS: Record<string, CompositeComponentSpec[]> = {
  'cuscuz com ovo': [
    { name_fold: 'cuscuz de milho cozido', quantity: 1 },
    { name_fold: 'ovo cozido', quantity: 1 },
  ],
  'pao com ovo': [
    { name_fold: 'pao frances', quantity: 1 },
    { name_fold: 'ovo cozido', quantity: 1 },
  ],
  'tapioca com ovo': [
    { name_fold: 'tapioca goma hidratada', quantity: 1 },
    { name_fold: 'ovo cozido', quantity: 1 },
  ],
  'prato feito leve arroz feijao frango salada': [
    { name_fold: 'arroz branco cozido', quantity: 2 },
    { name_fold: 'feijao carioca cozido', quantity: 1 },
    { name_fold: 'frango grelhado', quantity: 1 },
    { name_fold: 'alface', quantity: 1 },
  ],
  'wrap de frango e salada': [
    { name_fold: 'frango grelhado', quantity: 1 },
    { name_fold: 'alface', quantity: 1 },
    { name_fold: 'tomate', quantity: 0.5 },
  ],
};

export function looksLikeCompositeFoodName(name: string): boolean {
  const fold = foldFoodName(name);
  if (COMPOSITE_FOOD_COMPONENTS[fold]) return true;
  return /\bcom\b|\be\b|\+/.test(fold);
}

export function getCompositeSpecsForFood(food: Pick<FoodRecord, 'name' | 'name_fold'>): CompositeComponentSpec[] | null {
  const fold = food.name_fold || foldFoodName(food.name);
  return COMPOSITE_FOOD_COMPONENTS[fold] ?? null;
}

export function mealComposerLineFromFood(
  food: FoodRecord,
  quantity = 1,
  extras?: Partial<MealComposerLine>,
): MealComposerLine {
  return {
    key: `${food.id}:${extras?.key ?? Math.random().toString(36).slice(2, 8)}`,
    food_id: food.id,
    name: food.name,
    quantity,
    calories: food.calories,
    protein_g: food.protein_g,
    carbs_g: food.carbs_g,
    fat_g: food.fat_g,
    serving_description: food.serving_description,
    emoji: food.emoji,
    name_fold: food.name_fold,
    source_quantity: extras?.source_quantity,
    source_unit: extras?.source_unit,
    needs_quantity_review: extras?.needs_quantity_review,
    from_composite: extras?.from_composite,
    composite_parent_id: extras?.composite_parent_id ?? null,
  };
}

export function sumComposerMacros(lines: MealComposerLine[]): {
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  known: boolean;
} {
  return lines.reduce(
    (acc, line) => {
      const qty = Number.isFinite(line.quantity) && line.quantity > 0 ? line.quantity : 0;
      acc.calories += (line.calories ?? 0) * qty;
      acc.protein_g += (line.protein_g ?? 0) * qty;
      acc.carbs_g += (line.carbs_g ?? 0) * qty;
      acc.fat_g += (line.fat_g ?? 0) * qty;
      acc.known = acc.known && line.calories != null && line.protein_g != null && line.carbs_g != null && line.fat_g != null;
      return acc;
    },
    { calories: 0, protein_g: 0, carbs_g: 0, fat_g: 0, known: true as boolean },
  );
}
