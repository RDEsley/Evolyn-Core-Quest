import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, Utensils } from 'lucide-react';
import { MEAL_TYPE_LABELS, type MealType } from '@shared/nutrition';
import { getNutritionDay, getNutritionProfile } from '@/lib/api/nutrition';
import { nowMinutesSaoPaulo } from '@/features/routine/routine-store';
import { minutesToTime, timeToMinutes } from '@shared/routine';

/** Horário de referência quando a refeição não tem lembrete próprio. */
const DEFAULT_TIME: Record<MealType, string> = {
  breakfast: '07:30',
  other: '10:00',
  lunch: '12:30',
  snack: '16:00',
  dinner: '19:30',
  supper: '21:30',
};

interface NextMeal {
  type: MealType;
  time: string;
  foods: string[];
}

async function loadNextMeal(): Promise<NextMeal | null> {
  const profile = await getNutritionProfile();
  if (!profile?.setup_completed_at) return null;
  const day = await getNutritionDay();
  const slots = day.meal_reward?.slots ?? [];
  const pending = new Set(
    (day.planned_slots ?? []).filter((type) => {
      const slot = slots.find((item) => item.meal_type === type);
      return !slot?.complete && !slot?.skipped && !(day.skipped_meals ?? []).includes(type);
    }),
  );
  if (pending.size === 0) return null;
  const reminders = profile.preferences?.meal_reminders ?? [];
  const timeOf = (type: MealType) =>
    reminders.find((item) => item.enabled && item.meal_type === type)?.time ?? DEFAULT_TIME[type];
  // Ainda vale a refeição que começou há até 1h; depois, a próxima do dia.
  const now = nowMinutesSaoPaulo();
  const ordered = [...pending].sort((a, b) => timeToMinutes(timeOf(a)) - timeToMinutes(timeOf(b)));
  const next = ordered.find((type) => timeToMinutes(timeOf(type)) + 60 >= now);
  if (!next) return null;
  const plan = (day.recommended_plan ?? []).find((meal) => meal.meal_type === next);
  return {
    type: next,
    time: minutesToTime(timeToMinutes(timeOf(next))),
    foods: (plan?.foods ?? []).map((food) => food.name).slice(0, 3),
  };
}

/** Uma linha discreta no Início: o que comer na próxima refeição do plano. */
export function NextMealCard() {
  const [meal, setMeal] = useState<NextMeal | null>(null);
  useEffect(() => {
    let alive = true;
    loadNextMeal()
      .then((next) => alive && setMeal(next))
      .catch(() => alive && setMeal(null));
    return () => {
      alive = false;
    };
  }, []);
  if (!meal) return null;
  return (
    <Link to="/alimentacao" className="ev-card home-next-meal" data-tone="alimentacao">
      <span className="ev-icon-badge ev-icon-badge--sm" aria-hidden>
        <Utensils size={18} strokeWidth={2.6} />
      </span>
      <span className="home-next-meal__text">
        <strong>
          {MEAL_TYPE_LABELS[meal.type]} às {meal.time}
        </strong>
        <span className="ev-text-2">{meal.foods.length ? meal.foods.join(', ') : 'Veja a sugestão do seu plano'}</span>
      </span>
      <ChevronRight size={18} aria-hidden className="home-next-meal__go" />
    </Link>
  );
}
