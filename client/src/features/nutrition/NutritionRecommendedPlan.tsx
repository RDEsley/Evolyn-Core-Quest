import { useMemo, useState } from 'react';
import { Check, ChefHat, Pin, RefreshCw, Sparkles } from 'lucide-react';
import { showGameToast } from '@/lib/game-toast';
import { getErrorMessage } from '@/lib/api-errors';
import {
  createFoodLogsBatch,
  pinRecommendedFood,
  searchFoods,
  swapRecommendedMeal,
} from '@/lib/api/nutrition';
import {
  MEAL_TYPE_LABELS,
  type MealPlanDaySummary,
  type MealPlanSuggestion,
  type MealType,
  type NutritionProfile,
  type RecipeRecord,
} from '@shared/nutrition';
import { getTodaySaoPaulo } from '@shared/utils/timezone';
import { FoodEmojiMark } from './FoodEmojiMark';

const FOOD_PREVIEW_LIMIT = 4;

function mealTime(profile: NutritionProfile, mealType: MealType): string | null {
  return (
    profile.preferences.meal_reminders?.find((row) => row.meal_type === mealType && row.enabled)
      ?.time ?? null
  );
}

function formatFoodPreview(foods: MealPlanSuggestion['foods']) {
  const visible = foods.slice(0, FOOD_PREVIEW_LIMIT);
  const hidden = Math.max(0, foods.length - visible.length);
  return { visible, hidden };
}

export function NutritionRecommendedPlan({
  plan,
  summary,
  profile,
  recipeSuggestion,
  skippedMeals,
  onProfileChange,
  onLogged,
  onOpenRecipe,
  onOpenMeal,
  onSkip,
  onUndoSkip,
  skipBusyMeals,
  dayMeals,
}: {
  plan: MealPlanSuggestion[];
  summary: MealPlanDaySummary;
  profile: NutritionProfile;
  recipeSuggestion?: RecipeRecord | null;
  skippedMeals?: MealType[];
  onProfileChange: (next: NutritionProfile) => void;
  onLogged: () => void;
  onOpenRecipe?: (id: string) => void;
  onOpenMeal?: (meal: MealType) => void;
  onSkip?: (meal: MealType) => void;
  onUndoSkip?: (meal: MealType) => void;
  skipBusyMeals?: ReadonlySet<MealType>;
  dayMeals?: Array<{ meal_type: MealType; logs: unknown[] }>;
}) {
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [flashMeal, setFlashMeal] = useState<MealType | null>(null);
  const [registeredMeal, setRegisteredMeal] = useState<MealType | null>(null);
  const today = getTodaySaoPaulo();
  const skippedSet = useMemo(() => new Set(skippedMeals ?? []), [skippedMeals]);

  if (plan.length === 0) return null;

  const mealRegistered = (mealType: MealType) =>
    (dayMeals?.find((row) => row.meal_type === mealType)?.logs.length ?? 0) > 0;

  const run = async (key: string, action: () => Promise<void>) => {
    if (busyKey) return;
    setBusyKey(key);
    try {
      await action();
    } catch (error) {
      showGameToast(getErrorMessage(error, 'Não foi possível atualizar.'), { variant: 'error' });
    } finally {
      setBusyKey(null);
    }
  };

  const registerMeal = async (meal: MealPlanSuggestion) => {
    const resolved: Array<{ food_id: string; name: string }> = [];
    for (const food of meal.foods) {
      const results = await searchFoods(food.name);
      const match =
        results.find((item) => item.name.toLowerCase() === food.name.toLowerCase()) ?? results[0];
      if (match) resolved.push({ food_id: match.id, name: match.name });
    }
    if (resolved.length === 0) {
      showGameToast('Nenhum alimento encontrado no catálogo.', { variant: 'info' });
      return;
    }
    await createFoodLogsBatch({
      meal_type: meal.meal_type,
      day_key: today,
      items: resolved.map((item) => ({ food_id: item.food_id, quantity: 1 })),
    });
    setRegisteredMeal(meal.meal_type);
    window.setTimeout(
      () => setRegisteredMeal((current) => (current === meal.meal_type ? null : current)),
      900,
    );
    showGameToast(
      resolved.length === 1
        ? `${resolved[0]!.name} registrado.`
        : `${resolved.length} alimentos de ${MEAL_TYPE_LABELS[meal.meal_type]} registrados.`,
      { variant: 'success' },
    );
    onLogged();
  };

  const totals = summary.totals;
  const pct = summary.plan_vs_target_pct;

  return (
    <section className="nutrition-plan" aria-label="Plano do dia">
      <header className="nutrition-plan__head">
        <div>
          <h3>
            <Sparkles size={15} aria-hidden /> Plano do dia
          </h3>
          {summary.calorie_target != null ? (
            <p className="nutrition-plan__sub">Meta: {Math.round(summary.calorie_target)} kcal</p>
          ) : null}
        </div>
        {pct != null ? <span className="nutrition-plan__pct">~{pct}% da meta</span> : null}
      </header>

      <div className="nutrition-plan__totals">
        <strong className="nutrition-plan__kcal">≈ {Math.round(totals.calories)} kcal</strong>
        <p className="nutrition-plan__macros">
          {Math.round(totals.protein_g)}g proteína · {Math.round(totals.carbs_g)}g carbo ·{' '}
          {Math.round(totals.fat_g)}g gordura
        </p>
        {summary.calorie_target != null ? (
          <div className="nutrition-bar nutrition-plan__bar" aria-hidden>
            <i style={{ width: `${Math.min(100, Math.max(0, pct ?? 0))}%` }} />
          </div>
        ) : null}
        {summary.note ? <p className="nutrition-plan__note">{summary.note}</p> : null}
      </div>

      <div className="nutrition-plan__list">
        {plan.map((meal) => {
          const registered = mealRegistered(meal.meal_type);
          const skipped = skippedSet.has(meal.meal_type);
          const time = mealTime(profile, meal.meal_type);
          const { visible, hidden } = formatFoodPreview(meal.foods);
          const statusLabel = registered ? 'Registrada' : skipped ? 'Pulada' : 'Pendente';

          return (
            <article
              key={meal.meal_type}
              className={[
                'nutrition-plan-meal',
                `is-${meal.meal_type}`,
                busyKey === `swap:${meal.meal_type}` || flashMeal === meal.meal_type
                  ? 'is-swapping'
                  : '',
                registeredMeal === meal.meal_type || registered ? 'is-registered' : '',
                skipped ? 'is-skipped' : '',
              ]
                .filter(Boolean)
                .join(' ')}
            >
              <span className="nutrition-plan-meal__rail" aria-hidden />
              <div className="nutrition-plan-meal__body">
                <header className="nutrition-plan-meal__head">
                  <div className="nutrition-plan-meal__title">
                    <span className={`nutrition-plan-meal__bubble is-${meal.meal_type}`} aria-hidden />
                    <div>
                      <strong>{MEAL_TYPE_LABELS[meal.meal_type]}</strong>
                      <small>
                        {time ? `${time} · ` : ''}
                        {statusLabel}
                      </small>
                    </div>
                  </div>
                  <p className="nutrition-plan-meal__macroline">
                    <em>{Math.round(meal.macros.calories)} kcal</em>
                    <span>
                      P {Math.round(meal.macros.protein_g)}g · C {Math.round(meal.macros.carbs_g)}g ·
                      G {Math.round(meal.macros.fat_g)}g
                    </span>
                  </p>
                </header>

                {meal.reason ? <p className="nutrition-plan-meal__reason">{meal.reason}</p> : null}

                <ul className="nutrition-plan-meal__foods">
                  {visible.map((food) => {
                    const key = `${meal.meal_type}:${food.name}`;
                    return (
                      <li key={key}>
                        <button
                          type="button"
                          className={`nutrition-plan-meal__food${food.pinned ? ' is-pinned' : ''}`}
                          disabled={busyKey === `pin:${key}`}
                          aria-pressed={food.pinned}
                          aria-label={
                            food.pinned ? `Desafixar ${food.name}` : `Fixar ${food.name}`
                          }
                          onClick={() =>
                            void run(`pin:${key}`, async () => {
                              const next = await pinRecommendedFood({
                                meal_type: meal.meal_type,
                                food_name: food.name,
                                pin: !food.pinned,
                              });
                              onProfileChange(next);
                              onLogged();
                            })
                          }
                        >
                          <FoodEmojiMark name={food.name} className="nutrition-plan-meal__emoji" />
                          <span>{food.name}</span>
                          {food.pinned ? (
                            <span className="nutrition-plan-meal__pin">
                              <Pin size={11} aria-hidden /> Fixada
                            </span>
                          ) : (
                            <Pin size={11} className="nutrition-plan-meal__pin-idle" aria-hidden />
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
                {hidden > 0 && onOpenMeal ? (
                  <button
                    type="button"
                    className="nutrition-plan-meal__more"
                    onClick={() => onOpenMeal(meal.meal_type)}
                  >
                    +{hidden} {hidden === 1 ? 'item' : 'itens'}
                  </button>
                ) : null}

                <div className="nutrition-plan-meal__actions">
                  <button
                    type="button"
                    className="nutrition-plan-meal__swap"
                    disabled={busyKey === `swap:${meal.meal_type}`}
                    aria-busy={busyKey === `swap:${meal.meal_type}`}
                    onClick={() =>
                      void run(`swap:${meal.meal_type}`, async () => {
                        setFlashMeal(meal.meal_type);
                        const next = await swapRecommendedMeal({ meal_type: meal.meal_type });
                        onProfileChange(next);
                        onLogged();
                        window.setTimeout(
                          () =>
                            setFlashMeal((current) =>
                              current === meal.meal_type ? null : current,
                            ),
                          420,
                        );
                      })
                    }
                  >
                    <RefreshCw
                      size={13}
                      aria-hidden
                      className={
                        busyKey === `swap:${meal.meal_type}` ? 'is-spinning' : undefined
                      }
                    />
                    Trocar
                  </button>

                  {!registered && !skipped ? (
                    <button
                      type="button"
                      className="nutrition-plan-meal__register"
                      disabled={busyKey === `log-meal:${meal.meal_type}`}
                      onClick={() =>
                        void run(`log-meal:${meal.meal_type}`, () => registerMeal(meal))
                      }
                    >
                      {registeredMeal === meal.meal_type ? (
                        <>
                          <Check size={13} aria-hidden /> Registrado
                        </>
                      ) : (
                        'Registrar'
                      )}
                    </button>
                  ) : null}

                  {!registered && onSkip && onUndoSkip ? (
                    skipped ? (
                      <button
                        type="button"
                        className="nutrition-plan-meal__skip"
                        disabled={skipBusyMeals?.has(meal.meal_type)}
                        onClick={() => onUndoSkip(meal.meal_type)}
                      >
                        Desfazer
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="nutrition-plan-meal__skip"
                        disabled={skipBusyMeals?.has(meal.meal_type)}
                        onClick={() => onSkip(meal.meal_type)}
                      >
                        {skipBusyMeals?.has(meal.meal_type) ? 'Salvando…' : 'Pulei essa refeição'}
                      </button>
                    )
                  ) : null}
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {recipeSuggestion && onOpenRecipe ? (
        <button
          type="button"
          className="nutrition-recipe-suggest nutrition-recipe-suggest--inline"
          onClick={() => onOpenRecipe(recipeSuggestion.id)}
        >
          <ChefHat size={16} aria-hidden />
          <span>
            <strong>Ideia de receita</strong>
            <small>{recipeSuggestion.name}</small>
          </span>
          <span aria-hidden>→</span>
        </button>
      ) : null}
    </section>
  );
}
