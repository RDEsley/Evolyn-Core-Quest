import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { summarizeMealPlanDay, type MealComposerLine, type MealPlanSuggestion, type NutritionProfile } from '@shared/nutrition';
import { NutritionRecommendedPlan } from './NutritionRecommendedPlan';

const mocks = vi.hoisted(() => ({ createFoodLogsBatch: vi.fn(), searchFoods: vi.fn() }));
vi.mock('@/lib/api/nutrition', () => ({
  createFoodLogsBatch: mocks.createFoodLogsBatch,
  searchFoods: mocks.searchFoods,
  clearMealLogs: vi.fn(),
  pinRecommendedFood: vi.fn(),
  swapRecommendedMeal: vi.fn(),
}));
vi.mock('@/lib/sounds', () => ({ playClick: vi.fn(), playSuccess: vi.fn() }));
vi.mock('./NutritionMealComposer', () => ({
  NutritionMealComposer: ({ open, initialLines }: { open: boolean; initialLines: MealComposerLine[] }) => open
    ? <div role="dialog" aria-label="Editar refeição">{initialLines.length} alimentos</div>
    : null,
}));

const plan: MealPlanSuggestion[] = [{
  slot_id: 'planned:breakfast', meal_type: 'breakfast', message: 'Sugestão', reason: 'Café com fruta',
  foods: [
    { name: 'Banana prata', pinned: false, food_id: 'banana', resolved_quantity: 1, catalog_macros: { calories: 98, protein_g: 1, carbs_g: 26, fat_g: .1 } },
    { name: 'Aveia em flocos', pinned: false, food_id: 'oats', resolved_quantity: 1, catalog_macros: { calories: 118, protein_g: 4, carbs_g: 20, fat_g: 2 } },
  ],
  macros: { calories: 216, protein_g: 5, carbs_g: 46, fat_g: 2.1, known: true },
}];
const profile = { preferences: {} } as NutritionProfile;

function mount() {
  render(<NutritionRecommendedPlan plan={plan} summary={summarizeMealPlanDay(plan)} profile={profile} onProfileChange={vi.fn()} onLogged={vi.fn()} />);
}

describe('recommended meal removal and registration', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.createFoodLogsBatch.mockResolvedValue([]);
    mocks.searchFoods.mockResolvedValue([]);
  });

  it('removes only the chosen item, updates totals and registers the remaining default serving directly', async () => {
    mount();
    fireEvent.click(screen.getByRole('button', { name: 'Remover Aveia em flocos da sugestão' }));
    expect(screen.queryByRole('button', { name: /Editar Café da manhã: Aveia/ })).not.toBeInTheDocument();
    expect(screen.getByText('≈ 98 kcal')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Registrar' }));
    await waitFor(() => expect(mocks.createFoodLogsBatch).toHaveBeenCalledWith(expect.objectContaining({
      meal_type: 'breakfast', items: [{ food_id: 'banana', quantity: 1 }],
    })));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(mocks.searchFoods).not.toHaveBeenCalled();
  });

  it('keeps an empty edited meal empty and lets the user add a food before registering', async () => {
    mount();
    fireEvent.click(screen.getByRole('button', { name: 'Remover Aveia em flocos da sugestão' }));
    fireEvent.click(screen.getByRole('button', { name: 'Remover Banana prata da sugestão' }));
    expect(screen.getByRole('button', { name: 'Registrar' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Adicionar alimento' }));
    expect(await screen.findByRole('dialog')).toHaveTextContent('0 alimentos');
    expect(mocks.createFoodLogsBatch).not.toHaveBeenCalled();
  });

  it('uses the resolved catalog data for automatic meals without forcing an editor or search', async () => {
    mount();
    fireEvent.click(screen.getByRole('button', { name: 'Registrar' }));
    await waitFor(() => expect(mocks.createFoodLogsBatch).toHaveBeenCalledWith(expect.objectContaining({
      items: [{ food_id: 'banana', quantity: 1 }, { food_id: 'oats', quantity: 1 }],
    })));
    expect(mocks.searchFoods).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
