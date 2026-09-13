import { FileUp, Plus, RefreshCw, Star, Utensils } from 'lucide-react';
import { GameButton } from '@/components/ui/GameButton';
import {
  MEAL_TYPE_LABELS,
  summarizeMealPlanDay,
  type DayNutritionSummary,
  type MealPlanSuggestion,
  type MealType,
  type NutritionProfile,
  type NutritionRecommendation,
  type RecipeRecord,
} from '@shared/nutrition';
import type { NutritionMealRewardStatus } from '@/lib/api/nutrition';
import { NutritionDaySummary } from './NutritionDaySummary';
import { NutritionMealTimeline } from './NutritionMealTimeline';
import { NutritionMealProgress } from './NutritionMealProgress';
import { NutritionRecommendedPlan } from './NutritionRecommendedPlan';
import { NutritionPlanImport } from './NutritionPlanImport';
import { findNextMeal, enabledMealReminders } from './nutrition-utils';

type DayPayload = DayNutritionSummary & {
  suggestions: NutritionRecommendation[];
  recommended_plan?: MealPlanSuggestion[];
  meal_reward?: NutritionMealRewardStatus | null;
};

export function NutritionToday({
  profile,
  day,
  previousDay,
  recipeSuggestion,
  onOpenMeal,
  onRemoveLog,
  onRepeatMeal,
  onProfileChange,
  onReload,
  onMealRewardChange,
  onOpenRecipe,
  repeatingMeals,
  removingIds,
  justLogged,
}: {
  profile: NutritionProfile | null;
  day: DayPayload | null;
  previousDay: DayPayload | null;
  recipeSuggestion: RecipeRecord | null;
  onOpenMeal: (meal: MealType) => void;
  onRemoveLog: (id: string) => void;
  onRepeatMeal: (meal: MealType) => void;
  onProfileChange: (next: NutritionProfile) => void;
  onReload: () => void;
  onMealRewardChange: (next: NutritionMealRewardStatus) => void;
  onOpenRecipe: (id: string) => void;
  repeatingMeals?: ReadonlySet<MealType>;
  removingIds?: ReadonlySet<string>;
  justLogged?: boolean;
}) {
  const nextMeal = findNextMeal(enabledMealReminders(profile));
  const repeatableMeals = (previousDay?.meals ?? []).filter((meal) => meal.logs.length > 0);
  const plan = day?.recommended_plan ?? [];
  const planSummary =
    plan.length > 0
      ? summarizeMealPlanDay(
          plan,
          day?.targets?.calorie_target,
          profile?.goal,
        )
      : null;

  return (
    <div className={`nutrition-today flex flex-col gap-3${justLogged ? ' is-logged-pulse' : ''}`}>
      <NutritionDaySummary day={day} animateTotals={justLogged} />

      {profile && planSummary ? (
        <NutritionRecommendedPlan
          plan={planSummary.meals}
          summary={planSummary}
          profile={profile}
          recipeSuggestion={recipeSuggestion}
          onProfileChange={onProfileChange}
          onLogged={onReload}
          onOpenRecipe={onOpenRecipe}
          onOpenMeal={onOpenMeal}
        />
      ) : null}

      <NutritionMealProgress reward={day?.meal_reward} onClaimed={onMealRewardChange} compact />

      <NutritionMealTimeline
        profile={profile}
        day={day}
        nextMeal={nextMeal}
        onOpenMeal={onOpenMeal}
        onRemoveLog={onRemoveLog}
        removingIds={removingIds}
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
              onClick={() => onRepeatMeal(meal.meal_type)}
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

      <div className="nutrition-actions">
        <GameButton
          className="flex items-center justify-center gap-2"
          onClick={() =>
            onOpenMeal(
              nextMeal
                ? ((nextMeal.meal_type === 'custom' ? 'other' : nextMeal.meal_type) as MealType)
                : 'lunch',
            )
          }
        >
          <Plus size={16} /> Adicionar alimento
        </GameButton>
      </div>
    </div>
  );
}
