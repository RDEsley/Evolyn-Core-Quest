import { useCallback, useEffect, useRef, useState } from 'react';
import { Clock, Flame, Plus, Search, Star } from 'lucide-react';
import { useReducedMotion } from 'framer-motion';
import { GameButton } from '@/components/ui/GameButton';
import { LottieView } from '@/components/ui/LottieView';
import { MiniErrorBoundary } from '@/components/ui/MiniErrorBoundary';
import { Modal } from '@/components/ui/Modal';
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

type RecipeFilter =
  | 'all'
  | 'ate10'
  | 'ate20'
  | 'sem_fogao'
  | 'cafe'
  | 'almoco'
  | 'lanches'
  | 'outro'
  | 'vegetariana'
  | 'favoritas'
  | 'minhas';

const FILTERS: Array<{ id: RecipeFilter; label: string }> = [
  { id: 'all', label: 'Todas' },
  { id: 'ate10', label: 'At? 10 min' },
  { id: 'ate20', label: 'At? 20 min' },
  { id: 'sem_fogao', label: 'Sem fog?o' },
  { id: 'cafe', label: 'Café' },
  { id: 'almoco', label: 'Almoço/Jantar' },
  { id: 'lanches', label: 'Lanches' },
  { id: 'outro', label: 'Outro' },
  { id: 'vegetariana', label: 'Vegetariana' },
  { id: 'favoritas', label: 'Favoritas' },
  { id: 'minhas', label: 'Minhas' },
];

/**
 * Outro rule: recipes tagged only with `other` show under Outro / Todas.
 * They do not auto-enter Plano do dia main slots (breakfast/lunch/…).
 * They remain usable when registering free-form as Outro via the food picker.
 */
function matchesFilter(recipe: RecipeRecord, filter: RecipeFilter): boolean {
  if (filter === 'all') return true;
  if (filter === 'ate10') return recipe.prep_minutes != null && recipe.prep_minutes <= 10;
  if (filter === 'ate20') return recipe.prep_minutes != null && recipe.prep_minutes <= 20;
  if (filter === 'sem_fogao') return recipe.tags.includes('sem_cozimento') || recipe.tags.includes('sem_fogao');
  if (filter === 'cafe') return recipe.meal_types.includes('breakfast');
  if (filter === 'almoco') {
    return recipe.meal_types.includes('lunch') || recipe.meal_types.includes('dinner');
  }
  if (filter === 'lanches') {
    return recipe.meal_types.includes('snack') || recipe.meal_types.includes('supper');
  }
  if (filter === 'outro') return recipe.meal_types.includes('other');
  if (filter === 'vegetariana') {
    return recipe.tags.includes('vegetariano') || recipe.tags.includes('vegano');
  }
  if (filter === 'favoritas') return Boolean(recipe.favorited);
  if (filter === 'minhas') return recipe.source === 'user';
  return true;
}

function heroMessage(filter: RecipeFilter, query: string): string {
  const trimmed = query.trim();
  if (trimmed) return `Resultados para “${trimmed}”.`;
  if (filter === 'favoritas') return 'Suas favoritas, a um toque.';
  if (filter === 'minhas') return 'Combinações que você montou com o catálogo.';
  if (filter === 'ate10') return 'Receitas com preparo de at? 10 minutos.';
  if (filter === 'ate20') return 'Receitas com preparo de at? 20 minutos.';
  if (filter === 'sem_fogao') return 'Op??es que n?o precisam ir ao fog?o.';
  if (filter === 'vegetariana') return 'Opções vegetarianas e veganas.';
  if (filter === 'outro') return 'Receitas livres — use ao registrar como Outro.';
  return 'Ideias leves para montar o prato do dia.';
}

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
  const [filter, setFilter] = useState<RecipeFilter>('all');
  const [query, setQuery] = useState('');
  const [recipes, setRecipes] = useState<RecipeRecord[]>([]);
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
      const params =
        filter === 'favoritas'
          ? { favorites: true as const }
          : filter === 'minhas'
            ? { source: 'user' as const }
            : filter === 'cafe'
              ? { meal_type: 'breakfast' as MealType }
              : filter === 'lanches'
                ? { meal_type: 'snack' as MealType }
                : filter === 'outro'
                  ? { meal_type: 'other' as MealType }
                  : filter === 'vegetariana'
                    ? { tag: 'vegetariano' }
                    : filter === 'sem_fogao'
                      ? { tag: 'sem_cozimento' }
                      : query.trim()
                        ? { q: query.trim() }
                        : undefined;
      if (query.trim() && params && !('q' in params)) Object.assign(params, { q: query.trim() });
      const list = await listRecipes(params);
      if (epoch === requestEpoch.current) {
        setRecipes(list.filter((recipe) => matchesFilter(recipe, filter)));
      }
    } catch (error) {
      showGameToast(getErrorMessage(error, 'Não foi possível carregar receitas.'), {
        variant: 'error',
      });
      if (epoch === requestEpoch.current) setRecipes([]);
    } finally {
      if (epoch === requestEpoch.current) setLoading(false);
    }
  }, [filter, query]);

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
          <p>{heroMessage(filter, query)}</p>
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

      <div className="nutrition-recipes-filters" role="tablist" aria-label="Filtros de receitas">
        {FILTERS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={filter === item.id}
            className={filter === item.id ? 'is-on' : undefined}
            onClick={() => setFilter(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="nutrition-recipes-results">
        {loading && <p className="nutrition-recipes-status">Carregando receitas…</p>}

        {!loading && recipes.length === 0 && (
          <section className="nutrition-empty nutrition-empty--recipes">
            <span className="nutrition-empty__icon" aria-hidden>
              <Plus size={20} />
            </span>
            <strong>
              {query ? 'Nenhuma receita encontrada' : 'Sua próxima receita começa aqui'}
            </strong>
            <p>
              {query
                ? 'Tente outro termo ou remova alguns filtros.'
                : 'Crie uma combinação com os alimentos do catálogo.'}
            </p>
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
          {recipes.map((recipe) => {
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
                    onClick={() => {
                      void setRecipeFavorite(recipe.id, !recipe.favorited).then(() => {
                        setRecipes((prev) =>
                          prev.map((item) =>
                            item.id === recipe.id
                              ? { ...item, favorited: !recipe.favorited }
                              : item,
                          ),
                        );
                      });
                    }}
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

      <Modal
        open={createOpen}
        onClose={() => {
          setCreateOpen(false);
          resetCreateForm();
        }}
        labelledBy="nutrition-create-recipe-title"
        variant="wide"
        autoFocus={false}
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
      </Modal>
    </div>
  );
}
