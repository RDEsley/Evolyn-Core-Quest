import { ChefHat, Clock3, Lightbulb, Plus, RefreshCw, Scale, Star, Utensils } from 'lucide-react';
import { GameButton } from '@/components/ui/GameButton';
import {
  MEAL_TYPE_LABELS,
  resolveFoodEmoji,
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
  onOpenWeight,
  onOpenPlan,
  onOpenRecipe,
  onRepeatMeal,
  onProfileChange,
  onReload,
  onMealRewardChange,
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
  onOpenWeight: () => void;
  onOpenPlan: () => void;
  onOpenRecipe: (id: string) => void;
  onRepeatMeal: (meal: MealType) => void;
  onProfileChange: (next: NutritionProfile) => void;
  onReload: () => void;
  onMealRewardChange: (next: NutritionMealRewardStatus) => void;
  repeatingMeals?: ReadonlySet<MealType>;
  removingIds?: ReadonlySet<string>;
  justLogged?: boolean;
}) {
  const nextMeal = findNextMeal(enabledMealReminders(profile));
  const tip = day?.suggestions?.[0] ?? null;
  const foodLine = tip?.foodHints?.length
    ? tip.foodHints
        .map((hint) => {
          const emoji = resolveFoodEmoji({ name: hint });
          return emoji !== '🍽️' ? `${emoji} ${hint}` : hint;
        })
        .join(' · ')
    : tip?.hint
      ? tip.hint
      : null;
  const repeatableMeals = (previousDay?.meals ?? []).filter((meal) => meal.logs.length > 0);

  return (
    <div className={`nutrition-today flex flex-col gap-3${justLogged ? ' is-logged-pulse' : ''}`}>
      <NutritionDaySummary day={day} animateTotals={justLogged} />

      <NutritionMealProgress reward={day?.meal_reward} onClaimed={onMealRewardChange} />

      <section className="nutrition-quick-entry" aria-label="Acesso rápido">
        <header className="nutrition-section-head">
          <h3>
            <Clock3 size={15} aria-hidden /> Acesso rápido
          </h3>
          {profile ? (
            <NutritionPlanImport
              profile={profile}
              onProfileChange={onProfileChange}
              onApplied={onReload}
            />
          ) : null}
        </header>
        <div className="nutrition-quick-entry__meals">
          {(['breakfast', 'lunch', 'snack', 'dinner'] as MealType[]).map((meal) => (
            <button key={meal} type="button" onClick={() => onOpenMeal(meal)}>
              <Plus size={13} aria-hidden /> {MEAL_TYPE_LABELS[meal]}
            </button>
          ))}
        </div>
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
      </section>

      {profile && (day?.recommended_plan?.length ?? 0) > 0 ? (
        <NutritionRecommendedPlan
          plan={day!.recommended_plan!}
          profile={profile}
          onProfileChange={onProfileChange}
          onLogged={onReload}
        />
      ) : null}

      {nextMeal && (
        <section className="nutrition-next-meal">
          <p className="nutrition-next-meal__kicker">Próxima refeição</p>
          <div className="nutrition-next-meal__row">
            <div>
              <strong>
                {nextMeal.label ||
                  MEAL_TYPE_LABELS[
                    nextMeal.meal_type === 'custom' ? 'other' : nextMeal.meal_type
                  ]}
              </strong>
              <small>{nextMeal.time}</small>
            </div>
            <span className="nutrition-status-chip is-soon">Em breve</span>
            <GameButton
              size="sm"
              className="!w-auto px-3"
              onClick={() =>
                onOpenMeal(
                  (nextMeal.meal_type === 'custom' ? 'other' : nextMeal.meal_type) as MealType,
                )
              }
            >
              Registrar
            </GameButton>
          </div>
        </section>
      )}

      <NutritionMealTimeline
        profile={profile}
        day={day}
        onOpenMeal={onOpenMeal}
        onRemoveLog={onRemoveLog}
        removingIds={removingIds}
      />

      {tip && (
        <section className="nutrition-tips">
          <h3>
            <Lightbulb size={15} aria-hidden /> Sugestão do dia
          </h3>
          <p>{tip.message}</p>
          {foodLine ? <p className="nutrition-tips__detail">{foodLine}</p> : null}
          {tip.recipeHint ? (
            <p className="nutrition-tips__recipe">Ideia: {tip.recipeHint}</p>
          ) : null}
        </section>
      )}

      {recipeSuggestion && (
        <button
          type="button"
          className="nutrition-recipe-suggest"
          onClick={() => onOpenRecipe(recipeSuggestion.id)}
        >
          <ChefHat size={18} aria-hidden />
          <span>
            <strong>Ideia de receita</strong>
            <small>{recipeSuggestion.name}</small>
          </span>
          <span aria-hidden>→</span>
        </button>
      )}

      {(day?.log_count ?? 0) === 0 && (
        <section className="nutrition-empty nutrition-empty--today">
          <span className="nutrition-empty__icon" aria-hidden>
            <Utensils size={20} />
          </span>
          <strong>Seu dia começa por aqui</strong>
          <p>
            Registre sua primeira refeição quando quiser — o resumo e as metas aparecem em
            seguida.
          </p>
        </section>
      )}

      <div className="nutrition-actions">
        <GameButton
          className="flex items-center justify-center gap-2"
          onClick={() => onOpenMeal('lunch')}
        >
          <Plus size={16} /> Adicionar alimento
        </GameButton>
        <GameButton
          variant="secondary"
          className="flex items-center justify-center gap-2"
          onClick={onOpenWeight}
        >
          <Scale size={16} /> Registrar peso
        </GameButton>
        <button type="button" className="nutrition-plan-link" onClick={onOpenPlan}>
          Plano alimentar
        </button>
      </div>
    </div>
  );
}
