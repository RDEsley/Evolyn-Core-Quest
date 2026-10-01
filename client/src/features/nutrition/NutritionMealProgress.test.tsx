import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { NutritionMealProgress } from './NutritionMealProgress';
import type { NutritionMealRewardStatus } from '@/lib/api/nutrition';

vi.mock('@/hooks/useLottieAsset', () => ({ useLottieAsset: () => ({}) }));

describe('NutritionMealProgress', () => {
  it('shows the interrupted glass reward state after a meal is skipped', () => {
    const reward: NutritionMealRewardStatus = {
      day_key: '2026-09-30',
      planned_slots: ['breakfast', 'lunch'],
      slots: [
        { meal_type: 'breakfast', complete: true, skipped: false, log_count: 1 },
        { meal_type: 'lunch', complete: false, skipped: true, log_count: 0 },
      ],
      completed_count: 1,
      skipped_count: 1,
      total_slots: 2,
      complete: false,
      claimed: false,
      claimed_at: null,
      leaves: 0,
      reward: null,
    };
    render(<NutritionMealProgress reward={reward} onClaimed={vi.fn()} />);

    expect(screen.getByRole('heading', { name: 'Meta alimentar interrompida' })).toBeInTheDocument();
    expect(screen.getByText('Uma refeição foi pulada. O presente de hoje não será liberado.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Presente indisponível porque uma refeição foi pulada' })).toBeDisabled();
    expect(document.querySelector('.nutrition-day-meals__broken-gift')).toBeInTheDocument();
  });
});
