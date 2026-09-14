import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { GamePageHeader } from '@/components/ui/GamePageHeader';
import { showGameToast } from '@/lib/game-toast';
import { getErrorMessage } from '@/lib/api-errors';
import {
  deleteFoodLog,
  getNutritionDay,
  getNutritionProfile,
  listRecipes,
  repeatMeal,
  skipNutritionMeal,
  undoSkipNutritionMeal,
  type NutritionMealRewardStatus,
} from '@/lib/api/nutrition';
import {
  MEAL_TYPE_LABELS,
  pickRecipeSuggestion,
  type MealType,
  type NutritionProfile,
  type RecipeRecord,
} from '@shared/nutrition';
import { addDaysSaoPaulo, getTodaySaoPaulo } from '@shared/utils/timezone';
import { NutritionSetupWizard } from '@/features/nutrition/NutritionSetupWizard';
import { NutritionToday } from '@/features/nutrition/NutritionToday';
import { NutritionRecipes } from '@/features/nutrition/NutritionRecipes';
import { NutritionRecipeDetail } from '@/features/nutrition/NutritionRecipeDetail';
import { NutritionProgress } from '@/features/nutrition/NutritionProgress';
import { NutritionFoodPicker } from '@/features/nutrition/NutritionFoodPicker';
import { NutritionSkeleton } from '@/features/nutrition/NutritionSkeleton';
import { isMealTypeParam, enabledMealReminders, findNextMeal } from '@/features/nutrition/nutrition-utils';
import { ChartNoAxesCombined, CookingPot, Utensils } from 'lucide-react';
import { NUTRITION_GIFT_CLAIMED_EVENT } from '@/lib/daily-gift-ui';

type TabId = 'hoje' | 'receitas' | 'progresso';

type DayPayload = Awaited<ReturnType<typeof getNutritionDay>>;

export function NutritionPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const today = getTodaySaoPaulo();

  const initialTab = searchParams.get('tab');
  const [tab, setTab] = useState<TabId>(
    initialTab === 'receitas' || initialTab === 'progresso' ? initialTab : 'hoje',
  );
  const [tabAnimKey, setTabAnimKey] = useState(0);
  const [profile, setProfile] = useState<NutritionProfile | null>(null);
  const [day, setDay] = useState<DayPayload | null>(null);
  const [previousDay, setPreviousDay] = useState<DayPayload | null>(null);
  const [recipeSuggestion, setRecipeSuggestion] = useState<RecipeRecord | null>(null);
  const [initialLoading, setInitialLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [wizardMode, setWizardMode] = useState<'first' | 'edit' | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [mealType, setMealType] = useState<MealType>('lunch');
  const [weightOpen, setWeightOpen] = useState(false);
  const [requestPlanImport, setRequestPlanImport] = useState(false);
  const [recipeId, setRecipeId] = useState<string | null>(null);
  const [removingIds, setRemovingIds] = useState<Set<string>>(() => new Set());
  const [repeatingMeals, setRepeatingMeals] = useState<Set<MealType>>(() => new Set());
  const [skipBusyMeals, setSkipBusyMeals] = useState<Set<MealType>>(() => new Set());
  const [justLogged, setJustLogged] = useState(false);

  const hasLoadedOnceRef = useRef(false);
  const reloadGenerationRef = useRef(0);
  const removingIdsRef = useRef(new Set<string>());
  const repeatingMealsRef = useRef(new Set<MealType>());
  const skipBusyMealsRef = useRef(new Set<MealType>());
  const justLoggedTimerRef = useRef<number | null>(null);

  const setupComplete = Boolean(profile?.setup_completed_at);

  const reload = useCallback(async () => {
    const generation = ++reloadGenerationRef.current;
    const isInitial = !hasLoadedOnceRef.current;
    if (isInitial) setInitialLoading(true);
    else setRefreshing(true);
    try {
      const nextProfile = await getNutritionProfile();
      if (generation !== reloadGenerationRef.current) return;
      setProfile(nextProfile);
      if (!nextProfile?.setup_completed_at) {
        setWizardMode((current) => current ?? 'first');
        setDay(null);
        return;
      }
      const [nextDay, priorDay, recipes] = await Promise.all([
        getNutritionDay(today),
        getNutritionDay(addDaysSaoPaulo(today, -1)),
        listRecipes().catch(() => [] as RecipeRecord[]),
      ]);
      if (generation !== reloadGenerationRef.current) return;
      setDay(nextDay);
      setPreviousDay(priorDay);
      const nextReminder = findNextMeal(enabledMealReminders(nextProfile));
      const nextMealType =
        nextReminder && nextReminder.meal_type !== 'custom'
          ? nextReminder.meal_type
          : undefined;
      setRecipeSuggestion(
        pickRecipeSuggestion(recipes, {
          seed: today,
          max_prep_minutes: 15,
          meal_type: nextMealType,
          prefer_verified: true,
        }),
      );
      hasLoadedOnceRef.current = true;
    } catch (error) {
      showGameToast(getErrorMessage(error, 'Não foi possível carregar a alimentação.'), {
        variant: 'error',
      });
    } finally {
      if (generation === reloadGenerationRef.current) {
        setInitialLoading(false);
        setRefreshing(false);
      }
    }
  }, [today]);

  useEffect(() => {
    void reload();
  }, [reload]);

  useEffect(() => {
    const onNutritionGiftClaimed = () => {
      void reload();
    };
    window.addEventListener(NUTRITION_GIFT_CLAIMED_EVENT, onNutritionGiftClaimed);
    return () => window.removeEventListener(NUTRITION_GIFT_CLAIMED_EVENT, onNutritionGiftClaimed);
  }, [reload]);

  useEffect(() => {
    return () => {
      if (justLoggedTimerRef.current != null) window.clearTimeout(justLoggedTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!setupComplete) return;
    const acao = searchParams.get('acao');
    const refeicao = searchParams.get('refeicao');
    if (acao === 'registrar') {
      setTab('hoje');
      if (isMealTypeParam(refeicao)) setMealType(refeicao);
      setPickerOpen(true);
      const next = new URLSearchParams(searchParams);
      next.delete('acao');
      next.delete('refeicao');
      setSearchParams(next, { replace: true });
    } else if (acao === 'registrar-peso') {
      setTab('progresso');
      setWeightOpen(true);
      const next = new URLSearchParams(searchParams);
      next.delete('acao');
      setSearchParams(next, { replace: true });
    }
  }, [setupComplete, searchParams, setSearchParams]);

  const pulseLogged = () => {
    setJustLogged(true);
    if (justLoggedTimerRef.current != null) window.clearTimeout(justLoggedTimerRef.current);
    justLoggedTimerRef.current = window.setTimeout(() => setJustLogged(false), 900);
  };

  const openMeal = (meal: MealType) => {
    setMealType(meal);
    setPickerOpen(true);
  };

  const selectTab = (id: TabId) => {
    setTab(id);
    setTabAnimKey((value) => value + 1);
    const next = new URLSearchParams(searchParams);
    if (id === 'hoje') next.delete('tab');
    else next.set('tab', id);
    setSearchParams(next, { replace: true });
  };

  const removeLog = async (id: string) => {
    if (removingIdsRef.current.has(id)) return;
    removingIdsRef.current.add(id);
    setRemovingIds((ids) => new Set(ids).add(id));
    const previous = day;
    const removed = day?.meals.flatMap((meal) => meal.logs).find((log) => log.id === id);
    if (day && removed) {
      const subtract = (value: number, amount: number | null | undefined) =>
        Math.max(0, value - Number(amount ?? 0));
      setDay({
        ...day,
        log_count: Math.max(0, day.log_count - 1),
        totals: {
          calories: subtract(day.totals.calories, removed.calories),
          protein_g: subtract(day.totals.protein_g, removed.protein_g),
          carbs_g: subtract(day.totals.carbs_g, removed.carbs_g),
          fat_g: subtract(day.totals.fat_g, removed.fat_g),
          fiber_g: subtract(day.totals.fiber_g ?? 0, removed.fiber_g),
        },
        meals: day.meals.map((meal) =>
          meal.meal_type !== removed.meal_type
            ? meal
            : {
                ...meal,
                logs: meal.logs.filter((log) => log.id !== id),
                totals: {
                  calories: subtract(meal.totals.calories, removed.calories),
                  protein_g: subtract(meal.totals.protein_g, removed.protein_g),
                  carbs_g: subtract(meal.totals.carbs_g, removed.carbs_g),
                  fat_g: subtract(meal.totals.fat_g, removed.fat_g),
                  fiber_g: subtract(meal.totals.fiber_g ?? 0, removed.fiber_g),
                },
              },
        ),
      });
    }
    try {
      await deleteFoodLog(id);
      showGameToast('Registro removido.', { variant: 'info' });
    } catch (error) {
      setDay(previous);
      showGameToast(getErrorMessage(error, 'Não foi possível remover.'), { variant: 'error' });
    } finally {
      removingIdsRef.current.delete(id);
      setRemovingIds((ids) => {
        const next = new Set(ids);
        next.delete(id);
        return next;
      });
    }
  };

  const repeatPreviousMeal = async (meal: MealType) => {
    if (repeatingMealsRef.current.has(meal)) return;
    repeatingMealsRef.current.add(meal);
    setRepeatingMeals((meals) => new Set(meals).add(meal));
    try {
      const created = await repeatMeal({
        from_day: addDaysSaoPaulo(today, -1),
        to_day: today,
        meal_type: meal,
      });
      if (created.length === 0) {
        showGameToast('Não há itens nessa refeição de ontem.', { variant: 'info' });
        return;
      }
      showGameToast(
        `${MEAL_TYPE_LABELS[meal]} repetido com ${created.length} ${created.length === 1 ? 'item' : 'itens'}.`,
        { variant: 'success' },
      );
      pulseLogged();
      await reload();
    } catch (error) {
      showGameToast(getErrorMessage(error, 'Não foi possível repetir a refeição.'), {
        variant: 'error',
      });
    } finally {
      repeatingMealsRef.current.delete(meal);
      setRepeatingMeals((meals) => {
        const next = new Set(meals);
        next.delete(meal);
        return next;
      });
    }
  };

  const onMealRewardChange = (next: NutritionMealRewardStatus) => {
    setDay((current) => (current ? { ...current, meal_reward: next } : current));
  };

  const emitMealStatesUpdated = () => {
    window.dispatchEvent(new CustomEvent('evolyn:nutrition-meal-states-updated'));
  };

  const skipMeal = async (meal: MealType) => {
    if (skipBusyMealsRef.current.has(meal)) return;
    skipBusyMealsRef.current.add(meal);
    setSkipBusyMeals((meals) => new Set(meals).add(meal));
    const previous = day;
    setDay((current) =>
      current
        ? {
            ...current,
            skipped_meals: [...new Set([...(current.skipped_meals ?? []), meal])],
          }
        : current,
    );
    try {
      await skipNutritionMeal({ meal_type: meal, day_key: today });
      emitMealStatesUpdated();
      const refreshed = await getNutritionDay(today);
      setDay((current) =>
        current ? { ...current, skipped_meals: refreshed.skipped_meals, meal_reward: refreshed.meal_reward } : refreshed,
      );
      showGameToast(`${MEAL_TYPE_LABELS[meal]} marcada como pulada.`, { variant: 'info' });
    } catch (error) {
      setDay(previous);
      showGameToast(getErrorMessage(error, 'Não foi possível marcar como pulada.'), {
        variant: 'error',
      });
    } finally {
      skipBusyMealsRef.current.delete(meal);
      setSkipBusyMeals((meals) => {
        const next = new Set(meals);
        next.delete(meal);
        return next;
      });
    }
  };

  const undoSkipMeal = async (meal: MealType) => {
    if (skipBusyMealsRef.current.has(meal)) return;
    skipBusyMealsRef.current.add(meal);
    setSkipBusyMeals((meals) => new Set(meals).add(meal));
    const previous = day;
    setDay((current) =>
      current
        ? {
            ...current,
            skipped_meals: (current.skipped_meals ?? []).filter((item) => item !== meal),
          }
        : current,
    );
    try {
      await undoSkipNutritionMeal({ meal_type: meal, day_key: today });
      emitMealStatesUpdated();
      const refreshed = await getNutritionDay(today);
      setDay((current) =>
        current ? { ...current, skipped_meals: refreshed.skipped_meals, meal_reward: refreshed.meal_reward } : refreshed,
      );
      showGameToast(`${MEAL_TYPE_LABELS[meal]} de volta ao plano.`, { variant: 'success' });
    } catch (error) {
      setDay(previous);
      showGameToast(getErrorMessage(error, 'Não foi possível desfazer.'), { variant: 'error' });
    } finally {
      skipBusyMealsRef.current.delete(meal);
      setSkipBusyMeals((meals) => {
        const next = new Set(meals);
        next.delete(meal);
        return next;
      });
    }
  };

  if (initialLoading) {
    return (
      <div className="nutrition-page flex flex-col gap-4 pb-24">
        <GamePageHeader title="Alimentação" />
        <NutritionSkeleton />
      </div>
    );
  }

  if (!setupComplete || wizardMode === 'first') {
    return (
      <div className="nutrition-page flex flex-col gap-4 pb-24">
        <GamePageHeader title="Alimentação" />
        <p className="nutrition-setup-pending">
          Monte seu plano alimentar quando quiser — a navegação continua livre.
        </p>
        <NutritionSetupWizard
          open
          mode="first"
          profile={profile!}
          onClose={() => {
            navigate('/');
          }}
          onCompleted={(next, options) => {
            setProfile(next);
            setWizardMode(null);
            void reload();
            if (options?.openImport) {
              setTab('progresso');
              setRequestPlanImport(true);
            }
          }}
        />
      </div>
    );
  }

  return (
    <div
      className="nutrition-page flex flex-col gap-4 pb-24"
      aria-busy={initialLoading || refreshing || undefined}
    >
      <GamePageHeader title="Alimentação" />

      <div className="nutrition-tabs" role="tablist" aria-label="Áreas de alimentação">
        {(
          [
            ['hoje', 'Hoje', Utensils],
            ['receitas', 'Receitas', CookingPot],
            ['progresso', 'Progresso', ChartNoAxesCombined],
          ] as const
        ).map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            className={tab === id ? 'is-on' : undefined}
            onClick={() => selectTab(id)}
          >
            <Icon size={15} aria-hidden className="nutrition-tabs__icon" />
            {label}
          </button>
        ))}
      </div>

      {initialLoading && <NutritionSkeleton />}

      {!initialLoading && setupComplete && tab === 'hoje' && (
        <div key={`hoje-${tabAnimKey}`} className="nutrition-tab-panel">
          <NutritionToday
            profile={profile!}
            day={day}
            previousDay={previousDay}
            recipeSuggestion={recipeSuggestion}
            onOpenMeal={openMeal}
            onRemoveLog={(id) => void removeLog(id)}
            onOpenRecipe={setRecipeId}
            onRepeatMeal={(meal) => void repeatPreviousMeal(meal)}
            onProfileChange={setProfile}
            onReload={() => {
              pulseLogged();
              void reload();
            }}
            onMealRewardChange={onMealRewardChange}
            onSkipMeal={(meal) => void skipMeal(meal)}
            onUndoSkipMeal={(meal) => void undoSkipMeal(meal)}
            skipBusyMeals={skipBusyMeals}
            repeatingMeals={repeatingMeals}
            removingIds={removingIds}
            justLogged={justLogged}
          />
        </div>
      )}

      {!initialLoading && setupComplete && tab === 'receitas' && (
        <div key={`receitas-${tabAnimKey}`} className="nutrition-tab-panel">
          <NutritionRecipes onOpenRecipe={setRecipeId} />
        </div>
      )}

      {!initialLoading && setupComplete && (
        <NutritionProgress
          profile={profile!}
          onProfileSaved={setProfile}
          weightOpen={weightOpen}
          onWeightOpenChange={setWeightOpen}
          showContent={tab === 'progresso'}
          onOpenPlan={() => setWizardMode('edit')}
          requestImportOpen={requestPlanImport}
          onImportRequestHandled={() => setRequestPlanImport(false)}
        />
      )}

      <NutritionFoodPicker
        open={pickerOpen && setupComplete}
        dayKey={today}
        mealType={mealType}
        onMealTypeChange={setMealType}
        onClose={() => setPickerOpen(false)}
        onLogged={() => {
          pulseLogged();
          void reload();
        }}
      />

      <NutritionRecipeDetail
        recipeId={setupComplete ? recipeId : null}
        dayKey={today}
        onClose={() => setRecipeId(null)}
        onLogged={() => {
          pulseLogged();
          void reload();
        }}
      />

      {wizardMode === 'edit' && (
        <NutritionSetupWizard
          open
          mode="edit"
          profile={profile}
          onClose={() => setWizardMode(null)}
          onCompleted={(next, options) => {
            setProfile(next);
            setWizardMode(null);
            void reload();
            if (options?.openImport) {
              setTab('progresso');
              setRequestPlanImport(true);
            }
          }}
        />
      )}
    </div>
  );
}
