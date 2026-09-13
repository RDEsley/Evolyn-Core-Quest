import { Plus, Utensils } from 'lucide-react';
import {
  MEAL_TYPE_LABELS,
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
  onSkip,
  onUndoSkip,
  removingIds,
  skipBusyMeals,
}: {
  profile: NutritionProfile | null;
  day: DayNutritionSummary | null;
  skippedMeals?: MealType[];
  nextMeal?: ReturnType<typeof enabledMealReminders>[number] | null;
  onOpenMeal: (meal: MealType) => void;
  onRemoveLog: (id: string) => void;
  onSkip?: (meal: MealType) => void;
  onUndoSkip?: (meal: MealType) => void;
  removingIds?: ReadonlySet<string>;
  skipBusyMeals?: ReadonlySet<MealType>;
}) {
  const reminders = enabledMealReminders(profile);
  const skippedSet = new Set(skippedMeals ?? []);
  const rows: NutritionMealReminder[] =
    reminders.length > 0
      ? reminders
      : (
          ['breakfast', 'lunch', 'snack', 'dinner'] as MealType[]
        ).map((meal_type) => ({
          meal_type,
          label: MEAL_TYPE_LABELS[meal_type],
          time: '',
          weekdays: [0, 1, 2, 3, 4, 5, 6],
          enabled: true,
        }));

  return (
    <section className="nutrition-timeline">
      <header className="nutrition-section-head">
        <h3>
          <Utensils size={15} aria-hidden /> Refeições
        </h3>
        {nextMeal ? (
          <span className="nutrition-status-chip is-soon">
            Próxima: {nextMeal.label || nextMeal.time || 'em breve'}
          </span>
        ) : null}
      </header>
      <ul className="nutrition-timeline__list">
        {rows.map((reminder) => {
          const mealType = (reminder.meal_type === 'custom'
            ? 'other'
            : reminder.meal_type) as MealType;
          const block = day?.meals.find((entry) => entry.meal_type === mealType);
          const hasLogs = (block?.logs.length ?? 0) > 0;
          const skipped = skippedSet.has(mealType);
          const status = resolveMealTimelineStatus(reminder, hasLogs, { skipped });
          const showActions =
            !hasLogs &&
            (status === 'past' || status === 'pending' || status === 'skipped');
          return (
            <li
              key={`${mealType}-${reminder.time}`}
              className={`nutrition-timeline__item is-${mealType} is-${status}`}
            >
              <button
                type="button"
                className="nutrition-timeline__main"
                onClick={() => onOpenMeal(mealType)}
              >
                <div>
                  <strong>{reminder.label || MEAL_TYPE_LABELS[mealType]}</strong>
                  <small>
                    {reminder.time ? `${reminder.time} · ` : ''}
                    {hasLogs
                      ? `${Math.round(block!.totals.calories)} kcal`
                      : STATUS_LABEL[status]}
                  </small>
                </div>
                <span className={`nutrition-status-chip ${STATUS_CHIP[status]}`}>
                  {STATUS_LABEL[status]}
                </span>
                {!skipped && !hasLogs ? (
                  <span className="nutrition-timeline__add" aria-hidden>
                    <Plus size={16} />
                  </span>
                ) : null}
              </button>
              {showActions && onSkip && onUndoSkip ? (
                <div className="nutrition-timeline__actions">
                  {status === 'skipped' ? (
                    <button
                      type="button"
                      disabled={skipBusyMeals?.has(mealType)}
                      onClick={() => onUndoSkip(mealType)}
                    >
                      {skipBusyMeals?.has(mealType) ? 'Desfazendo…' : 'Desfazer'}
                    </button>
                  ) : (
                    <>
                      <button type="button" onClick={() => onOpenMeal(mealType)}>
                        Registrar
                      </button>
                      <button
                        type="button"
                        className="is-muted"
                        disabled={skipBusyMeals?.has(mealType)}
                        onClick={() => onSkip(mealType)}
                      >
                        {skipBusyMeals?.has(mealType) ? 'Salvando…' : 'Pulei essa refeição'}
                      </button>
                    </>
                  )}
                </div>
              ) : null}
              {hasLogs && (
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
                  {block!.logs.length > 5 && (
                    <li className="nutrition-timeline__more">
                      +{block!.logs.length - 5} itens
                    </li>
                  )}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
