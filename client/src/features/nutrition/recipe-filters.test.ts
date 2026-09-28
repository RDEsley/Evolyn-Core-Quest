import type { RecipeRecord } from '@shared/nutrition';
import { describe, expect, it } from 'vitest';
import { recipeMatchesFilters, toggleRecipeQuickFilter } from './recipe-filters';

const recipe = (overrides: Partial<RecipeRecord> = {}): RecipeRecord => ({
  id: 'recipe-1',
  owner_user_id: null,
  source: 'global',
  name: 'Ovos com tomate',
  description: null,
  servings: 1,
  prep_minutes: 8,
  difficulty: 'easy',
  meal_types: ['breakfast'],
  tags: ['sem_fogao', 'vegetariano'],
  instructions: ['Misture e sirva.'],
  verified: true,
  archived_at: null,
  created_at: '2026-09-28T12:00:00.000Z',
  updated_at: '2026-09-28T12:00:00.000Z',
  favorited: true,
  ...overrides,
});

describe('recipe filters', () => {
  it('combines favorite scope, meal and quick filters', () => {
    expect(recipeMatchesFilters(recipe(), {
      scope: 'favorites',
      meal: 'cafe',
      quick: new Set(['ate10', 'sem_fogao', 'vegetariana']),
    })).toBe(true);

    expect(recipeMatchesFilters(recipe({ prep_minutes: 12 }), {
      scope: 'favorites',
      meal: 'cafe',
      quick: new Set(['ate10']),
    })).toBe(false);
  });

  it('keeps owned recipes separate from global recipes', () => {
    expect(recipeMatchesFilters(recipe(), {
      scope: 'mine',
      meal: 'all',
      quick: new Set(),
    })).toBe(false);
    expect(recipeMatchesFilters(recipe({ source: 'user', owner_user_id: 'qa-user' }), {
      scope: 'mine',
      meal: 'all',
      quick: new Set(),
    })).toBe(true);
  });

  it('toggles an additional filter without mutating the previous selection', () => {
    const current = new Set(['ate20'] as const);
    const next = toggleRecipeQuickFilter(current, 'sem_fogao');

    expect(current).toEqual(new Set(['ate20']));
    expect(next).toEqual(new Set(['ate20', 'sem_fogao']));
    expect(toggleRecipeQuickFilter(next, 'ate20')).toEqual(new Set(['sem_fogao']));
  });
});
