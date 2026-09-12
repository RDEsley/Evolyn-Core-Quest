import { useState } from 'react';
import { Pin, PinOff, Plus, RefreshCw, Sparkles } from 'lucide-react';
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
  type MealPlanSuggestion,
  type MealType,
  type NutritionProfile,
} from '@shared/nutrition';
import { getTodaySaoPaulo } from '@shared/utils/timezone';

export function NutritionRecommendedPlan({
  plan,
  onProfileChange,
  onLogged,
}: {
  plan: MealPlanSuggestion[];
  profile: NutritionProfile;
  onProfileChange: (next: NutritionProfile) => void;
  onLogged: () => void;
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

  return (
    <section className="nutrition-recommended" aria-label="Plano recomendado">
      <header className="nutrition-section-head">
        <h3>
          <Sparkles size={15} aria-hidden /> Plano recomendado
        </h3>
      </header>
      <p className="nutrition-recommended__note">
        Sugestões práticas do seu plano — bem-estar, não orientação clínica.
      </p>
      <div className="nutrition-recommended__list">
        {plan.map((meal) => (
          <article key={meal.meal_type} className="nutrition-recommended__meal">
            <header>
              <strong>{MEAL_TYPE_LABELS[meal.meal_type]}</strong>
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
            </header>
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
                      <button
                        type="button"
                        aria-label={`Registrar ${food.name}`}
                        disabled={busyKey === `log:${key}`}
                        onClick={() =>
                          void run(`log:${key}`, () => registerFood(meal.meal_type, food.name))
                        }
                      >
                        <Plus size={12} />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </article>
        ))}
      </div>
    </section>
  );
}
