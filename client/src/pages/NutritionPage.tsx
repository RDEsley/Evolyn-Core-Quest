import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { PageLoader } from '@/components/ui/PageLoader';
import { GameTabs } from '@/components/ui/GameTabs';
import { getGameTabId, getGameTabPanelId } from '@/lib/game-tab-ids';
import { showGameToast } from '@/lib/game-toast';
import { getErrorMessage } from '@/lib/api-errors';
import {
  deleteFoodLog,
  getNutritionDay,
  getNutritionProfile,
  repeatMeal,
  skipNutritionMeal,
  undoSkipNutritionMeal,
  type NutritionMealRewardStatus,
} from '@/lib/api/nutrition';
import {
  MEAL_TYPE_LABELS,
  type MealType,
  type NutritionProfile,
} from '@shared/nutrition';
import { addDaysSaoPaulo, getTodaySaoPaulo } from '@shared/utils/timezone';
import { idempotencyKeyToUuid } from '@shared/utils/idempotency';
import { NutritionSetupWizard } from '@/features/nutrition/NutritionSetupWizard';
import { NutritionToday } from '@/features/nutrition/NutritionToday';
import { NutritionRecipes } from '@/features/nutrition/NutritionRecipes';
import { NutritionRecipeDetail } from '@/features/nutrition/NutritionRecipeDetail';
import { NutritionProgress } from '@/features/nutrition/NutritionProgress';
import { NutritionFoodPicker } from '@/features/nutrition/NutritionFoodPicker';
import { isMealTypeParam } from '@/features/nutrition/nutrition-utils';
import { ChartNoAxesCombined, CookingPot, Utensils } from 'lucide-react';
import { NUTRITION_GIFT_CLAIMED_EVENT } from '@/lib/daily-gift-ui';
import { NUTRITION_OUTBOX_KIND } from '@/lib/api/nutrition';
import { OUTBOX_DONE_EVENT, type OutboxDoneDetail } from '@/offline/outbox';
import '@/styles/ev-nutrition.css';

type TabId = 'hoje' | 'receitas' | 'progresso';

type DayPayload = Awaited<ReturnType<typeof getNutritionDay>>;

export function NutritionPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const today = getTodaySaoPaulo();

  const initialTab = searchParams.get('tab');
  const initialTabId: TabId = initialTab === 'receitas' || initialTab === 'progresso' ? initialTab : 'hoje';
  const [tab, setTab] = useState<TabId>(initialTabId);
  const [visitedTabs, setVisitedTabs] = useState<Set<TabId>>(() => new Set([initialTabId]));
  const [profile, setProfile] = useState<NutritionProfile | null>(null);
  const [day, setDay] = useState<DayPayload | null>(null);
  const [previousDay, setPreviousDay] = useState<DayPayload | null>(null);
  const [initialLoading, setInitialLoading] = useState(true);
  const [profileLoadError, setProfileLoadError] = useState(false);
  const [dayLoadError, setDayLoadError] = useState(false);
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
    setProfileLoadError(false);
    setDayLoadError(false);
    try {
      const nextProfile = await getNutritionProfile().catch((error: unknown) => {
        setProfileLoadError(true);
        throw error;
      });
      if (generation !== reloadGenerationRef.current) return;
      setProfile(nextProfile);
      if (!nextProfile?.setup_completed_at) {
        setWizardMode((current) => current ?? 'first');
        setDay(null);
        return;
      }
      const [nextDay, priorDay] = await Promise.all([
        getNutritionDay(today).catch((error: unknown) => {
          setDayLoadError(true);
          throw error;
        }),
        getNutritionDay(addDaysSaoPaulo(today, -1)).catch(() => null),
      ]);
      if (generation !== reloadGenerationRef.current) return;
      setDay(nextDay);
      setPreviousDay(priorDay);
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

  const refreshCurrentDay = useCallback(async () => {
    const generation = ++reloadGenerationRef.current;
    setRefreshing(true);
    try {
      const currentDay = await getNutritionDay(today);
      if (generation !== reloadGenerationRef.current) return;
      setDay(currentDay);
      setDayLoadError(false);
    } catch (error) {
      if (generation === reloadGenerationRef.current) setDayLoadError(true);
      showGameToast(getErrorMessage(error, 'Não foi possível atualizar o registro de hoje.'), { variant: 'error' });
    } finally {
      if (generation === reloadGenerationRef.current) setRefreshing(false);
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

  // Refeição registrada sem internet chegou ao servidor: atualiza o diário.
  useEffect(() => {
    const onOutboxDone = (event: Event) => {
      const { entry } = (event as CustomEvent<OutboxDoneDetail>).detail;
      if (entry.kind === NUTRITION_OUTBOX_KIND) void refreshCurrentDay();
    };
    window.addEventListener(OUTBOX_DONE_EVENT, onOutboxDone);
    return () => window.removeEventListener(OUTBOX_DONE_EVENT, onOutboxDone);
  }, [refreshCurrentDay]);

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
      setVisitedTabs((current) => new Set(current).add('hoje'));
      if (isMealTypeParam(refeicao)) setMealType(refeicao);
      setPickerOpen(true);
      const next = new URLSearchParams(searchParams);
      next.delete('acao');
      next.delete('refeicao');
      setSearchParams(next, { replace: true });
    } else if (acao === 'registrar-peso') {
      setTab('progresso');
      setVisitedTabs((current) => new Set(current).add('progresso'));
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
    setVisitedTabs((current) => new Set(current).add(id));
    const next = new URLSearchParams(searchParams);
    if (id === 'hoje') next.delete('tab');
    else next.set('tab', id);
    setSearchParams(next, { replace: true });
  };

  const removeLog = async (id: string) => {
    if (removingIdsRef.current.has(id)) return;
    removingIdsRef.current.add(id);
    setRemovingIds((ids) => new Set(ids).add(id));
    try {
      await deleteFoodLog(id);
      await refreshCurrentDay();
      showGameToast('Registro removido.', { variant: 'info' });
    } catch (error) {
      await refreshCurrentDay();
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
      const fromDay = addDaysSaoPaulo(today, -1);
      const sourceLogIds = (previousDay?.meals.find((entry) => entry.meal_type === meal)?.logs ?? [])
        .map((entry) => entry.id)
        .sort();
      const idempotencyKey = await idempotencyKeyToUuid(
        `repeat-meal:${fromDay}:${today}:${meal}:${sourceLogIds.join(',')}`,
      );
      const created = await repeatMeal({
        from_day: fromDay,
        to_day: today,
        meal_type: meal,
        idempotency_key: idempotencyKey,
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
      await refreshCurrentDay();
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
      await refreshCurrentDay();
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
      await reload();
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

  if (initialLoading) return <PageLoader />;

  if (!profile && profileLoadError) {
    return (
      <div className="ev nutrition-page nutrition1" data-tone="alimentacao" role="alert">
        <header className="nutrition1__head"><h1 className="ev-title-xl">Alimentação</h1></header>
        <p>Não foi possível carregar seu perfil. Tente novamente.</p>
        <button type="button" onClick={() => void reload()} disabled={refreshing}>
          {refreshing ? 'Carregando…' : 'Tentar novamente'}
        </button>
      </div>
    );
  }

  if (profile && dayLoadError && !day) {
    return (
      <div className="ev nutrition-page nutrition1" data-tone="alimentacao" role="alert">
        <header className="nutrition1__head"><h1 className="ev-title-xl">Alimentação</h1></header>
        <p>Não foi possível carregar o diário de hoje. Seus registros não foram alterados.</p>
        <button type="button" onClick={() => void reload()} disabled={refreshing}>
          {refreshing ? 'Carregando…' : 'Tentar novamente'}
        </button>
      </div>
    );
  }

  if (!setupComplete || wizardMode === 'first') {
    return (
      <div className="ev nutrition-page nutrition1" data-tone="alimentacao">
        <header className="nutrition1__head"><h1 className="ev-title-xl">Alimentação</h1></header>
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
              setVisitedTabs((current) => new Set(current).add('progresso'));
              setRequestPlanImport(true);
            }
          }}
        />
      </div>
    );
  }

  return (
    <div
      className="ev nutrition-page nutrition1"
      data-tone="alimentacao"
      aria-busy={initialLoading || refreshing || undefined}
    >
      <header className="nutrition1__head">
        <h1 className="ev-title-xl">Alimentação</h1>
      </header>

      <GameTabs
        id="nutrition"
        label="Áreas de alimentação"
        className="ev-seg nutrition1__tabs"
        buttonClassName="ev-seg__item"
        value={tab}
        onChange={(next) => selectTab(next as typeof tab)}
        items={[
          { id: 'hoje', label: <><Utensils size={16} aria-hidden />Hoje</> },
          { id: 'receitas', label: <><CookingPot size={16} aria-hidden />Receitas</> },
          { id: 'progresso', label: <><ChartNoAxesCombined size={16} aria-hidden />Progresso</> },
        ]}
      />

      {dayLoadError && day && (
        <div className="nutrition-refresh-notice" role="status">
          <span>Não foi possível atualizar o diário. Estes são os últimos dados carregados.</span>
          <button type="button" onClick={() => void refreshCurrentDay()} disabled={refreshing}>
            {refreshing ? 'Atualizando…' : 'Tentar novamente'}
          </button>
        </div>
      )}


      {!initialLoading && setupComplete && (
        <div
          id={getGameTabPanelId('nutrition', 'hoje')}
          role="tabpanel"
          aria-labelledby={getGameTabId('nutrition', 'hoje')}
          tabIndex={0}
          className="nutrition-tab-panel min-w-0 outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
          hidden={tab !== 'hoje' || !visitedTabs.has('hoje')}
        >
          {visitedTabs.has('hoje') && <NutritionToday
            profile={profile!}
            day={day}
            previousDay={previousDay}
            onOpenMeal={openMeal}
            onRemoveLog={(id) => void removeLog(id)}
            onRepeatMeal={(meal) => void repeatPreviousMeal(meal)}
            onProfileChange={setProfile}
            onReload={async () => {
              pulseLogged();
              await refreshCurrentDay();
            }}
            onMealRewardChange={onMealRewardChange}
            onSkipMeal={(meal) => void skipMeal(meal)}
            onUndoSkipMeal={(meal) => void undoSkipMeal(meal)}
            skipBusyMeals={skipBusyMeals}
            repeatingMeals={repeatingMeals}
            removingIds={removingIds}
            justLogged={justLogged}
          />}
        </div>
      )}

      {!initialLoading && setupComplete && (
        <div
          id={getGameTabPanelId('nutrition', 'receitas')}
          role="tabpanel"
          aria-labelledby={getGameTabId('nutrition', 'receitas')}
          tabIndex={0}
          className="nutrition-tab-panel min-w-0 outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
          hidden={tab !== 'receitas' || !visitedTabs.has('receitas')}
        >
          {visitedTabs.has('receitas') && <NutritionRecipes onOpenRecipe={setRecipeId} />}
        </div>
      )}

      {!initialLoading && setupComplete && (
        <div
          id={getGameTabPanelId('nutrition', 'progresso')}
          role="tabpanel"
          aria-labelledby={getGameTabId('nutrition', 'progresso')}
          tabIndex={0}
          className="nutrition-tab-panel min-w-0 outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
          hidden={tab !== 'progresso'}
        ><NutritionProgress
          profile={profile!}
          onProfileSaved={(next) => {
            setProfile(next);
            void refreshCurrentDay();
          }}
          weightOpen={weightOpen}
          onWeightOpenChange={setWeightOpen}
          showContent={tab === 'progresso'}
          onOpenPlan={() => setWizardMode('edit')}
          requestImportOpen={requestPlanImport}
          onImportRequestHandled={() => setRequestPlanImport(false)}
        /></div>
      )}

      <NutritionFoodPicker
        open={pickerOpen && setupComplete}
        dayKey={today}
        mealType={mealType}
        onMealTypeChange={setMealType}
        onClose={() => setPickerOpen(false)}
        onLogged={() => {
          pulseLogged();
          void refreshCurrentDay();
        }}
      />

      <NutritionRecipeDetail
        recipeId={setupComplete ? recipeId : null}
        dayKey={today}
        onClose={() => setRecipeId(null)}
        onLogged={() => {
          pulseLogged();
          void refreshCurrentDay();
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
              setVisitedTabs((current) => new Set(current).add('progresso'));
              setRequestPlanImport(true);
            }
          }}
        />
      )}
    </div>
  );
}
