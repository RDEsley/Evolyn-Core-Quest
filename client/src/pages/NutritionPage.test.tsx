import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NutritionPage } from './NutritionPage';

const mocks = vi.hoisted(() => ({
  loadingStyle: 'evolyn' as 'evolyn' | 'legacy',
  getNutritionDay: vi.fn(),
  getNutritionProfile: vi.fn(),
  showGameToast: vi.fn(),
}));

vi.mock('@/config/system-loading', () => ({
  get SYSTEM_LOADING_STYLE() { return mocks.loadingStyle; },
}));
vi.mock('@/components/ui/PageLoader', () => ({
  PageLoader: () => <div role="status">Carregando página</div>,
}));
vi.mock('@/lib/api/nutrition', () => ({
  deleteFoodLog: vi.fn(),
  getNutritionDay: mocks.getNutritionDay,
  getNutritionProfile: mocks.getNutritionProfile,
  repeatMeal: vi.fn(),
  skipNutritionMeal: vi.fn(),
  undoSkipNutritionMeal: vi.fn(),
}));
vi.mock('@/lib/game-toast', () => ({ showGameToast: mocks.showGameToast }));
vi.mock('@/components/ui/GamePageHeader', () => ({
  GamePageHeader: ({ title }: { title: string }) => <header><h1>{title}</h1></header>,
}));
vi.mock('@/components/ui/GameTabs', () => ({
  GameTabs: ({ items }: { items: Array<{ id: string; label: ReactNode }> }) => (
    <nav aria-label="Áreas de alimentação">{items.map((item) => <span key={item.id}>{item.label}</span>)}</nav>
  ),
}));
vi.mock('@/features/nutrition/NutritionToday', () => ({
  NutritionToday: ({ onReload }: { onReload: () => Promise<void> }) => (
    <div>
      <p>Conteúdo do diário carregado</p>
      <button type="button" onClick={() => void onReload()}>Atualizar diário</button>
    </div>
  ),
}));
vi.mock('@/features/nutrition/NutritionSetupWizard', () => ({ NutritionSetupWizard: () => null }));
vi.mock('@/features/nutrition/NutritionRecipes', () => ({ NutritionRecipes: () => null }));
vi.mock('@/features/nutrition/NutritionRecipeDetail', () => ({ NutritionRecipeDetail: () => null }));
vi.mock('@/features/nutrition/NutritionProgress', () => ({ NutritionProgress: () => null }));
vi.mock('@/features/nutrition/NutritionFoodPicker', () => ({ NutritionFoodPicker: () => null }));
vi.mock('@/features/nutrition/NutritionSkeleton', () => ({ NutritionSkeleton: () => <div>Carregando diário</div> }));

describe('NutritionPage background refresh', () => {
  beforeEach(() => {
    mocks.loadingStyle = 'evolyn';
    mocks.getNutritionProfile.mockReset();
    mocks.getNutritionDay.mockReset();
    mocks.showGameToast.mockReset();
    mocks.getNutritionProfile.mockResolvedValue({ setup_completed_at: '2026-09-01' });
    mocks.getNutritionDay.mockResolvedValue({ meals: [] });
  });

  it('uses the system loader until the first journal load finishes', async () => {
    render(<MemoryRouter><NutritionPage /></MemoryRouter>);

    expect(screen.getByRole('status')).toHaveTextContent('Carregando página');
    expect(screen.queryByText('Carregando diário')).not.toBeInTheDocument();
    expect(await screen.findByText('Conteúdo do diário carregado')).toBeInTheDocument();
    expect(screen.queryByText('Carregando página')).not.toBeInTheDocument();
  });

  it('keeps the previous nutrition skeleton available in legacy loading mode', async () => {
    mocks.loadingStyle = 'legacy';
    render(<MemoryRouter><NutritionPage /></MemoryRouter>);

    expect(screen.getByText('Carregando diário')).toBeInTheDocument();
    expect(screen.queryByText('Carregando página')).not.toBeInTheDocument();
    expect(await screen.findByText('Conteúdo do diário carregado')).toBeInTheDocument();
  });

  it('preserves the loaded journal and provides a retry when its refresh fails', async () => {
    render(<MemoryRouter><NutritionPage /></MemoryRouter>);
    expect(await screen.findByText('Conteúdo do diário carregado')).toBeInTheDocument();

    mocks.getNutritionDay.mockRejectedValueOnce(new Error('offline'));
    fireEvent.click(screen.getByRole('button', { name: 'Atualizar diário' }));

    expect(await screen.findByRole('status')).toHaveTextContent(/últimos dados carregados/i);
    expect(screen.getByText('Conteúdo do diário carregado')).toBeInTheDocument();
    expect(screen.queryByText(/Não foi possível carregar o diário de hoje/i)).not.toBeInTheDocument();

    mocks.getNutritionDay.mockResolvedValue({ meals: [] });
    fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));
    await waitFor(() => expect(screen.queryByRole('status')).not.toBeInTheDocument());
    expect(screen.getByText('Conteúdo do diário carregado')).toBeInTheDocument();
  });

  it('keeps a full error and retry state when the first essential journal load fails', async () => {
    mocks.getNutritionDay.mockRejectedValueOnce(new Error('offline'));
    render(<MemoryRouter><NutritionPage /></MemoryRouter>);

    expect(await screen.findByRole('alert')).toHaveTextContent(/Não foi possível carregar o diário de hoje/i);
    expect(screen.getByRole('button', { name: 'Tentar novamente' })).toBeInTheDocument();
  });
});
