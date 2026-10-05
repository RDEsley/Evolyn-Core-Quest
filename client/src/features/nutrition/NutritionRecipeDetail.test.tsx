import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RecipeRecord } from '@shared/nutrition';
import { NutritionRecipeDetail } from './NutritionRecipeDetail';

const mocks = vi.hoisted(() => ({
  getRecipe: vi.fn(),
  logRecipeAsMeal: vi.fn(),
  setRecipeFavorite: vi.fn(),
  showGameToast: vi.fn(),
}));

vi.mock('@/lib/api/nutrition', () => ({
  getRecipe: mocks.getRecipe,
  logRecipeAsMeal: mocks.logRecipeAsMeal,
  setRecipeFavorite: mocks.setRecipeFavorite,
}));
vi.mock('@/lib/game-toast', () => ({ showGameToast: mocks.showGameToast }));
vi.mock('@/lib/sounds', () => ({ playClick: vi.fn() }));

function recipe(id: string, favorited = false): RecipeRecord {
  return {
    id,
    owner_user_id: null,
    source: 'global',
    name: `Receita ${id}`,
    description: 'Uma receita para o diário.',
    servings: 1,
    prep_minutes: 10,
    difficulty: 'easy',
    meal_types: ['lunch'],
    tags: [],
    instructions: ['Prepare os ingredientes.', 'Sirva a refeição.'],
    verified: true,
    archived_at: null,
    created_at: '2026-10-04T00:00:00Z',
    updated_at: '2026-10-04T00:00:00Z',
    favorited,
    items: [],
  };
}

function pending<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
}

const dayKey = '2026-10-04';

describe('NutritionRecipeDetail', () => {
  beforeEach(() => {
    mocks.getRecipe.mockReset().mockImplementation((id: string) => Promise.resolve(recipe(id)));
    mocks.logRecipeAsMeal.mockReset().mockResolvedValue({});
    mocks.setRecipeFavorite.mockReset().mockResolvedValue({ ok: true });
    mocks.showGameToast.mockReset();
    vi.spyOn(window.history, 'back').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
    window.history.replaceState(null, '', window.location.href);
  });

  it('uses one persistent close control and a surface covering app navigation', async () => {
    const { unmount } = render(
      <NutritionRecipeDetail recipeId="a" dayKey={dayKey} onClose={vi.fn()} onLogged={vi.fn()} />,
    );

    const dialog = await screen.findByRole('dialog', { name: 'Receita a' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toHaveClass('nutrition-recipe-workspace');
    expect(dialog.closest('.app-surface-layer')).toHaveClass('app-surface-layer--cover-navigation');
    expect(screen.getAllByRole('button', { name: 'Fechar receita' })).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Fechar receita' })).toHaveClass('app-surface__close');
    expect(screen.getByRole('button', { name: 'Fechar receita' }).parentElement).toBe(dialog);
    expect(document.body.style.overflow).toBe('hidden');

    unmount();
    expect(document.body.style.overflow).toBe('');
  });

  it('keeps the loaded recipe and portions when parent callbacks change', async () => {
    const { rerender } = render(
      <NutritionRecipeDetail recipeId="a" dayKey={dayKey} onClose={vi.fn()} onLogged={vi.fn()} />,
    );
    await screen.findByRole('heading', { name: 'Receita a' });
    fireEvent.click(screen.getByRole('button', { name: '2' }));

    rerender(<NutritionRecipeDetail recipeId="a" dayKey={dayKey} onClose={vi.fn()} onLogged={vi.fn()} />);

    expect(mocks.getRecipe).toHaveBeenCalledTimes(1);
    expect(mocks.getRecipe).toHaveBeenCalledWith('a', { signal: expect.any(AbortSignal) });
    expect(screen.getByRole('button', { name: '2' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByText('Carregando ingredientes e preparo…')).not.toBeInTheDocument();
  });

  it('aborts only the obsolete recipe reads on selection changes and close', async () => {
    const onClose = vi.fn();
    const { rerender } = render(
      <NutritionRecipeDetail recipeId="a" dayKey={dayKey} onClose={onClose} onLogged={vi.fn()} />,
    );
    await screen.findByRole('heading', { name: 'Receita a' });
    const firstSignal = mocks.getRecipe.mock.calls[0][1].signal as AbortSignal;
    expect(firstSignal.aborted).toBe(false);

    rerender(<NutritionRecipeDetail recipeId="b" dayKey={dayKey} onClose={onClose} onLogged={vi.fn()} />);
    await screen.findByRole('heading', { name: 'Receita b' });
    const nextSignal = mocks.getRecipe.mock.calls[1][1].signal as AbortSignal;
    expect(firstSignal.aborted).toBe(true);
    expect(nextSignal.aborted).toBe(false);

    rerender(<NutritionRecipeDetail recipeId={null} dayKey={dayKey} onClose={onClose} onLogged={vi.fn()} />);

    expect(nextSignal.aborted).toBe(true);
    expect(mocks.getRecipe).toHaveBeenCalledTimes(2);
    expect(mocks.showGameToast).not.toHaveBeenCalled();
  });

  it('scales ingredient portions with the correct plural', async () => {
    mocks.getRecipe.mockResolvedValue({
      ...recipe('a'),
      items: [{ id: 'ingredient-a', recipe_id: 'a', food_id: 'food-a', quantity: 1, grams: null, position: 0, note: null }],
    });
    render(<NutritionRecipeDetail recipeId="a" dayKey={dayKey} onClose={vi.fn()} onLogged={vi.fn()} />);
    await screen.findByRole('heading', { name: 'Receita a' });
    expect(screen.getAllByText('1 porção')).toHaveLength(2);

    fireEvent.click(screen.getByRole('button', { name: '2' }));

    expect(screen.getByText('2 porções')).toBeInTheDocument();
  });

  it('discards a previous recipe response after selecting another recipe', async () => {
    const first = pending<RecipeRecord>();
    mocks.getRecipe.mockImplementation((id: string) => id === 'a' ? first.promise : Promise.resolve(recipe(id)));
    const onClose = vi.fn();
    const { rerender } = render(
      <NutritionRecipeDetail recipeId="a" dayKey={dayKey} onClose={onClose} onLogged={vi.fn()} />,
    );
    rerender(<NutritionRecipeDetail recipeId="b" dayKey={dayKey} onClose={onClose} onLogged={vi.fn()} />);
    await screen.findByRole('heading', { name: 'Receita b' });

    await act(async () => first.resolve(recipe('a')));

    expect(screen.getByRole('heading', { name: 'Receita b' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Receita a' })).not.toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('does not close the current recipe when a previous load fails', async () => {
    const first = pending<RecipeRecord>();
    mocks.getRecipe.mockImplementation((id: string) => id === 'a' ? first.promise : Promise.resolve(recipe(id)));
    const onClose = vi.fn();
    const { rerender } = render(
      <NutritionRecipeDetail recipeId="a" dayKey={dayKey} onClose={onClose} onLogged={vi.fn()} />,
    );
    rerender(<NutritionRecipeDetail recipeId="b" dayKey={dayKey} onClose={onClose} onLogged={vi.fn()} />);
    await screen.findByRole('heading', { name: 'Receita b' });

    await act(async () => first.reject(new Error('offline')));

    expect(screen.getByRole('heading', { name: 'Receita b' })).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
    expect(mocks.showGameToast).not.toHaveBeenCalled();
  });

  it('does not roll back the next recipe favorite when an old request fails', async () => {
    const favorite = pending<{ ok: boolean }>();
    mocks.setRecipeFavorite.mockReturnValue(favorite.promise);
    mocks.getRecipe.mockImplementation((id: string) => Promise.resolve(recipe(id, id === 'b')));
    const { rerender } = render(
      <NutritionRecipeDetail recipeId="a" dayKey={dayKey} onClose={vi.fn()} onLogged={vi.fn()} />,
    );
    await screen.findByRole('heading', { name: 'Receita a' });
    fireEvent.click(screen.getByRole('button', { name: 'Adicionar aos favoritos' }));
    rerender(<NutritionRecipeDetail recipeId="b" dayKey={dayKey} onClose={vi.fn()} onLogged={vi.fn()} />);
    await screen.findByRole('heading', { name: 'Receita b' });

    await act(async () => favorite.reject(new Error('offline')));

    expect(screen.getByRole('button', { name: 'Remover dos favoritos' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Remover dos favoritos' })).toBeEnabled();
  });

  it('refreshes a confirmed meal without closing the next recipe', async () => {
    const log = pending<Record<string, never>>();
    mocks.logRecipeAsMeal.mockReturnValue(log.promise);
    const oldOnLogged = vi.fn();
    const onLogged = vi.fn();
    const onClose = vi.fn();
    const { rerender } = render(
      <NutritionRecipeDetail recipeId="a" dayKey={dayKey} onClose={onClose} onLogged={oldOnLogged} />,
    );
    await screen.findByRole('heading', { name: 'Receita a' });
    fireEvent.click(screen.getByRole('button', { name: 'Registrar refeição' }));
    rerender(<NutritionRecipeDetail recipeId="b" dayKey={dayKey} onClose={onClose} onLogged={onLogged} />);
    await screen.findByRole('heading', { name: 'Receita b' });

    await act(async () => log.resolve({}));

    expect(onLogged).toHaveBeenCalledOnce();
    expect(oldOnLogged).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole('heading', { name: 'Receita b' })).toBeInTheDocument();
  });

  it('closes with the persistent X and restores page scrolling', async () => {
    function Harness() {
      const [recipeId, setRecipeId] = useState<string | null>('a');
      return <NutritionRecipeDetail recipeId={recipeId} dayKey={dayKey} onClose={() => setRecipeId(null)} onLogged={vi.fn()} />;
    }
    render(<Harness />);
    await screen.findByRole('heading', { name: 'Receita a' });

    fireEvent.click(screen.getByRole('button', { name: 'Fechar receita' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(document.body.style.overflow).toBe('');
    expect(window.history.back).toHaveBeenCalledOnce();
  });
});
