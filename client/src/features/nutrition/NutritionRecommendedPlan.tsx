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
  resolveFoodEmoji,
  type MealPlanDaySummary,
  type MealPlanSuggestion,
  type MealType,
  type NutritionProfile,
  type RecipeRecord,
} from '@shared/nutrition';
import { getTodaySaoPaulo } from '@shared/utils/timezone';

export function NutritionRecommendedPlan({
  plan,
  summary,
  recipeSuggestion,
  onProfileChange,
  onLogged,
  onOpenRecipe,
  onOpenMeal,
}: {
  plan: MealPlanSuggestion[];
  summary: MealPlanDaySummary;
  profile: NutritionProfile;
  recipeSuggestion?: RecipeRecord | null;
  onProfileChange: (next: NutritionProfile) => void;
  onLogged: () => void;
  onOpenRecipe?: (id: string) => void;
  onOpenMeal?: (meal: MealType) => void;
}) {
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const today = getTodaySaoPaulo();

  if (plan.length === 0) return null;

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

  const registerFood = async (meal: MealType, foodName: string) => {
    const results = await searchFoods(foodName);
    const food =
      results.find((item) => item.name.toLowerCase() === foodName.toLowerCase()) ?? results[0];
    if (!food) {
      showGameToast('Alimento não encontrado no catálogo.', { variant: 'info' });
      return;
    }
    await createFoodLog({
      food_id: food.id,
      meal_type: meal,
      quantity: 1,
      day_key: today,
    });
    showGameToast(`${food.name} registrado.`, { variant: 'success' });
    onLogged();
  };

  const registerMeal = async (meal: MealPlanSuggestion) => {
    for (const food of meal.foods) {
      await registerFood(meal.meal_type, food.name);
    }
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
        {plan.map((meal) => (
          <article
            key={meal.meal_type}
            className={`nutrition-recommended__meal is-${meal.meal_type}`}
          >
            <header>
              <div>
                <strong>{MEAL_TYPE_LABELS[meal.meal_type]}</strong>
                <small>
                  ≈ {Math.round(meal.macros.calories)} kcal · {Math.round(meal.macros.protein_g)}g P
                </small>
              </div>
              <div className="nutrition-recommended__meal-actions">
                <button
                  type="button"
                  className="nutrition-recommended__swap"
                  disabled={busyKey === `swap:${meal.meal_type}`}
                  onClick={() =>
                    void run(`swap:${meal.meal_type}`, async () => {
                      const next = await swapRecommendedMeal({ meal_type: meal.meal_type });
                      onProfileChange(next);
                      onLogged();
                    })
                  }
                >
                  <RefreshCw size={12} aria-hidden /> Trocar
                </button>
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
              </div>
            </header>
            {meal.reason ? <p className="nutrition-recommended__reason">{meal.reason}</p> : null}
            <ul>
              {meal.foods.map((food) => {
                const emoji = resolveFoodEmoji({ name: food.name });
                const key = `${meal.meal_type}:${food.name}`;
                return (
                  <li key={key}>
                    <span>
                      {emoji !== '🍽️' ? `${emoji} ` : ''}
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
        ))}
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
