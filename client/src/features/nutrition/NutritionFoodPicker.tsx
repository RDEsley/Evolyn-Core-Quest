import { useEffect, useRef, useState } from 'react';
import { Check, Search, ShoppingBasket, Star, Zap } from 'lucide-react';
import { GameButton } from '@/components/ui/GameButton';
import { AppSurface } from '@/components/ui/AppSurface';
import { showGameToast } from '@/lib/game-toast';
import { getErrorMessage } from '@/lib/api-errors';
import {
  getFoodComponents,
  listFavoriteFoods,
  listFrequentFoods,
  listRecentFoods,
  logMealBatch,
  searchFoods,
  setFoodFavorite,
} from '@/lib/api/nutrition';
import {
  MEAL_TYPE_LABELS,
  MEAL_TYPE_ORDER,
  looksLikeCompositeFoodName,
  mealComposerLineFromFood,
  type FoodRecord,
  type MealComposerLine,
  type MealType,
} from '@shared/nutrition';
import { NutritionFoodEditor } from './NutritionFoodEditor';
import { NutritionMealComposer } from './NutritionMealComposer';
import { FoodEmojiMark } from './FoodEmojiMark';

const PORTION_PRESETS = [0.5, 1, 1.5, 2] as const;
const LAST_QTY_PREFIX = 'evolyn:nutrition:last-qty:';

type BasketLine = { food: FoodRecord; quantity: number };

function readLastQty(foodId: string): number {
  try {
    const raw = localStorage.getItem(`${LAST_QTY_PREFIX}${foodId}`);
    if (raw == null) return 1;
    const value = Number(raw);
    return Number.isFinite(value) && value > 0 ? value : 1;
  } catch {
    return 1;
  }
}

function writeLastQty(foodId: string, quantity: number) {
  try {
    localStorage.setItem(`${LAST_QTY_PREFIX}${foodId}`, String(quantity));
  } catch {
    /* ignore */
  }
}

export function NutritionFoodPicker({
  open,
  dayKey,
  mealType,
  onMealTypeChange,
  onClose,
  onLogged,
}: {
  open: boolean;
  dayKey: string;
  mealType: MealType;
  onMealTypeChange: (meal: MealType) => void;
  onClose: () => void;
  onLogged: () => void;
}) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<FoodRecord[]>([]);
  const [recent, setRecent] = useState<FoodRecord[]>([]);
  const [favorites, setFavorites] = useState<FoodRecord[]>([]);
  const [frequent, setFrequent] = useState<FoodRecord[]>([]);
  const [basket, setBasket] = useState<BasketLine[]>([]);
  const [activeBasketFoodId, setActiveBasketFoodId] = useState<string | null>(null);
  const [logging, setLogging] = useState(false);
  const [loggedFlash, setLoggedFlash] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [favoriteOverrides, setFavoriteOverrides] = useState<Record<string, boolean>>({});
  const [favoriteBusyIds, setFavoriteBusyIds] = useState<Set<string>>(() => new Set());
  const [quickBusyIds, setQuickBusyIds] = useState<Set<string>>(() => new Set());
  const [compositeOpen, setCompositeOpen] = useState(false);
  const [compositeParent, setCompositeParent] = useState<FoodRecord | null>(null);
  const [compositeLines, setCompositeLines] = useState<MealComposerLine[]>([]);
  const favoriteBusyRef = useRef(new Set<string>());
  const quickBusyRef = useRef(new Set<string>());
  const compositeBusyRef = useRef(false);

  useEffect(() => {
    if (!open) {
      setQuery('');
      setBasket([]);
      setActiveBasketFoodId(null);
      setLoggedFlash(false);
      return;
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const handle = window.setTimeout(() => {
      void (async () => {
        try {
          if (!query.trim()) {
            const [r, f, freq] = await Promise.all([
              listRecentFoods(),
              listFavoriteFoods(),
              listFrequentFoods(mealType),
            ]);
            if (cancelled) return;
            setRecent(r);
            setFavorites(f);
            setFrequent(freq);
            setResults([]);
            return;
          }
          const nextResults = await searchFoods(query);
          if (!cancelled) setResults(nextResults);
        } catch (error) {
          if (!cancelled) {
            showGameToast(getErrorMessage(error, 'Busca indisponível.'), { variant: 'error' });
          }
        }
      })();
    }, 220);
    return () => {
      cancelled = true;
      window.clearTimeout(handle);
    };
  }, [open, query, mealType]);

  const favoriteIds = new Set(favorites.map((item) => item.id));
  const frequentOnly = frequent.filter((item) => !favoriteIds.has(item.id));
  const recentOnly = recent.filter(
    (item) => !favoriteIds.has(item.id) && !frequentOnly.some((row) => row.id === item.id),
  );

  const activeLine = basket.find((line) => line.food.id === activeBasketFoodId) ?? null;

  const finishLogged = () => {
    setLoggedFlash(true);
    window.setTimeout(() => {
      setLoggedFlash(false);
      setBasket([]);
      setActiveBasketFoodId(null);
      onClose();
      onLogged();
    }, 420);
  };

  const addSimpleToBasket = (food: FoodRecord) => {
    const defaultQty = readLastQty(food.id);
    setBasket((lines) => {
      const existing = lines.find((line) => line.food.id === food.id);
      if (existing) {
        setActiveBasketFoodId(food.id);
        return lines;
      }
      return [...lines, { food, quantity: defaultQty }];
    });
    setActiveBasketFoodId(food.id);
  };

  const openComposite = async (food: FoodRecord) => {
    if (compositeBusyRef.current) return;
    compositeBusyRef.current = true;
    try {
      const resolved = await getFoodComponents(food.id);
      if (!resolved.composite || resolved.components.length < 2) {
        addSimpleToBasket(food);
        return;
      }
      setCompositeParent(food);
      setCompositeLines(
        resolved.components.map(({ food: component, quantity }) =>
          mealComposerLineFromFood(component, quantity, {
            from_composite: true,
            composite_parent_id: food.id,
          }),
        ),
      );
      setCompositeOpen(true);
    } catch (error) {
      showGameToast(getErrorMessage(error, 'Não foi possível abrir o composto.'), {
        variant: 'error',
      });
      addSimpleToBasket(food);
    } finally {
      compositeBusyRef.current = false;
    }
  };

  const addToBasket = (food: FoodRecord) => {
    if (looksLikeCompositeFoodName(food.name)) {
      void openComposite(food);
      return;
    }
    addSimpleToBasket(food);
  };

  const setBasketQuantity = (foodId: string, quantity: number) => {
    const safe = Number.isFinite(quantity) && quantity > 0 ? quantity : 1;
    writeLastQty(foodId, safe);
    setBasket((lines) =>
      lines.map((line) => (line.food.id === foodId ? { ...line, quantity: safe } : line)),
    );
  };

  const removeFromBasket = (foodId: string) => {
    setBasket((lines) => lines.filter((line) => line.food.id !== foodId));
    setActiveBasketFoodId((current) => (current === foodId ? null : current));
  };

  const confirmBatch = async () => {
    if (basket.length === 0 || logging) return;
    setLogging(true);
    try {
      for (const line of basket) {
        writeLastQty(line.food.id, line.quantity);
      }
      const { queued } = await logMealBatch({
        meal_type: mealType,
        day_key: dayKey,
        items: basket.map((line) => ({
          food_id: line.food.id,
          quantity: line.quantity,
        })),
      });
      const count = basket.length;
      showGameToast(
        queued
          ? 'Sem internet: refeição guardada. Ela é enviada quando a conexão voltar.'
          : count === 1 ? 'Alimento registrado.' : `${count} alimentos registrados.`,
        { variant: queued ? 'info' : 'success' },
      );
      finishLogged();
    } catch (error) {
      showGameToast(getErrorMessage(error, 'Não foi possível registrar.'), { variant: 'error' });
    } finally {
      setLogging(false);
    }
  };

  const quickLog = async (food: FoodRecord) => {
    if (quickBusyRef.current.has(food.id) || logging) return;
    quickBusyRef.current.add(food.id);
    setQuickBusyIds((ids) => new Set(ids).add(food.id));
    try {
      const { queued } = await logMealBatch({
        meal_type: mealType,
        day_key: dayKey,
        items: [{ food_id: food.id, quantity: readLastQty(food.id) }],
      });
      writeLastQty(food.id, readLastQty(food.id));
      showGameToast(
        queued ? `Sem internet: ${food.name} guardado para enviar depois.` : `${food.name} registrado.`,
        { variant: queued ? 'info' : 'success' },
      );
      finishLogged();
    } catch (error) {
      showGameToast(getErrorMessage(error, 'Não foi possível registrar.'), { variant: 'error' });
    } finally {
      quickBusyRef.current.delete(food.id);
      setQuickBusyIds((ids) => {
        const next = new Set(ids);
        next.delete(food.id);
        return next;
      });
    }
  };

  const toggleFavorite = async (food: FoodRecord) => {
    if (favoriteBusyRef.current.has(food.id)) return;
    favoriteBusyRef.current.add(food.id);
    const current = favoriteOverrides[food.id] ?? Boolean(food.favorited);
    const nextFavorite = !current;
    setFavoriteBusyIds((ids) => new Set(ids).add(food.id));
    setFavoriteOverrides((overrides) => ({ ...overrides, [food.id]: nextFavorite }));
    setFavorites((items) =>
      nextFavorite
        ? [{ ...food, favorited: true }, ...items.filter((item) => item.id !== food.id)]
        : items.filter((item) => item.id !== food.id),
    );
    try {
      await setFoodFavorite(food.id, nextFavorite);
      const apply = (item: FoodRecord) =>
        item.id === food.id ? { ...item, favorited: nextFavorite } : item;
      setResults((items) => items.map(apply));
      setRecent((items) => items.map(apply));
      setFrequent((items) => items.map(apply));
      setFavoriteOverrides((overrides) => {
        const next = { ...overrides };
        delete next[food.id];
        return next;
      });
    } catch (error) {
      setFavorites((items) => {
        const withoutFood = items.filter((item) => item.id !== food.id);
        return current ? [{ ...food, favorited: true }, ...withoutFood] : withoutFood;
      });
      setFavoriteOverrides((overrides) => {
        const next = { ...overrides };
        delete next[food.id];
        return next;
      });
      showGameToast(getErrorMessage(error, 'Não foi possível atualizar o favorito.'), {
        variant: 'error',
      });
    } finally {
      favoriteBusyRef.current.delete(food.id);
      setFavoriteBusyIds((ids) => {
        const next = new Set(ids);
        next.delete(food.id);
        return next;
      });
    }
  };

  const renderFoodRow = (food: FoodRecord) => {
    const isFavorite = favoriteOverrides[food.id] ?? Boolean(food.favorited);
    const inBasket = basket.some((line) => line.food.id === food.id);
    return (
      <article
        key={food.id}
        className={`nutrition-food-row${inBasket ? ' is-in-basket' : ''}`}
      >
        <button
          type="button"
          className="nutrition-food-row__main"
          onClick={() => addToBasket(food)}
        >
          <FoodEmojiMark
            className="nutrition-food-row__emoji"
            emoji={food.emoji}
            name={food.name}
            name_fold={food.name_fold}
          />
          <span className="nutrition-food-row__copy">
            <strong>{food.name}</strong>
            <small>
              {food.serving_description} · {Math.round(food.calories)} kcal · P
              {Math.round(food.protein_g)}/C{Math.round(food.carbs_g)}/G
              {Math.round(food.fat_g)}
            </small>
          </span>
        </button>
        <button
          type="button"
          className="nutrition-food-row__quick"
          aria-label={`Registrar ${food.name} agora`}
          disabled={quickBusyIds.has(food.id)}
          onClick={() => void quickLog(food)}
        >
          <Zap size={13} />
        </button>
        <button
          type="button"
          className="nutrition-food-row__favorite"
          aria-label={isFavorite ? 'Remover favorito' : 'Favoritar'}
          aria-pressed={isFavorite}
          disabled={favoriteBusyIds.has(food.id)}
          onClick={() => void toggleFavorite(food)}
        >
          <Star size={14} fill={isFavorite ? 'currentColor' : 'none'} />
        </button>
      </article>
    );
  };

  return (
    <>
      <AppSurface
        open={open}
        onClose={onClose}
        labelledBy="nutrition-food-picker-title"
        showCloseButton
      >
        <h2 id="nutrition-food-picker-title" className="ev-title-sm">
          Adicionar alimento
        </h2>
        <p className="nutrition-picker-caption mt-1">
          {MEAL_TYPE_LABELS[mealType]} · toque para adicionar à cesta
        </p>

        {loggedFlash ? (
          <div className="nutrition-log-feedback" role="status">
            <Check size={22} aria-hidden />
            <strong>Registrado</strong>
          </div>
        ) : null}

        <label className="nutrition-search mt-3">
          <Search size={15} aria-hidden />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Ex.: arroz, ovo, banana"
            autoComplete="off"
            autoFocus={false}
          />
        </label>

        <label className="text-sm mt-2 block">
          Refeição
          <select
            className="game-input mt-1 w-full"
            value={mealType}
            onChange={(e) => onMealTypeChange(e.target.value as MealType)}
          >
            {MEAL_TYPE_ORDER.map((meal) => (
              <option key={meal} value={meal}>
                {MEAL_TYPE_LABELS[meal]}
              </option>
            ))}
          </select>
        </label>

        {!query.trim() && favorites.length > 0 && (
          <div className="nutrition-fav-strip" aria-label="Favoritos">
            <p className="nutrition-picker-caption">
              <Star size={12} aria-hidden /> Favoritos
            </p>
            <div className="nutrition-fav-strip__chips">
              {favorites.slice(0, 8).map((food) => (
                <button
                  key={`fav-chip-${food.id}`}
                  type="button"
                  className="nutrition-fav-chip"
                  onClick={() => addToBasket(food)}
                >
                  <FoodEmojiMark
                    className="nutrition-food-row__emoji nutrition-food-row__emoji--inline"
                    emoji={food.emoji}
                    name={food.name}
                    name_fold={food.name_fold}
                  />
                  <span>{food.name}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        <div className={`nutrition-food-list${basket.length > 0 ? ' has-basket' : ''}`}>
          {query.trim() ? (
            <>
              <p className="nutrition-picker-caption">Resultados</p>
              {results.map((food) => renderFoodRow(food))}
              {results.length === 0 ? (
                <p className="nutrition-empty-inline">Nenhum alimento por aqui ainda.</p>
              ) : null}
            </>
          ) : (
            <>
              {frequentOnly.length > 0 ? (
                <>
                  <p className="nutrition-picker-caption">
                    Frequentes em {MEAL_TYPE_LABELS[mealType].toLowerCase()}
                  </p>
                  {frequentOnly.map((food) => renderFoodRow(food))}
                </>
              ) : null}
              {recentOnly.length > 0 ? (
                <>
                  <p className="nutrition-picker-caption">Recentes</p>
                  {recentOnly.map((food) => renderFoodRow(food))}
                </>
              ) : null}
              {favorites.length === 0 && frequentOnly.length === 0 && recentOnly.length === 0 ? (
                <p className="nutrition-empty-inline">Nenhum alimento por aqui ainda.</p>
              ) : null}
            </>
          )}
        </div>

        <GameButton variant="ghost" className="mt-2" onClick={() => setCreateOpen(true)}>
          Criar alimento próprio
        </GameButton>

        {basket.length > 0 ? (
          <div className="nutrition-basket" aria-label="Cesta de alimentos">
            <header className="nutrition-basket__head">
              <ShoppingBasket size={15} aria-hidden />
              <strong>
                {basket.length} {basket.length === 1 ? 'item' : 'itens'}
              </strong>
            </header>
            <ul className="nutrition-basket__list">
              {basket.map((line) => (
                <li key={line.food.id}>
                  <button
                    type="button"
                    className={
                      activeBasketFoodId === line.food.id
                        ? 'nutrition-basket__line is-active'
                        : 'nutrition-basket__line'
                    }
                    onClick={() => setActiveBasketFoodId(line.food.id)}
                  >
                    <FoodEmojiMark
                      className="nutrition-food-row__emoji nutrition-food-row__emoji--inline"
                      emoji={line.food.emoji}
                      name={line.food.name}
                      name_fold={line.food.name_fold}
                    />
                    <span>
                      <strong>{line.food.name}</strong>
                      <small>{line.quantity}× · {line.food.serving_description}</small>
                    </span>
                  </button>
                  <button
                    type="button"
                    className="nutrition-basket__remove"
                    aria-label={`Remover ${line.food.name}`}
                    onClick={() => removeFromBasket(line.food.id)}
                  >
                    ×
                  </button>
                </li>
              ))}
            </ul>

            {activeLine ? (
              <div className="nutrition-basket__portions">
                <p className="nutrition-picker-caption">Porções · {activeLine.food.serving_description}</p>
                <div className="nutrition-basket__chips">
                  {PORTION_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      className={
                        activeLine.quantity === preset ? 'is-on' : undefined
                      }
                      onClick={() => setBasketQuantity(activeLine.food.id, preset)}
                    >
                      {preset}×
                    </button>
                  ))}
                </div>
                <label className="text-sm">
                  Manual
                  <input
                    className="game-input mt-1 w-full"
                    type="number"
                    min={0.25}
                    step={0.25}
                    value={activeLine.quantity}
                    onChange={(e) =>
                      setBasketQuantity(activeLine.food.id, Number(e.target.value))
                    }
                  />
                </label>
              </div>
            ) : null}

            <GameButton
              className="nutrition-basket__submit"
              onClick={() => void confirmBatch()}
              disabled={logging}
            >
              {logging
                ? 'Registrando…'
                : `Registrar ${basket.length} ${basket.length === 1 ? 'item' : 'itens'}`}
            </GameButton>
          </div>
        ) : null}
      </AppSurface>

      <NutritionFoodEditor
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={(food) => {
          setCreateOpen(false);
          addToBasket(food);
        }}
      />

      <NutritionMealComposer
        open={compositeOpen}
        title={compositeParent ? compositeParent.name : 'Alimento composto'}
        subtitle="Ajuste cada componente. Os macros vêm só dos itens — sem duplicar."
        initialLines={compositeLines}
        confirmLabel="Adicionar à cesta"
        onClose={() => {
          setCompositeOpen(false);
          setCompositeParent(null);
          setCompositeLines([]);
        }}
        onConfirm={(lines) => {
          setBasket((current) => {
            const next = [...current];
            for (const line of lines) {
              if (!line.food_id) continue;
              const existing = next.find((row) => row.food.id === line.food_id);
              if (existing) {
                existing.quantity += line.quantity;
                continue;
              }
              next.push({
                food: {
                  id: line.food_id,
                  name: line.name,
                  name_fold: line.name_fold ?? '',
                  source: 'global',
                  owner_user_id: null,
                  brand: null,
                  serving_description: line.serving_description ?? '1 porção',
                  serving_grams: null,
                  calories: line.calories ?? 0,
                  protein_g: line.protein_g ?? 0,
                  carbs_g: line.carbs_g ?? 0,
                  fat_g: line.fat_g ?? 0,
                  fiber_g: null,
                  sodium_mg: null,
                  verified: false,
                  emoji: line.emoji ?? null,
                  archived_at: null,
                  created_at: '',
                  updated_at: '',
                  favorited: false,
                },
                quantity: line.quantity,
              });
            }
            return next;
          });
          const last = lines.at(-1);
          if (last?.food_id) setActiveBasketFoodId(last.food_id);
          showGameToast('Componentes adicionados à cesta.', { variant: 'success' });
        }}
      />
    </>
  );
}
