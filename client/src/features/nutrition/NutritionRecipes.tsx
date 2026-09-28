import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Clock, Flame, Plus, Search, Star } from 'lucide-react';
import { useReducedMotion } from 'framer-motion';
import { GameButton } from '@/components/ui/GameButton';
import { LottieView } from '@/components/ui/LottieView';
import { MiniErrorBoundary } from '@/components/ui/MiniErrorBoundary';
import { AppSurface } from '@/components/ui/AppSurface';
import { useLottieAsset } from '@/hooks/useLottieAsset';
import { showGameToast } from '@/lib/game-toast';
import { getErrorMessage } from '@/lib/api-errors';
import {
  createUserRecipe,
  listRecipes,
  searchFoods,
  setRecipeFavorite,
} from '@/lib/api/nutrition';
import {
  MEAL_TYPE_LABELS,
  MEAL_TYPE_ORDER,
  type FoodRecord,
  type MealType,
  type RecipeRecord,
} from '@shared/nutrition';
import { FoodEmojiMark } from './FoodEmojiMark';
import {
  RECIPE_FAVORITE_EVENT,
  recipeMatchesFilters,
  toggleRecipeQuickFilter,
  type RecipeMealFilter,
  type RecipeQuickFilter,
  type RecipeScope,
} from './recipe-filters';

const RECIPE_SCOPES: Array<{ id: RecipeScope; label: string }> = [
  { id: 'all', label: 'Todas' },
  { id: 'favorites', label: 'Favoritas' },
  { id: 'mine', label: 'Minhas receitas' },
];

const MEAL_FILTERS: Array<{ id: RecipeMealFilter; label: string }> = [
  { id: 'all', label: 'Qualquer refeição' },
  { id: 'cafe', label: 'Café' },
  { id: 'almoco', label: 'Almoço/Jantar' },
  { id: 'lanches', label: 'Lanches' },
  { id: 'outro', label: 'Outro' },
];

const QUICK_FILTERS: Array<{ id: RecipeQuickFilter; label: string }> = [
  { id: 'ate10', label: 'Até 10 min' },
  { id: 'ate20', label: 'Até 20 min' },
  { id: 'sem_fogao', label: 'Sem fogão' },
  { id: 'vegetariana', label: 'Vegetariana' },
];

function toggleMealType(current: MealType[], meal: MealType): MealType[] {
  return current.includes(meal)
    ? current.filter((item) => item !== meal)
    : [...current, meal];
}

export function NutritionRecipes({
  onOpenRecipe,
}: {
  onOpenRecipe: (id: string) => void;
}) {
  const [scope, setScope] = useState<RecipeScope>('all');
  const [mealFilter, setMealFilter] = useState<RecipeMealFilter>('all');
  const [quickFilters, setQuickFilters] = useState<Set<RecipeQuickFilter>>(() => new Set());
  const [query, setQuery] = useState('');
  const [recipes, setRecipes] = useState<RecipeRecord[]>([]);
  const [favoritePendingIds, setFavoritePendingIds] = useState<Set<string>>(() => new Set());
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState('');
  const [mealTypes, setMealTypes] = useState<MealType[]>([]);
  const [foodQuery, setFoodQuery] = useState('');
  const [foodResults, setFoodResults] = useState<FoodRecord[]>([]);
  const [items, setItems] = useState<Array<{ food: FoodRecord; quantity: number }>>([]);
  const [saving, setSaving] = useState(false);
  const requestEpoch = useRef(0);
  const reduceMotion = useReducedMotion();
  const cooking = useLottieAsset('/assets/cooking.json', true);

  const reload = useCallback(async () => {
    const epoch = ++requestEpoch.current;
    setLoading(true);
    try {
      const params = {
        ...(scope === 'favorites' ? { favorites: true as const } : {}),
        ...(scope === 'mine' ? { source: 'user' as const } : {}),
        ...(query.trim() ? { q: query.trim() } : {}),
      };
      const list = await listRecipes(params);
      if (epoch === requestEpoch.current) {
        setRecipes(list);
      }
    } catch (error) {
      showGameToast(getErrorMessage(error, 'Não foi possível carregar receitas.'), {
        variant: 'error',
      });
      if (epoch === requestEpoch.current) setRecipes([]);
    } finally {
      if (epoch === requestEpoch.current) setLoading(false);
    }
  }, [scope, query]);

  const visibleRecipes = useMemo(
    () => recipes.filter((recipe) => recipeMatchesFilters(recipe, { scope, meal: mealFilter, quick: quickFilters })),
    [recipes, scope, mealFilter, quickFilters],
  );

  useEffect(() => {
    const onFavoriteChanged = (event: Event) => {
      const detail = (event as CustomEvent<{ recipeId: string; favorited: boolean }>).detail;
      if (!detail) return;
      setRecipes((current) => current.map((recipe) => recipe.id === detail.recipeId
        ? { ...recipe, favorited: detail.favorited }
        : recipe));
    };
    window.addEventListener(RECIPE_FAVORITE_EVENT, onFavoriteChanged);
    return () => window.removeEventListener(RECIPE_FAVORITE_EVENT, onFavoriteChanged);
  }, []);

  const toggleFavorite = async (recipe: RecipeRecord) => {
    if (favoritePendingIds.has(recipe.id)) return;
    const nextFavorite = !recipe.favorited;
    const updateFavorite = (favorited: boolean) => {
      setRecipes((current) => current.map((item) => item.id === recipe.id ? { ...item, favorited } : item));
      window.dispatchEvent(new CustomEvent(RECIPE_FAVORITE_EVENT, {
        detail: { recipeId: recipe.id, favorited },
      }));
    };
    setFavoritePendingIds((current) => new Set(current).add(recipe.id));
    updateFavorite(nextFavorite);
    try {
      await setRecipeFavorite(recipe.id, nextFavorite);
    } catch (error) {
      updateFavorite(Boolean(recipe.favorited));
      showGameToast(getErrorMessage(error, 'Não foi possível atualizar o favorito.'), { variant: 'error' });
    } finally {
      setFavoritePendingIds((current) => {
        const next = new Set(current);
        next.delete(recipe.id);
        return next;
      });
    }
  };

  useEffect(() => {
    const handle = window.setTimeout(() => void reload(), query ? 220 : 0);
    return () => {
      window.clearTimeout(handle);
      requestEpoch.current += 1;
    };
  }, [query, reload]);

  useEffect(() => {
    if (!createOpen || !foodQuery.trim()) {
      setFoodResults([]);
      return;
    }
    const handle = window.setTimeout(() => {
      void searchFoods(foodQuery)
        .then(setFoodResults)
        .catch(() => setFoodResults([]));
    }, 220);
    return () => window.clearTimeout(handle);
  }, [createOpen, foodQuery]);

  const resetCreateForm = () => {
    setName('');
    setMealTypes([]);
    setItems([]);
    setFoodQuery('');
    setFoodResults([]);
  };

  const saveRecipe = async () => {
    if (!name.trim()) {
      showGameToast('Informe o nome da receita.', { variant: 'warn' });
      return;
    }
    if (mealTypes.length === 0) {
      showGameToast('Escolha ao menos um tipo de refeição.', { variant: 'warn' });
      return;
    }
    if (items.length === 0) {
      showGameToast('Adicione ao menos um alimento.', { variant: 'warn' });
      return;
    }
    setSaving(true);
    try {
      const created = await createUserRecipe({
        name: name.trim(),
        servings: 1,
        meal_types: mealTypes,
        items: items.map((item, index) => ({
          food_id: item.food.id,
          quantity: item.quantity,
          position: index,
        })),
      });
      setCreateOpen(false);
      resetCreateForm();
      showGameToast('Receita criada.', { variant: 'success' });
      onOpenRecipe(created.id);
      void reload();
    } catch (error) {
      showGameToast(getErrorMessage(error, 'Não foi possível criar a receita.'), {
        variant: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  const trimmedQuery = query.trim();
  const heroText = trimmedQuery
    ? `Resultados para “${trimmedQuery}”.`
    : scope === 'favorites'
      ? 'Suas receitas favoritas, junto dos outros filtros.'
      : scope === 'mine'
        ? 'Combinações que você montou com o catálogo.'
        : 'Escolha uma ideia simples para o prato de agora.';
  const emptyTitle = scope === 'favorites'
    ? (quickFilters.size || mealFilter !== 'all' || trimmedQuery ? 'Nenhuma favorita combina com estes filtros' : 'Você ainda não salvou receitas favoritas')
    : scope === 'mine'
      ? 'Você ainda não criou receitas'
      : 'Nenhuma receita encontrada';
  const emptyCopy = scope === 'favorites' && quickFilters.size === 0 && mealFilter === 'all' && !trimmedQuery
    ? 'Toque na estrela de uma receita para encontrá-la aqui depois.'
    : 'Tente remover um filtro ou criar uma combinação com os alimentos do catálogo.';

  return (
    <div className="nutrition-recipes">
      <header className="nutrition-recipes-hero">
        {cooking ? (
          <div className="nutrition-recipes-hero__lottie" aria-hidden>
            <MiniErrorBoundary fallback={null}>
              <LottieView data={cooking} loop={!reduceMotion} contain />
            </MiniErrorBoundary>
          </div>
        ) : null}
        <div className="nutrition-recipes-hero__copy">
          <h3>Receitas</h3>
          <p>{heroText}</p>
        </div>
      </header>

      <label className="nutrition-search nutrition-recipes-search">
        <Search size={16} aria-hidden />
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Buscar receitas"
          aria-label="Buscar receitas"
        />
      </label>

      <div className="nutrition-recipes-scope" role="group" aria-label="Escopo das receitas">
        {RECIPE_SCOPES.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={scope === item.id}
            className={scope === item.id ? 'is-on' : undefined}
            onClick={() => setScope(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="nutrition-recipes-filters" role="group" aria-label="Tipo de refeição">
        {MEAL_FILTERS.map((item) => (
          <button key={item.id} type="button" aria-pressed={mealFilter === item.id}
            className={mealFilter === item.id ? 'is-on' : undefined} onClick={() => setMealFilter(item.id)}>
            {item.label}
          </button>
        ))}
      </div>

      <div className="nutrition-recipes-quick-filters" role="group" aria-label="Filtros adicionais">
        {QUICK_FILTERS.map((item) => (
          <button key={item.id} type="button" aria-pressed={quickFilters.has(item.id)}
            className={quickFilters.has(item.id) ? 'is-on' : undefined}
            onClick={() => setQuickFilters((current) => toggleRecipeQuickFilter(current, item.id))}>
            {item.label}
          </button>
        ))}
      </div>

      <div className="nutrition-recipes-results">
        {loading && <p className="nutrition-recipes-status">Carregando receitas…</p>}

        {!loading && visibleRecipes.length === 0 && (
          <section className="nutrition-empty nutrition-empty--recipes">
            <span className="nutrition-empty__icon" aria-hidden>
              <Plus size={20} />
            </span>
            <strong>{emptyTitle}</strong>
            <p>{emptyCopy}</p>
            {(scope !== 'all' || mealFilter !== 'all' || quickFilters.size > 0 || trimmedQuery) ? (
              <button type="button" className="nutrition-recipes-clear" onClick={() => {
                setScope('all');
                setMealFilter('all');
                setQuickFilters(new Set());
                setQuery('');
              }}>Limpar filtros</button>
            ) : null}
            <GameButton
              variant="secondary"
              className="nutrition-recipes-create"
              onClick={() => setCreateOpen(true)}
            >
              <Plus size={15} /> Criar receita
            </GameButton>
          </section>
        )}

        <ul className="nutrition-recipe-list">
          {visibleRecipes.map((recipe) => {
            const kcal = recipe.macros_per_serving
              ? `${Math.round(recipe.macros_per_serving.calories)} kcal`
              : null;
            const prep =
              recipe.prep_minutes != null ? `${recipe.prep_minutes} min` : null;
            const subtitle =
              prep || kcal
                ? null
                : recipe.source === 'user'
                  ? 'Sua receita'
                  : 'Receita Evolyn';

            return (
              <li key={recipe.id}>
                <article className="nutrition-recipe-card">
                  <button
                    type="button"
                    className="nutrition-recipe-card__main"
                    onClick={() => onOpenRecipe(recipe.id)}
                  >
                    <strong className="nutrition-recipe-card__title">{recipe.name}</strong>
                    <span className="nutrition-recipe-card__meta">
                      {prep ? (
                        <span>
                          <Clock size={12} aria-hidden /> {prep}
                        </span>
                      ) : null}
                      {kcal ? (
                        <span>
                          <Flame size={12} aria-hidden /> {kcal}
                          {recipe.macros_per_serving ? '/porção' : ''}
                        </span>
                      ) : null}
                      {recipe.tags.includes('preparar_antes') ? <span>Preparar antes</span> : null}
                      {recipe.tags.includes('componentes_ja_cozidos') ? <span>Usa ingredientes ja cozidos</span> : null}
                      {subtitle ? <span>{subtitle}</span> : null}
                    </span>
                  </button>
                  <button
                    type="button"
                    className={`nutrition-recipe-card__favorite${recipe.favorited ? ' is-on' : ''}`}
                    aria-label={recipe.favorited ? 'Remover dos favoritos' : 'Favoritar'}
                    aria-pressed={Boolean(recipe.favorited)}
                    disabled={favoritePendingIds.has(recipe.id)}
                    onClick={() => void toggleFavorite(recipe)}
                  >
                    <Star size={15} fill={recipe.favorited ? 'currentColor' : 'none'} />
                  </button>
                </article>
              </li>
            );
          })}
        </ul>
      </div>

      <GameButton
        variant="secondary"
        className="nutrition-recipes-create"
        onClick={() => setCreateOpen(true)}
      >
        <Plus size={15} aria-hidden /> Criar receita
      </GameButton>

      <AppSurface
        open={createOpen}
        onClose={() => {
          setCreateOpen(false);
          resetCreateForm();
        }}
        labelledBy="nutrition-create-recipe-title"
        showCloseButton
      >
        <h2 id="nutrition-create-recipe-title" className="text-base font-extrabold text-stone-800">
          Nova receita
        </h2>
        <label className="mt-3 block text-sm">
          Nome
          <input
            className="game-input mt-1 w-full"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ex.: Bowl de aveia"
          />
        </label>
        <div className="mt-3">
          <p className="nutrition-field-label">Tipos de refeição</p>
          <div
            className="nutrition-chip-row nutrition-recipe-meal-chips"
            role="group"
            aria-label="Tipos de refeição"
          >
            {MEAL_TYPE_ORDER.map((meal) => (
              <button
                key={meal}
                type="button"
                className={mealTypes.includes(meal) ? 'is-on' : undefined}
                aria-pressed={mealTypes.includes(meal)}
                onClick={() => setMealTypes((current) => toggleMealType(current, meal))}
              >
                {MEAL_TYPE_LABELS[meal]}
              </button>
            ))}
          </div>
        </div>
        <label className="mt-3 block text-sm">
          Buscar alimento
          <input
            className="game-input mt-1 w-full"
            value={foodQuery}
            onChange={(e) => setFoodQuery(e.target.value)}
            placeholder="Digite para adicionar"
          />
        </label>
        {foodResults.length > 0 && (
          <div className="nutrition-food-list">
            {foodResults.slice(0, 8).map((food) => (
              <button
                key={food.id}
                type="button"
                className="nutrition-food-row"
                onClick={() => {
                  setItems((prev) =>
                    prev.some((item) => item.food.id === food.id)
                      ? prev
                      : [...prev, { food, quantity: 1 }],
                  );
                  setFoodQuery('');
                  setFoodResults([]);
                }}
              >
                <span
                  className="nutrition-food-row__copy"
                  style={{ display: 'flex', gap: '0.45rem', alignItems: 'center' }}
                >
                  <FoodEmojiMark
                    emoji={food.emoji}
                    name={food.name}
                    name_fold={food.name_fold}
                    className="nutrition-food-row__emoji"
                  />
                  <span>
                    <strong>{food.name}</strong>
                    <small>{Math.round(food.calories)} kcal</small>
                  </span>
                </span>
              </button>
            ))}
          </div>
        )}
        {items.length > 0 && (
          <ul className="nutrition-recipe-ingredients">
            {items.map((item) => (
              <li key={item.food.id}>
                <span>
                  {item.food.name} · {item.quantity}×
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setItems((prev) => prev.filter((row) => row.food.id !== item.food.id))
                  }
                >
                  Remover
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-4 flex justify-end gap-2">
          <GameButton
            variant="ghost"
            className="!w-auto px-4"
            onClick={() => {
              setCreateOpen(false);
              resetCreateForm();
            }}
            disabled={saving}
          >
            Cancelar
          </GameButton>
          <GameButton
            className="!w-auto px-5"
            onClick={() => void saveRecipe()}
            disabled={saving}
          >
            Salvar
          </GameButton>
        </div>
      </AppSurface>
    </div>
  );
}
