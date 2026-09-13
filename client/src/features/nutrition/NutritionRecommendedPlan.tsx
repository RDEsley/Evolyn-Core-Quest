import { useState } from 'react';
import { ChefHat, Pin, PinOff, Plus, RefreshCw, Sparkles } from 'lucide-react';
import { showGameToast } from '@/lib/game-toast';
import { getErrorMessage } from '@/lib/api-errors';
import {
  createFoodLog,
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
  const skippedSet = new Set(skippedMeals ?? []);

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
    await Promise.all(
      resolved.map((item) =>
        createFoodLog({
          food_id: item.food_id,
          meal_type: meal.meal_type,
          quantity: 1,
          day_key: today,
        }),
      ),
    );
    setRegisteredMeal(meal.meal_type);
    window.setTimeout(() => setRegisteredMeal((current) => (current === meal.meal_type ? null : current)), 900);
    showGameToast(
      resolved.length === 1
        ? `${resolved[0]!.name} registrado.`
        : `${resolved.length} alimentos de ${MEAL_TYPE_LABELS[meal.meal_type]} registrados.`,
      { variant: 'success' },
    );
    onLogged();
  };

  const totals = summary.totals;

  return (
    <section className="nutrition-recommended nutrition-recommended--rich" aria-label="Plano do dia">
      <header className="nutrition-section-head">
        <h3>
          <Sparkles size={15} aria-hidden /> Plano do dia
        </h3>
        {summary.plan_vs_target_pct != null ? (
          <span className="nutrition-status-chip is-ref">~{summary.plan_vs_target_pct}% da meta</span>
        ) : null}
      </header>

      <div className="nutrition-recommended__totals">
        <strong>
          ≈ {Math.round(totals.calories)} kcal · {Math.round(totals.protein_g)} g P ·{' '}
          {Math.round(totals.carbs_g)} g C · {Math.round(totals.fat_g)} g G
        </strong>
        {summary.calorie_target != null ? (
          <small>Meta: {Math.round(summary.calorie_target)} kcal</small>
        ) : null}
        <p>{summary.note}</p>
      </div>

      <div className="nutrition-recommended__list">
        {plan.map((meal) => {
          const registered = mealRegistered(meal.meal_type);
          const skipped = skippedSet.has(meal.meal_type);
          return (
          <article
            key={meal.meal_type}
            className={[
              'nutrition-recommended__meal',
              `is-${meal.meal_type}`,
              busyKey === `swap:${meal.meal_type}` || flashMeal === meal.meal_type ? 'is-swapping' : '',
              registeredMeal === meal.meal_type || registered ? 'is-registered' : '',
              skipped ? 'is-skipped' : '',
            ]
              .filter(Boolean)
              .join(' ')}
          >
            <header>
              <div>
                <strong>{MEAL_TYPE_LABELS[meal.meal_type]}</strong>
                <small>
                  ≈ {Math.round(meal.macros.calories)} kcal · {Math.round(meal.macros.protein_g)}g P
                  {(() => {
                    const time = profile.preferences.meal_reminders?.find(
                      (row) => row.meal_type === meal.meal_type && row.enabled,
                    )?.time;
                    return time ? ` · ${time}` : '';
                  })()}
                </small>
              </div>
              <div className="nutrition-recommended__meal-actions">
                <button
                  type="button"
                  className="nutrition-recommended__swap"
                  disabled={busyKey === `swap:${meal.meal_type}`}
                  aria-busy={busyKey === `swap:${meal.meal_type}`}
                  onClick={() =>
                    void run(`swap:${meal.meal_type}`, async () => {
                      setFlashMeal(meal.meal_type);
                      const next = await swapRecommendedMeal({ meal_type: meal.meal_type });
                      onProfileChange(next);
                      onLogged();
                      window.setTimeout(
                        () => setFlashMeal((current) => (current === meal.meal_type ? null : current)),
                        420,
                      );
                    })
                  }
                >
                  <RefreshCw
                    size={12}
                    aria-hidden
                    className={busyKey === `swap:${meal.meal_type}` ? 'is-spinning' : undefined}
                  />{' '}
                  Trocar
                </button>
                {!registered && !skipped ? (
                  <button
                    type="button"
                    className="nutrition-recommended__register"
                    disabled={busyKey === `log-meal:${meal.meal_type}`}
                    onClick={() =>
                      void run(`log-meal:${meal.meal_type}`, () => registerMeal(meal))
                    }
                  >
                    <Plus size={12} aria-hidden /> Registrar
                  </button>
                ) : null}
                {!registered && onSkip && onUndoSkip ? (
                  skipped ? (
                    <button
                      type="button"
                      className="nutrition-recommended__skip"
                      disabled={skipBusyMeals?.has(meal.meal_type)}
                      onClick={() => onUndoSkip(meal.meal_type)}
                    >
                      Desfazer
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="nutrition-recommended__skip"
                      disabled={skipBusyMeals?.has(meal.meal_type)}
                      onClick={() => onSkip(meal.meal_type)}
                    >
                      {skipBusyMeals?.has(meal.meal_type)
                        ? 'Salvando…'
                        : 'Pulei essa refeição'}
                    </button>
                  )
                ) : null}
              </div>
            </header>
            {meal.reason ? <p className="nutrition-recommended__reason">{meal.reason}</p> : null}
            <ul>
              {meal.foods.map((food) => {
                const key = `${meal.meal_type}:${food.name}`;
                return (
                  <li key={key}>
                    <span>
                      <FoodEmojiMark name={food.name} className="nutrition-recommended__emoji" />{' '}
                      {food.name}
                      {food.pinned ? <em>fixado</em> : null}
                    </span>
                    <div className="nutrition-recommended__actions">
                      <button
                        type="button"
                        aria-label={food.pinned ? 'Desafixar' : 'Fixar'}
                        disabled={busyKey === `pin:${key}`}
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
                        {food.pinned ? <PinOff size={12} /> : <Pin size={12} />}
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
            {onOpenMeal ? (
              <button
                type="button"
                className="nutrition-recommended__open"
                onClick={() => onOpenMeal(meal.meal_type)}
              >
                Abrir {MEAL_TYPE_LABELS[meal.meal_type]}
              </button>
            ) : null}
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
