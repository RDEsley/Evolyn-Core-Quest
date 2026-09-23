import { describe, expect, it } from 'vitest';
import { pickRecipeSuggestion, pickRecipeSuggestions } from '../../shared/nutrition/recipe-suggestion.js';
import type { RecipeRecord } from '../../shared/nutrition/types.js';

function recipe(partial: Partial<RecipeRecord> & Pick<RecipeRecord, 'id' | 'name'>): RecipeRecord {
  return {
    owner_user_id: null,
    source: 'global',
    description: null,
    servings: 1,
    prep_minutes: partial.prep_minutes ?? 10,
    difficulty: 'easy',
    meal_types: partial.meal_types ?? ['breakfast'],
    tags: [],
    instructions: [],
    verified: partial.verified ?? false,
    archived_at: null,
    created_at: '',
    updated_at: '',
    ...partial,
  };
}

describe('pickRecipeSuggestion', () => {
  const catalog: RecipeRecord[] = [
    recipe({ id: 'a', name: 'Lenta', prep_minutes: 40, meal_types: ['dinner'] }),
    recipe({ id: 'b', name: 'Café rápido', prep_minutes: 5, meal_types: ['breakfast'] }),
    recipe({ id: 'c', name: 'Lanche', prep_minutes: 8, meal_types: ['snack', 'breakfast'] }),
  ];

  it('não usa sempre o primeiro item da lista', () => {
    const picked = pickRecipeSuggestion(catalog, {
      meal_type: 'breakfast',
      max_prep_minutes: 10,
      seed: '2026-09-13',
    });
    expect(picked?.id).not.toBe('a');
    expect(picked?.meal_types).toContain('breakfast');
    expect((picked?.prep_minutes ?? 99) <= 10).toBe(true);
  });

  it('retorna null para lista vazia', () => {
    expect(pickRecipeSuggestion([])).toBeNull();
  });

  it('retorna uma sugestao e ate duas alternativas compatíveis', () => {
    expect(pickRecipeSuggestions(catalog, { meal_type: 'breakfast', max_prep_minutes: 10 }))
      .toHaveLength(2);
    expect(pickRecipeSuggestions(catalog, { has_unverified_food_restrictions: true })).toEqual([]);
  });
});
