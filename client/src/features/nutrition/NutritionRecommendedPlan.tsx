import { useEffect, useMemo, useState } from 'react';
import { Check, ChefHat, ChevronDown, LoaderCircle, Pencil, Pin, Plus, RefreshCw, Sparkles } from 'lucide-react';
import { showGameToast } from '@/lib/game-toast';
import { getErrorMessage } from '@/lib/api-errors';
import {
  clearMealLogs,
  createFoodLogsBatch,
  pinRecommendedFood,
  searchFoods,
  swapRecommendedMeal,
} from '@/lib/api/nutrition';
import {
  MEAL_TYPE_LABELS,
  MEAL_TYPE_ORDER,
  mealComposerLineFromFood,
  sumComposerMacros,
  type MealComposerLine,
  type MealPlanDaySummary,
  type MealPlanSuggestion,
  type MealType,
  type NutritionProfile,
  type RecipeRecord,
} from '@shared/nutrition';
import { getTodaySaoPaulo } from '@shared/utils/timezone';
import { FoodEmojiMark } from './FoodEmojiMark';
import { NutritionMealComposer } from './NutritionMealComposer';

const FOOD_PREVIEW_LIMIT = 4;
const CORE_MEAL_TYPES = MEAL_TYPE_ORDER.filter((type) => type !== 'other');

function mealTime(profile: NutritionProfile, mealType: MealType): string | null {
  return (
    profile.preferences.meal_reminders?.find((row) => row.meal_type === mealType && row.enabled)
      ?.time ?? null
  );
}

async function resolvePlanLines(meal: MealPlanSuggestion): Promise<MealComposerLine[]> {
  const lines: MealComposerLine[] = [];
  for (const food of meal.foods) {
    const results = await searchFoods(food.name);
    const match =
      results.find((item) => item.name.toLowerCase() === food.name.toLowerCase()) ?? results[0];
    if (match) {
      lines.push(mealComposerLineFromFood(match, 1));
    } else {
      lines.push({
        key: `missing:${food.name}`,
        food_id: null,
        name: food.name,
        quantity: 1,
      });
    }
  }
  return lines;
}

export function NutritionRecommendedPlan({
  plan,
  summary,
  profile,
  recipeSuggestion,
  skippedMeals,
  onProfileChange,
  onLogged,
  onOpenRecipe,
  onSkip,
  onUndoSkip,
  skipBusyMeals,
  dayMeals,
  onOpenMeal,
}: {
  plan: MealPlanSuggestion[];
  summary: MealPlanDaySummary;
  profile: NutritionProfile;
  recipeSuggestion?: RecipeRecord | null;
  skippedMeals?: MealType[];
  onProfileChange: (next: NutritionProfile) => void;
  onLogged: () => void;
  onOpenRecipe?: (id: string) => void;
  onSkip?: (meal: MealType) => void;
  onUndoSkip?: (meal: MealType) => void;
  skipBusyMeals?: ReadonlySet<MealType>;
  dayMeals?: Array<{ meal_type: MealType; logs: unknown[] }>;
  onOpenMeal?: (meal: MealType) => void;
}) {
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [flashMeal, setFlashMeal] = useState<MealType | null>(null);
  const [registeredFlash, setRegisteredFlash] = useState<MealType | null>(null);
  const [drafts, setDrafts] = useState<Partial<Record<MealType, MealComposerLine[]>>>({});
  const [editingMeal, setEditingMeal] = useState<MealType | null>(null);
  const [editLines, setEditLines] = useState<MealComposerLine[]>([]);
  const [expandedRegistered, setExpandedRegistered] = useState<Partial<Record<MealType, boolean>>>({});
  const today = getTodaySaoPaulo();
  const skippedSet = useMemo(() => new Set(skippedMeals ?? []), [skippedMeals]);

  useEffect(() => {
    setDrafts({});
  }, [plan]);

  if (plan.length === 0) return null;

  const mealRegistered = (mealType: MealType) =>
    (dayMeals?.find((row) => row.meal_type === mealType)?.logs.length ?? 0) > 0;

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

  const linesForMeal = (meal: MealPlanSuggestion): MealComposerLine[] => {
    const draft = drafts[meal.meal_type];
    if (draft) return draft;
    return meal.foods.map((food, index) => ({
      key: `plan:${meal.meal_type}:${index}:${food.name}`,
      food_id: null,
      name: food.name,
      quantity: 1,
    }));
  };

  const openEditor = async (meal: MealPlanSuggestion) => {
    try {
      const existing = drafts[meal.meal_type];
      const lines = existing?.length ? existing : await resolvePlanLines(meal);
      setEditLines(lines);
      setEditingMeal(meal.meal_type);
    } catch (error) {
      showGameToast(getErrorMessage(error, 'Não foi possível abrir a edição.'), {
        variant: 'error',
      });
    }
  };

  const registerMeal = async (meal: MealPlanSuggestion) => {
    let resolved = drafts[meal.meal_type];
    if (!resolved || resolved.length === 0) {
      resolved = await resolvePlanLines(meal);
    }
    const items = resolved.filter((line) => line.food_id);
    if (items.length === 0) {
      showGameToast('Nenhum alimento encontrado no catálogo.', { variant: 'info' });
      return;
    }
    await createFoodLogsBatch({
      meal_type: meal.meal_type,
      day_key: today,
      items: items.map((item) => ({
        food_id: item.food_id!,
        quantity: item.quantity,
      })),
    });
    setDrafts((current) => {
      const next = { ...current };
      delete next[meal.meal_type];
      return next;
    });
    setExpandedRegistered((current) => ({ ...current, [meal.meal_type]: false }));
    setRegisteredFlash(meal.meal_type);
    window.setTimeout(
      () => setRegisteredFlash((current) => (current === meal.meal_type ? null : current)),
      900,
    );
    showGameToast(
      items.length === 1
        ? `${items[0]!.name} registrado.`
        : `${items.length} alimentos de ${MEAL_TYPE_LABELS[meal.meal_type]} registrados.`,
      { variant: 'success' },
    );
    onLogged();
  };

  const cancelRegistration = async (mealType: MealType) => {
    const result = await clearMealLogs({ meal_type: mealType, day_key: today });
    setExpandedRegistered((current) => {
      const next = { ...current };
      delete next[mealType];
      return next;
    });
    showGameToast(
      result.removed > 0 ? 'Registro da refeição cancelado.' : 'Nada para cancelar.',
      { variant: 'success' },
    );
    onLogged();
  };

  const totals = summary.totals;
  const pct = summary.plan_vs_target_pct;
  const editingPlan = editingMeal ? plan.find((meal) => meal.meal_type === editingMeal) : null;
  const missingTypes = CORE_MEAL_TYPES.filter(
    (type) => !plan.some((meal) => meal.meal_type === type),
  );

  return (
    <>
      <section className="nutrition-plan" aria-label="Plano do dia">
        <header className="nutrition-plan__head">
          <div>
            <h3>
              <Sparkles size={15} aria-hidden /> Plano do dia
            </h3>
            {summary.calorie_target != null ? (
              <p className="nutrition-plan__sub">Meta: {Math.round(summary.calorie_target)} kcal</p>
            ) : null}
          </div>
          {pct != null ? <span className="nutrition-plan__pct">~{pct}% da meta</span> : null}
        </header>

        <div className="nutrition-plan__totals">
          <strong className="nutrition-plan__kcal">≈ {Math.round(totals.calories)} kcal</strong>
          <p className="nutrition-plan__macros">
            {Math.round(totals.protein_g)}g proteína · {Math.round(totals.carbs_g)}g carbo ·{' '}
            {Math.round(totals.fat_g)}g gordura
          </p>
          {summary.calorie_target != null ? (
            <div className="nutrition-bar nutrition-plan__bar" aria-hidden>
              <i style={{ width: `${Math.min(100, Math.max(0, pct ?? 0))}%` }} />
            </div>
          ) : null}
          {summary.note ? <p className="nutrition-plan__note">{summary.note}</p> : null}
        </div>

        <div className="nutrition-plan__list">
          {plan.map((meal) => {
            const registered = mealRegistered(meal.meal_type);
            const skipped = skippedSet.has(meal.meal_type);
            const time = mealTime(profile, meal.meal_type);
            const lines = linesForMeal(meal);
            const preview = lines.slice(0, FOOD_PREVIEW_LIMIT);
            const hidden = Math.max(0, lines.length - preview.length);
            const draftMacros = drafts[meal.meal_type]
              ? sumComposerMacros(drafts[meal.meal_type]!)
              : meal.macros;
            const statusLabel = registered ? 'Registrada' : skipped ? 'Pulada' : 'Pendente';
            const collapsed = registered && !expandedRegistered[meal.meal_type];
            const registering = busyKey === `log-meal:${meal.meal_type}`;
            const cancelling = busyKey === `cancel:${meal.meal_type}`;
            const mealBusy = Boolean(
              busyKey?.includes(`:${meal.meal_type}`) || busyKey?.endsWith(`:${meal.meal_type}`),
            );

            return (
              <article
                key={meal.meal_type}
                className={[
                  'nutrition-plan-meal',
                  `is-${meal.meal_type}`,
                  busyKey === `swap:${meal.meal_type}` || flashMeal === meal.meal_type
                    ? 'is-swapping'
                    : '',
                  registeredFlash === meal.meal_type || registered ? 'is-registered' : '',
                  collapsed ? 'is-collapsed' : '',
                  skipped ? 'is-skipped' : '',
                  mealBusy ? 'is-busy' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
              >
                <span className="nutrition-plan-meal__rail" aria-hidden />
                <div className="nutrition-plan-meal__body">
                  <header className="nutrition-plan-meal__head">
                    <button
                      type="button"
                      className="nutrition-plan-meal__title"
                      aria-expanded={registered ? !collapsed : undefined}
                      onClick={() => {
                        if (!registered) return;
                        setExpandedRegistered((current) => ({
                          ...current,
                          [meal.meal_type]: !current[meal.meal_type],
                        }));
                      }}
                    >
                      <span
                        className={`nutrition-plan-meal__bubble is-${meal.meal_type}${registered ? ' is-checked' : ''}`}
                        aria-hidden
                      >
                        {registered ? <Check size={11} strokeWidth={3} /> : null}
                      </span>
                      <div>
                        <strong>{MEAL_TYPE_LABELS[meal.meal_type]}</strong>
                        <small>
                          {time ? `${time} · ` : ''}
                          {statusLabel}
                          {drafts[meal.meal_type] && !registered ? ' · editada' : ''}
                        </small>
                      </div>
                      {registered ? (
                        <ChevronDown
                          size={16}
                          className={`nutrition-plan-meal__chevron${collapsed ? '' : ' is-open'}`}
                          aria-hidden
                        />
                      ) : null}
                    </button>
                    {!collapsed ? (
                      <p className="nutrition-plan-meal__macroline">
                        <em>{Math.round(draftMacros.calories)} kcal</em>
                        <span>
                          P {Math.round(draftMacros.protein_g)}g · C{' '}
                          {Math.round(draftMacros.carbs_g)}g · G {Math.round(draftMacros.fat_g)}g
                        </span>
                      </p>
                    ) : null}
                  </header>

                  {!collapsed ? (
                    <>
                      {meal.reason && !drafts[meal.meal_type] ? (
                        <p className="nutrition-plan-meal__reason">{meal.reason}</p>
                      ) : null}

                      <ul className="nutrition-plan-meal__foods">
                        {preview.map((line) => {
                          const pinned = meal.foods.find((food) => food.name === line.name)?.pinned;
                          return (
                            <li key={line.key}>
                              <span
                                className={`nutrition-plan-meal__food${pinned ? ' is-pinned' : ''}`}
                              >
                                <FoodEmojiMark
                                  name={line.name}
                                  name_fold={line.name_fold}
                                  emoji={line.emoji}
                                  className="nutrition-plan-meal__emoji"
                                />
                                <span>
                                  {line.name}
                                  {line.quantity !== 1 ? ` · ${line.quantity}×` : ''}
                                </span>
                                {pinned ? (
                                  <span className="nutrition-plan-meal__pin">
                                    <Pin size={11} aria-hidden /> Fixada
                                  </span>
                                ) : null}
                              </span>
                              {!registered && !skipped ? (
                                <button
                                  type="button"
                                  className="nutrition-plan-meal__pin-btn"
                                  aria-label={
                                    pinned ? `Desafixar ${line.name}` : `Fixar ${line.name}`
                                  }
                                  disabled={busyKey === `pin:${meal.meal_type}:${line.name}`}
                                  onClick={() =>
                                    void run(`pin:${meal.meal_type}:${line.name}`, async () => {
                                      const next = await pinRecommendedFood({
                                        meal_type: meal.meal_type,
                                        food_name: line.name,
                                        pin: !pinned,
                                      });
                                      onProfileChange(next);
                                      onLogged();
                                    })
                                  }
                                >
                                  <Pin size={12} />
                                </button>
                              ) : null}
                            </li>
                          );
                        })}
                        {!registered && !skipped ? (
                          <li>
                            <button
                              type="button"
                              className="nutrition-plan-meal__edit-chip"
                              onClick={() => void openEditor(meal)}
                            >
                              <Pencil size={12} aria-hidden /> Editar
                            </button>
                          </li>
                        ) : null}
                      </ul>
                      {hidden > 0 ? (
                        <button
                          type="button"
                          className="nutrition-plan-meal__more"
                          onClick={() => void openEditor(meal)}
                        >
                          +{hidden} {hidden === 1 ? 'item' : 'itens'}
                        </button>
                      ) : null}

                      <div className="nutrition-plan-meal__actions">
                        {!registered ? (
                          <button
                            type="button"
                            className="nutrition-plan-meal__swap"
                            disabled={busyKey === `swap:${meal.meal_type}`}
                            aria-busy={busyKey === `swap:${meal.meal_type}`}
                            onClick={() =>
                              void run(`swap:${meal.meal_type}`, async () => {
                                setFlashMeal(meal.meal_type);
                                const next = await swapRecommendedMeal({
                                  meal_type: meal.meal_type,
                                });
                                setDrafts((current) => {
                                  const copy = { ...current };
                                  delete copy[meal.meal_type];
                                  return copy;
                                });
                                onProfileChange(next);
                                onLogged();
                                window.setTimeout(
                                  () =>
                                    setFlashMeal((current) =>
                                      current === meal.meal_type ? null : current,
                                    ),
                                  420,
                                );
                              })
                            }
                          >
                            <RefreshCw
                              size={13}
                              aria-hidden
                              className={
                                busyKey === `swap:${meal.meal_type}` ? 'is-spinning' : undefined
                              }
                            />
                            Trocar
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="nutrition-plan-meal__cancel"
                            disabled={cancelling || Boolean(busyKey)}
                            aria-busy={cancelling}
                            onClick={() =>
                              void run(`cancel:${meal.meal_type}`, () =>
                                cancelRegistration(meal.meal_type),
                              )
                            }
                          >
                            {cancelling ? (
                              <>
                                <LoaderCircle size={13} className="is-spinning" aria-hidden />{' '}
                                Cancelando…
                              </>
                            ) : (
                              'Cancelar registro'
                            )}
                          </button>
                        )}

                        {!registered && !skipped ? (
                          <button
                            type="button"
                            className="nutrition-plan-meal__register"
                            disabled={registering || Boolean(busyKey)}
                            aria-busy={registering}
                            onClick={() =>
                              void run(`log-meal:${meal.meal_type}`, () => registerMeal(meal))
                            }
                          >
                            {registering ? (
                              <>
                                <LoaderCircle size={13} className="is-spinning" aria-hidden />{' '}
                                Registrando…
                              </>
                            ) : registeredFlash === meal.meal_type ? (
                              <>
                                <Check size={13} aria-hidden /> Registrado
                              </>
                            ) : (
                              'Registrar'
                            )}
                          </button>
                        ) : null}

                        {!registered && onSkip && onUndoSkip ? (
                          skipped ? (
                            <button
                              type="button"
                              className="nutrition-plan-meal__skip"
                              disabled={skipBusyMeals?.has(meal.meal_type)}
                              onClick={() => onUndoSkip(meal.meal_type)}
                            >
                              Desfazer
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="nutrition-plan-meal__skip"
                              disabled={skipBusyMeals?.has(meal.meal_type)}
                              onClick={() => onSkip(meal.meal_type)}
                            >
                              {skipBusyMeals?.has(meal.meal_type)
                                ? 'Salvando…'
                                : 'Pulei essa refeição'}
                            </button>
                          )
                        ) : null}
                      </div>
                    </>
                  ) : null}
                </div>
              </article>
            );
          })}

          {onOpenMeal && missingTypes.length > 0 ? (
            <button
              type="button"
              className="nutrition-plan-add"
              onClick={() => onOpenMeal(missingTypes[0]!)}
            >
              <Plus size={16} aria-hidden />
              <span>
                <strong>Adicionar refeição</strong>
                <small>Incluir {MEAL_TYPE_LABELS[missingTypes[0]!].toLowerCase()} ou outra</small>
              </span>
            </button>
          ) : onOpenMeal ? (
            <button
              type="button"
              className="nutrition-plan-add"
              onClick={() => onOpenMeal('other')}
            >
              <Plus size={16} aria-hidden />
              <span>
                <strong>Adicionar refeição</strong>
                <small>Registrar algo a mais no dia</small>
              </span>
            </button>
          ) : null}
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

      <NutritionMealComposer
        open={Boolean(editingMeal && editingPlan)}
        title={
          editingPlan
            ? `Editar ${MEAL_TYPE_LABELS[editingPlan.meal_type]}`
            : 'Editar refeição'
        }
        subtitle="Ajuste só esta refeição de hoje — o plano base não muda."
        initialLines={editLines}
        confirmLabel="Aplicar na refeição"
        onClose={() => {
          setEditingMeal(null);
          setEditLines([]);
        }}
        onConfirm={(lines) => {
          if (!editingMeal) return;
          setDrafts((current) => ({ ...current, [editingMeal]: lines }));
          showGameToast('Refeição atualizada. Registre quando quiser.', { variant: 'success' });
        }}
      />
    </>
  );
}
