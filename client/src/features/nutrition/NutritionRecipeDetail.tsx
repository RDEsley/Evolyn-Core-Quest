import { useEffect, useRef, useState } from 'react';
import { Clock3, CookingPot, ListChecks, Star, UtensilsCrossed } from 'lucide-react';
import { GameButton } from '@/components/ui/GameButton';
import { AppSurface } from '@/components/ui/AppSurface';
import { showGameToast } from '@/lib/game-toast';
import { getErrorMessage } from '@/lib/api-errors';
import { RECIPE_FAVORITE_EVENT } from './recipe-filters';
import { getRecipe, logRecipeAsMeal, setRecipeFavorite } from '@/lib/api/nutrition';
import {
  MEAL_TYPE_LABELS,
  MEAL_TYPE_ORDER,
  type MealType,
  type RecipeItemRecord,
  type RecipeRecord,
} from '@shared/nutrition';

const SERVING_OPTIONS = [0.5, 1, 1.5, 2] as const;
const DIFFICULTY_LABELS = { easy: 'Fácil', medium: 'Intermediário', hard: 'Avançado' } as const;
const numberFormat = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });

function ingredientAmount(item: RecipeItemRecord, recipe: RecipeRecord, servings: number): string {
  const scale = servings / Math.max(1, recipe.servings);
  if (item.grams != null) return `${numberFormat.format(item.grams * scale)} g`;
  const quantity = item.quantity * scale;
  const serving = item.food?.serving_description?.trim();
  if (!serving) return `${numberFormat.format(quantity)} ${quantity === 1 ? 'porção' : 'porções'}`;
  return quantity === 1 ? serving : `${numberFormat.format(quantity)} × ${serving}`;
}

export function NutritionRecipeDetail({
  recipeId,
  dayKey,
  onClose,
  onLogged,
}: {
  recipeId: string | null;
  dayKey: string;
  onClose: () => void;
  onLogged: () => void;
}) {
  const [recipe, setRecipe] = useState<RecipeRecord | null>(null);
  const [loading, setLoading] = useState(false);
  const [mealType, setMealType] = useState<MealType>('lunch');
  const [servings, setServings] = useState(1);
  const [logging, setLogging] = useState(false);
  const [favoriteBusy, setFavoriteBusy] = useState(false);
  const requestEpoch = useRef(0);
  const loggingRef = useRef(false);
  const favoriteBusyRef = useRef(false);
  const onCloseRef = useRef(onClose);
  const onLoggedRef = useRef(onLogged);

  useEffect(() => {
    onCloseRef.current = onClose;
    onLoggedRef.current = onLogged;
  }, [onClose, onLogged]);

  useEffect(() => {
    const epoch = ++requestEpoch.current;
    loggingRef.current = false;
    favoriteBusyRef.current = false;
    setLogging(false);
    setFavoriteBusy(false);
    setRecipe(null);
    setServings(1);
    if (!recipeId) {
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    void getRecipe(recipeId, { signal: controller.signal })
      .then((next) => {
        if (epoch === requestEpoch.current) {
          setRecipe(next);
          const preferred = next.meal_types[0];
          setMealType(preferred ?? 'lunch');
        }
      })
      .catch((error) => {
        if (epoch === requestEpoch.current) {
          showGameToast(getErrorMessage(error, 'Receita indisponível.'), { variant: 'error' });
          onCloseRef.current();
        }
      })
      .finally(() => {
        if (epoch === requestEpoch.current) setLoading(false);
      });
    return () => {
      requestEpoch.current += 1;
      controller.abort();
    };
  }, [recipeId]);

  const logMeal = async () => {
    if (!recipe || loggingRef.current) return;
    const epoch = requestEpoch.current;
    loggingRef.current = true;
    setLogging(true);
    try {
      await logRecipeAsMeal(recipe.id, {
        meal_type: mealType,
        day_key: dayKey,
        servings,
      });
      showGameToast('Receita registrada na refeição.', { variant: 'success' });
      onLoggedRef.current();
      if (epoch === requestEpoch.current) onCloseRef.current();
    } catch (error) {
      showGameToast(getErrorMessage(error, 'Não foi possível registrar a receita.'), {
        variant: 'error',
      });
    } finally {
      if (epoch === requestEpoch.current) {
        loggingRef.current = false;
        setLogging(false);
      }
    }
  };

  const toggleFavorite = async () => {
    if (!recipe || favoriteBusyRef.current) return;
    const epoch = requestEpoch.current;
    const previousFavorite = Boolean(recipe.favorited);
    const nextFavorite = !recipe.favorited;
    favoriteBusyRef.current = true;
    setFavoriteBusy(true);
    setRecipe((current) => current ? { ...current, favorited: nextFavorite } : current);
    window.dispatchEvent(new CustomEvent(RECIPE_FAVORITE_EVENT, {
      detail: { recipeId: recipe.id, favorited: nextFavorite },
    }));
    try {
      await setRecipeFavorite(recipe.id, nextFavorite);
    } catch (error) {
      if (epoch === requestEpoch.current) {
        setRecipe((current) => current ? { ...current, favorited: previousFavorite } : current);
      }
      window.dispatchEvent(new CustomEvent(RECIPE_FAVORITE_EVENT, {
        detail: { recipeId: recipe.id, favorited: previousFavorite },
      }));
      showGameToast(getErrorMessage(error, 'Não foi possível atualizar o favorito.'), { variant: 'error' });
    } finally {
      if (epoch === requestEpoch.current) {
        favoriteBusyRef.current = false;
        setFavoriteBusy(false);
      }
    }
  };

  const macros = recipe?.macros_per_serving;

  return (
    <AppSurface
      open={Boolean(recipeId)}
      onClose={onClose}
      labelledBy="nutrition-recipe-detail-title"
      className="nutrition-recipe-workspace"
      coverNavigation
      showCloseButton
      closeButtonLabel="Fechar receita"
    >
      <div className="nutrition-recipe-detail">
        <header className="nutrition-recipe-detail__head">
          <div className="min-w-0">
            <p className="nutrition-recipe-detail__eyebrow"><CookingPot size={14} aria-hidden /> Receita</p>
            <h2 id="nutrition-recipe-detail-title">
              {loading ? 'Carregando receita…' : (recipe?.name ?? 'Receita')}
            </h2>
            {recipe?.description && <p className="nutrition-recipe-detail__description">{recipe.description}</p>}
          </div>
          <div className="nutrition-recipe-detail__head-actions">
            {recipe && (
              <button
                type="button"
                className="game-icon-btn"
                aria-label={recipe.favorited ? 'Remover dos favoritos' : 'Adicionar aos favoritos'}
                aria-pressed={Boolean(recipe.favorited)}
                disabled={favoriteBusy}
                onClick={() => void toggleFavorite()}
              >
                <Star size={18} fill={recipe.favorited ? 'currentColor' : 'none'} />
              </button>
            )}
          </div>
        </header>

        {loading ? <p className="nutrition-recipe-detail__loading" role="status">Carregando ingredientes e preparo…</p> : null}

        {recipe && (
          <>
            <div className="nutrition-recipe-detail__meta" aria-label="Informações da receita">
              <span><Clock3 size={15} aria-hidden /> {recipe.prep_minutes != null ? `${recipe.prep_minutes} min` : 'Tempo não informado'}</span>
              <span>{DIFFICULTY_LABELS[recipe.difficulty]}</span>
              <span>{recipe.servings} porç{recipe.servings === 1 ? 'ão' : 'ões'}</span>
              {recipe.tags.slice(0, 4).map((tag) => <span key={tag}>{tag.replace(/_/g, ' ')}</span>)}
            </div>

            {macros && (
              <section className="nutrition-recipe-detail__macros" aria-label="Macros por porção">
                <strong>{Math.round(macros.calories)} <small>kcal / porção</small></strong>
                <span>Proteína {Math.round(macros.protein_g)} g</span>
                <span>Carboidratos {Math.round(macros.carbs_g)} g</span>
                <span>Gorduras {Math.round(macros.fat_g)} g</span>
              </section>
            )}

            <section className="nutrition-recipe-detail__section" aria-labelledby="recipe-ingredients-title">
              <h3 id="recipe-ingredients-title"><ListChecks size={18} aria-hidden /> Ingredientes</h3>
              {recipe.items?.length ? (
                <ul className="nutrition-recipe-detail__ingredients">
                  {recipe.items.map((item) => (
                    <li key={item.id}>
                      <span><strong>{item.food?.name ?? 'Alimento'}</strong><small>{ingredientAmount(item, recipe, servings)}{item.note ? ` · ${item.note}` : ''}</small></span>
                      {item.macros && <small className="nutrition-recipe-detail__ingredient-kcal">{Math.round(item.macros.calories * (servings / Math.max(1, recipe.servings)))} kcal</small>}
                    </li>
                  ))}
                </ul>
              ) : <p className="nutrition-recipe-detail__empty">Esta ficha ainda não tem ingredientes cadastrados.</p>}
            </section>

            <section className="nutrition-recipe-detail__section" aria-labelledby="recipe-steps-title">
              <h3 id="recipe-steps-title"><CookingPot size={18} aria-hidden /> Modo de preparo</h3>
              {recipe.instructions.length > 0 ? (
                <ol className="nutrition-recipe-detail__steps">
                  {recipe.instructions.map((instruction, index) => <li key={`${index}-${instruction}`}><span>{index + 1}</span><p>{instruction}</p></li>)}
                </ol>
              ) : <p className="nutrition-recipe-detail__empty">O modo de preparo ainda não foi informado para esta receita.</p>}
            </section>

            <div className="nutrition-recipe-detail__log">
              <label>
                <span><UtensilsCrossed size={15} aria-hidden /> Refeição</span>
                <select className="game-input" value={mealType} onChange={(event) => setMealType(event.target.value as MealType)}>
                  {MEAL_TYPE_ORDER.map((meal) => <option key={meal} value={meal}>{MEAL_TYPE_LABELS[meal]}</option>)}
                </select>
              </label>
              <div>
                <p>Porções que você comeu</p>
                <div className="nutrition-serving-row" role="group" aria-label="Quantidade de porções">
                  {SERVING_OPTIONS.map((value) => (
                    <button key={value} type="button" className={servings === value ? 'is-on' : undefined} aria-pressed={servings === value} onClick={() => setServings(value)}>
                      {numberFormat.format(value)}
                    </button>
                  ))}
                </div>
              </div>
              <GameButton onClick={() => void logMeal()} disabled={logging}>
                {logging ? 'Registrando…' : 'Registrar refeição'}
              </GameButton>
            </div>
          </>
        )}
      </div>
    </AppSurface>
  );
}
