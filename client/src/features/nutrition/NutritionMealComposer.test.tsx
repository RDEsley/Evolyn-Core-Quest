import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { MealComposerLine } from '@shared/nutrition';
import { NutritionMealComposer } from './NutritionMealComposer';

const line: MealComposerLine = {
  key: 'oats',
  food_id: 'food-oats',
  name: 'Aveia',
  quantity: 1,
  calories: 150,
  protein_g: 5,
  carbs_g: 27,
  fat_g: 3,
};

describe('NutritionMealComposer portions', () => {
  it('uses one portion by default and exposes a compact manual stepper', async () => {
    const onConfirm = vi.fn();
    render(
      <NutritionMealComposer
        open
        title="Editar café da manhã"
        initialLines={[line]}
        confirmLabel="Aplicar"
        onClose={vi.fn()}
        onConfirm={onConfirm}
      />,
    );

    const defaultPortion = await screen.findByRole('button', { name: '1× padrão' });
    expect(defaultPortion).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByLabelText('Diminuir porção')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Outra quantidade' }));
    fireEvent.click(screen.getByRole('button', { name: 'Aumentar porção' }));
    expect(screen.getByLabelText('Porções')).toHaveValue(1.25);

    fireEvent.click(screen.getByRole('button', { name: 'Aplicar' }));
    await waitFor(() => expect(onConfirm).toHaveBeenCalledWith([
      expect.objectContaining({ food_id: 'food-oats', quantity: 1.25 }),
    ]));
  });
});
