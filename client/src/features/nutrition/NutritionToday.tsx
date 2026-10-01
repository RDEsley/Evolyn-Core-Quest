import { FileUp, RefreshCw, Star, Utensils } from 'lucide-react';
import {
  MEAL_TYPE_LABELS,
  summarizeMealPlanDay,
  type DayNutritionSummary,
  type MealPlanSuggestion,
  type MealType,
  type NutritionProfile,
  type NutritionRecommendation,
} from '@shared/nutrition';
import type { NutritionMealRewardStatus } from '@/lib/api/nutrition';
import { NutritionDaySummary } from './NutritionDaySummary';
import { NutritionMealTimeline } from './NutritionMealTimeline';
import { playClick } from '@/lib/sounds';
import { NutritionMealProgress } from './NutritionMealProgress';
import { NutritionRecommendedPlan } from './NutritionRecommendedPlan';
import { NutritionPlanImport } from './NutritionPlanImport';
import {
  enabledMealReminders,
  findNextPendingMeal,
  resolveMealTimelineStatus,
} from './nutrition-utils';

type DayPayload = DayNutritionSummary & {
  suggestions: NutritionRecommendation[];
  recommended_plan?: MealPlanSuggestion[];
  skipped_meals?: MealType[];
  meal_reward?: NutritionMealRewardStatus | null;
};

export function NutritionToday({
  profile,
  day,
  previousDay,
  onOpenMeal,
  onRemoveLog,
  onRepeatMeal,
  onProfileChange,
  onReload,
  onMealRewardChange,
  onSkipMeal,
  onUndoSkipMeal,
  skipBusyMeals,
  repeatingMeals,
  removingIds,
  justLogged,
}: {
  profile: NutritionProfile | null;
  day: DayPayload | null;
  previousDay: DayPayload | null;
  onOpenMeal: (meal: MealType) => void;
  onRemoveLog: (id: string) => void;
  onRepeatMeal: (meal: MealType) => void;
  onProfileChange: (next: NutritionProfile) => void;
  onReload: () => void | Promise<void>;
  onMealRewardChange: (next: NutritionMealRewardStatus) => void;
  onSkipMeal?: (meal: MealType) => void;
  onUndoSkipMeal?: (meal: MealType) => void;
  skipBusyMeals?: ReadonlySet<MealType>;
  repeatingMeals?: ReadonlySet<MealType>;
  removingIds?: ReadonlySet<string>;
  justLogged?: boolean;
}) {
  const reminders = enabledMealReminders(profile);
  const skippedMeals = day?.skipped_meals ?? [];
  const nextMeal = findNextPendingMeal(reminders, day, skippedMeals);
  const repeatableMeals = (previousDay?.meals ?? []).filter((meal) => meal.logs.length > 0);

  const nextMealType = nextMeal
    ? ((nextMeal.meal_type === 'custom' ? 'other' : nextMeal.meal_type) as MealType)
    : null;
  const nextStatus =
    nextMeal && nextMealType
      ? resolveMealTimelineStatus(nextMeal, false)
      : null;
  const plan = day?.recommended_plan ?? [];
  const planSummary =
    plan.length > 0
      ? summarizeMealPlanDay(plan, day?.targets?.calorie_target, profile?.goal)
      : null;
  const planMeal = nextMealType ? plan.find((meal) => meal.meal_type === nextMealType) : null;

  return (
    <div className={`nutrition-today flex flex-col gap-3${justLogged ? ' is-logged-pulse' : ''}`}>
      <NutritionDaySummary day={day} animateTotals={justLogged} goal={profile?.goal} />

      <NutritionMealProgress reward={day?.meal_reward} onClaimed={onMealRewardChange} />

      {nextMeal && nextMealType && onSkipMeal ? (
        <section className="nutrition-next-hero" aria-label="Próxima refeição">
          <div className="nutrition-next-hero__copy">
            <span className="nutrition-next-hero__eyebrow">Próxima refeição</span>
            <strong>
              {nextMeal.label || MEAL_TYPE_LABELS[nextMealType]}
              {nextMeal.time ? ` · ${nextMeal.time}` : ''}
            </strong>
            <small>
              {nextStatus === 'past'
                ? 'Ainda dá tempo de registrar.'
                : planMeal
                  ? 'Use o plano abaixo ou registre do seu jeito.'
                  : 'Registre o que você comeu.'}
            </small>
          </div>
          <div className="nutrition-next-hero__actions">
            <button
              type="button"
              className="nutrition-next-hero__primary"
              onClick={() => { playClick(); onOpenMeal(nextMealType); }}
            >
              {nextStatus === 'past' ? 'Registrar agora' : 'Registrar'}
            </button>
            <button
              type="button"
              className="nutrition-next-hero__secondary"
              disabled={skipBusyMeals?.has(nextMealType)}
              onClick={() => { playClick(); onSkipMeal(nextMealType); }}
            >
              Pulei
            </button>
          </div>
        </section>
      ) : null}

      {profile && planSummary ? (
        <NutritionRecommendedPlan
          plan={planSummary.meals}
          summary={planSummary}
          profile={profile}
          skippedMeals={skippedMeals}
          dayMeals={day?.meals}
          onProfileChange={onProfileChange}
          onLogged={onReload}
          onSkip={onSkipMeal}
          onUndoSkip={onUndoSkipMeal}
          skipBusyMeals={skipBusyMeals}
          onOpenMeal={onOpenMeal}
        />
      ) : null}

      <NutritionMealTimeline
        profile={profile}
        day={day}
        skippedMeals={skippedMeals}
        nextMeal={nextMeal}
        onOpenMeal={onOpenMeal}
        onRemoveLog={onRemoveLog}
        removingIds={removingIds}
        summaryOnly
      />

      {repeatableMeals.length > 0 ? (
        <div className="nutrition-repeat-row">
          <span>
            <Star size={12} aria-hidden /> Repetir de ontem
          </span>
          {repeatableMeals.slice(0, 4).map((meal) => (
            <button
              key={meal.meal_type}
              type="button"
              disabled={repeatingMeals?.has(meal.meal_type)}
              onClick={() => { playClick(); onRepeatMeal(meal.meal_type); }}
            >
              <RefreshCw size={12} aria-hidden />{' '}
              {repeatingMeals?.has(meal.meal_type)
                ? 'Repetindo…'
                : MEAL_TYPE_LABELS[meal.meal_type]}
            </button>
          ))}
        </div>
      ) : null}

      {profile ? (
        <section className="nutrition-import-card" aria-label="Importar plano">
          <div>
            <strong>
              <FileUp size={15} aria-hidden /> Tem um plano do nutricionista?
            </strong>
            <p>Importe um PDF com texto selecionável e revise antes de aplicar.</p>
          </div>
          <NutritionPlanImport
            profile={profile}
            onProfileChange={onProfileChange}
            onApplied={onReload}
          />
        </section>
      ) : null}

      {(day?.log_count ?? 0) === 0 && !planSummary ? (
        <section className="nutrition-empty nutrition-empty--today">
          <span className="nutrition-empty__icon" aria-hidden>
            <Utensils size={20} />
          </span>
          <strong>Seu dia começa por aqui</strong>
          <p>Registre a primeira refeição — o resumo e o plano ganham vida em seguida.</p>
        </section>
      ) : null}
    </div>
  );
}
