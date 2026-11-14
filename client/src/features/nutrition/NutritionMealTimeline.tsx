import { Utensils } from 'lucide-react';
import {
  MEAL_TYPE_LABELS,
  resolvePlannedMealSlots,
  type DayNutritionSummary,
  type MealType,
  type NutritionMealReminder,
  type NutritionProfile,
} from '@shared/nutrition';
import {
  enabledMealReminders,
  resolveMealTimelineStatus,
  type MealTimelineStatus,
} from './nutrition-utils';
import { FoodEmojiMark } from './FoodEmojiMark';

const STATUS_LABEL: Record<MealTimelineStatus, string> = {
  registered: 'Registrada',
  skipped: 'Pulada',
  pending: 'Em breve',
  past: 'Sem registro',
};

const STATUS_CHIP: Record<MealTimelineStatus, string> = {
  registered: 'is-done',
  skipped: 'is-ref',
  pending: 'is-soon',
  past: 'is-missed',
};

export function NutritionMealTimeline({
  profile,
  day,
  skippedMeals,
  nextMeal,
  onOpenMeal,
  onRemoveLog,
  removingIds,
  summaryOnly = false,
}: {
  profile: NutritionProfile | null;
  day: DayNutritionSummary | null;
  skippedMeals?: MealType[];
  nextMeal?: ReturnType<typeof enabledMealReminders>[number] | null;
  onOpenMeal: (meal: MealType) => void;
  onRemoveLog: (id: string) => void;
  removingIds?: ReadonlySet<string>;
  summaryOnly?: boolean;
}) {
  const reminders = enabledMealReminders(profile);
  const skippedSet = new Set(skippedMeals ?? []);
  // Refeições fora do plano (ex.: lanche) não contam para a meta do dia: a lista diz isso.
  const planned = new Set(resolvePlannedMealSlots(profile?.preferences));
  const rows: NutritionMealReminder[] =
    reminders.length > 0
      ? reminders
      : (['breakfast', 'lunch', 'snack', 'dinner'] as MealType[]).map((meal_type) => ({
          meal_type,
          label: MEAL_TYPE_LABELS[meal_type],
          time: '',
          weekdays: [0, 1, 2, 3, 4, 5, 6],
          enabled: true,
        }));

  return (
    <section className={`nutrition-timeline${summaryOnly ? ' is-summary' : ''}`}>
      <header className="nutrition-section-head">
        <h3>
          <Utensils size={15} aria-hidden /> Refeições
        </h3>
        <span className="nutrition-status-chip is-ref">Resumo do dia</span>
      </header>
      <ul className="nutrition-timeline__list">
        {rows.map((reminder) => {
          const mealType = (
            reminder.meal_type === 'custom' ? 'other' : reminder.meal_type
          ) as MealType;
          const block = day?.meals.find((entry) => entry.meal_type === mealType);
          const hasLogs = (block?.logs.length ?? 0) > 0;
          const skipped = skippedSet.has(mealType);
          const status = resolveMealTimelineStatus(reminder, hasLogs, { skipped });
          const optional = planned.size > 0 && !planned.has(mealType);
          const metaParts = [
            reminder.time || null,
            hasLogs ? `${Math.round(block!.totals.calories)} kcal` : null,
            optional ? 'Opcional' : null,
          ].filter(Boolean);
          return (
            <li
              key={`${mealType}-${reminder.time}`}
              className={`nutrition-timeline__item is-${mealType} is-${status}`}
            >
              <div className="nutrition-timeline__main nutrition-timeline__main--static">
                <span className="nutrition-timeline__dot" aria-hidden />
                <div className="nutrition-timeline__copy">
                  <strong>{reminder.label || MEAL_TYPE_LABELS[mealType]}</strong>
                  <small>{metaParts.length > 0 ? metaParts.join(' · ') : 'Horário livre'}</small>
                </div>
                <span className={`nutrition-status-chip ${STATUS_CHIP[status]}`}>
                  {STATUS_LABEL[status]}
                </span>
              </div>
              {hasLogs ? (
                <ul className="nutrition-timeline__logs">
                  {block!.logs.slice(0, 5).map((log) => (
                    <li key={log.id}>
                      <div>
                        <strong>
                          <FoodEmojiMark
                            className="nutrition-food-row__emoji nutrition-food-row__emoji--inline"
                            name={log.food_name_snapshot}
                          />{' '}
                          {log.food_name_snapshot}
                        </strong>
                        <small>
                          {log.quantity}× · {Math.round(log.calories)} kcal
                        </small>
                      </div>
                      <button
                        type="button"
                        disabled={removingIds?.has(log.id)}
                        onClick={() => onRemoveLog(log.id)}
                      >
                        {removingIds?.has(log.id) ? 'Removendo…' : 'Remover'}
                      </button>
                    </li>
                  ))}
                  {block!.logs.length > 5 ? (
                    <li className="nutrition-timeline__more">
                      <button type="button" onClick={() => onOpenMeal(mealType)}>
                        +{block!.logs.length - 5} itens · ver / complementar
                      </button>
                    </li>
                  ) : (
                    <li className="nutrition-timeline__more">
                      <button type="button" onClick={() => onOpenMeal(mealType)}>
                        Complementar
                      </button>
                    </li>
                  )}
                </ul>
              ) : null}
            </li>
          );
        })}
      </ul>
      {nextMeal ? (
        <p className="nutrition-timeline__footnote">
          Próxima sugerida: <strong>{nextMeal.label || nextMeal.time || 'em breve'}</strong>
        </p>
      ) : null}
    </section>
  );
}
