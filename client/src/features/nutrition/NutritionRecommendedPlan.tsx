import { useEffect, useMemo, useState } from 'react';
import { Check, ChevronDown, ClipboardList, LoaderCircle, Plus, RefreshCw, X } from 'lucide-react';
import { showGameToast } from '@/lib/game-toast';
import { getErrorMessage } from '@/lib/api-errors';
import { playClick, playSuccess } from '@/lib/sounds';
import {
  clearMealLogs,
  logMealBatch,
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
} from '@shared/nutrition';
import { getTodaySaoPaulo } from '@shared/utils/timezone';
import { FoodEmojiMark } from './FoodEmojiMark';
import { NutritionMealComposer } from './NutritionMealComposer';

const FOOD_PREVIEW_LIMIT = 4;
const CORE_MEAL_TYPES = MEAL_TYPE_ORDER.filter((type) => type !== 'other');

function mealKey(meal: MealPlanSuggestion): string {
  return meal.slot_id ?? meal.meal_type;
}

function mealTime(profile: NutritionProfile, mealType: MealType): string | null {
  return (
    profile.preferences.meal_reminders?.find((row) => row.meal_type === mealType && row.enabled)
      ?.time ?? null
  );
}

async function resolvePlanLines(meal: MealPlanSuggestion): Promise<MealComposerLine[]> {
  const lines: MealComposerLine[] = [];
  for (const [index, food] of meal.foods.entries()) {
    const key = `${meal.slot_id ?? meal.meal_type}:${index}:${food.name}`;
    const imported = meal.slot_id?.startsWith('imported:') || food.imported_status != null;
    const quantity = food.quantity === undefined && !imported ? 1 : food.quantity;
    const validQuantity =
      typeof quantity === 'number' && Number.isFinite(quantity) && quantity > 0;
    const pending = (): MealComposerLine => ({
      key: `pending:${key}`,
      food_id: null,
      name: food.name,
      quantity: 1,
      source_quantity: quantity,
      source_unit: food.unit,
      needs_quantity_review: !validQuantity,
    });
    const unit = food.unit?.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim() ?? null;
    const countUnit = !unit || ['un', 'unidade', 'unidades', 'porcao', 'porcoes'].includes(unit);
    const supportedUnit = countUnit || unit === 'g' || unit === 'grama' || unit === 'gramas';
    if (
      typeof quantity !== 'number' || !Number.isFinite(quantity) || quantity <= 0 || !supportedUnit
    ) {
      const unresolved = pending();
      unresolved.needs_quantity_review = !validQuantity || !supportedUnit;
      lines.push(unresolved);
      continue;
    }
    if (
      food.imported_status !== 'unmatched' && food.food_id && food.catalog_macros &&
      food.resolved_quantity != null && Number.isFinite(food.resolved_quantity) && food.resolved_quantity > 0
    ) {
      lines.push({
        key: `${food.food_id}:${key}`,
        food_id: food.food_id,
        name: food.name,
        quantity: food.resolved_quantity,
        calories: food.catalog_macros.calories,
        protein_g: food.catalog_macros.protein_g,
        carbs_g: food.catalog_macros.carbs_g,
        fat_g: food.catalog_macros.fat_g,
        serving_description: food.serving_description,
        emoji: food.emoji,
        name_fold: food.name_fold,
      });
      continue;
    }
    const results = await searchFoods(food.name);
    const exact = results.filter((item) => item.name_fold === food.name_fold || item.name.toLowerCase() === food.name.toLowerCase());
    const match = exact.length === 1 ? exact[0] : undefined;
    if (match) {
      if (unit === 'g' || unit === 'grama' || unit === 'gramas') {
        if (match.serving_grams && match.serving_grams > 0) {
          lines.push(mealComposerLineFromFood(match, quantity / match.serving_grams, { key }));
        } else {
          const unresolved = pending();
          unresolved.needs_quantity_review = true;
          lines.push(unresolved);
        }
      } else {
        lines.push(mealComposerLineFromFood(match, quantity, { key }));
      }
    } else {
      lines.push(pending());
    }
  }
  return lines;
}

export function NutritionRecommendedPlan({
  plan,
  summary,
  profile,
  skippedMeals,
  onProfileChange,
  onLogged,
  onSkip,
  onUndoSkip,
  skipBusyMeals,
  dayMeals,
  onOpenMeal,
}: {
  plan: MealPlanSuggestion[];
  summary: MealPlanDaySummary;
  profile: NutritionProfile;
  skippedMeals?: MealType[];
  onProfileChange: (next: NutritionProfile) => void;
  onLogged: () => void | Promise<void>;
  onSkip?: (meal: MealType) => void;
  onUndoSkip?: (meal: MealType) => void;
  skipBusyMeals?: ReadonlySet<MealType>;
  dayMeals?: Array<{ meal_type: MealType; logs: unknown[] }>;
  onOpenMeal?: (meal: MealType) => void;
}) {
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [flashMeal, setFlashMeal] = useState<string | null>(null);
  const [registeredFlash, setRegisteredFlash] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Partial<Record<string, MealComposerLine[]>>>({});
  const [editingMeal, setEditingMeal] = useState<string | null>(null);
  const [editLines, setEditLines] = useState<MealComposerLine[]>([]);
  const [expandedRegistered, setExpandedRegistered] = useState<Partial<Record<string, boolean>>>({});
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
    const key = mealKey(meal);
    const draft = drafts[key];
    if (draft) return draft;
    return meal.foods.map((food, index) => ({
      key: `plan:${key}:${index}:${food.name}`,
      food_id: food.food_id ?? null,
      name: food.name,
      quantity: food.resolved_quantity ?? (food.quantity != null && food.quantity > 0 ? food.quantity : 1),
      calories: food.catalog_macros?.calories,
      protein_g: food.catalog_macros?.protein_g,
      carbs_g: food.catalog_macros?.carbs_g,
      fat_g: food.catalog_macros?.fat_g,
      serving_description: food.serving_description,
      emoji: food.emoji,
      name_fold: food.name_fold,
      source_quantity: food.quantity === undefined && !meal.slot_id?.startsWith('imported:') && food.imported_status == null ? 1 : food.quantity,
      source_unit: food.unit,
      needs_quantity_review: Boolean((meal.slot_id?.startsWith('imported:') || food.imported_status != null) && food.resolved_quantity == null),
    }));
  };

  const openEditor = async (meal: MealPlanSuggestion) => {
    try {
      const key = mealKey(meal);
      const existing = drafts[key];
      const lines = existing ?? await resolvePlanLines(meal);
      setEditLines(lines);
      setEditingMeal(key);
    } catch (error) {
      showGameToast(getErrorMessage(error, 'Não foi possível abrir a edição.'), {
        variant: 'error',
      });
    }
  };

  const registerMeal = async (meal: MealPlanSuggestion) => {
    const key = mealKey(meal);
    let resolved = drafts[key];
    if (!resolved) {
      resolved = await resolvePlanLines(meal);
    }
    const items = resolved.filter((line) => line.food_id);
    if (items.length !== resolved.length) {
      showGameToast('Toque no alimento pendente para escolher uma opção do catálogo.', { variant: 'info' });
      return;
    }
    if (items.length === 0) {
      showGameToast('Adicione um alimento à refeição para registrar.', { variant: 'info' });
      return;
    }
    const { queued } = await logMealBatch({
      meal_type: meal.meal_type,
      day_key: today,
      items: items.map((item) => ({
        food_id: item.food_id!,
        quantity: item.quantity,
      })),
    });
    if (queued) {
      showGameToast('Sem internet: refeição guardada. Ela é enviada quando a conexão voltar.', { variant: 'info' });
      return;
    }
    playSuccess();
    setDrafts((current) => {
      const next = { ...current };
      delete next[key];
      return next;
    });
    setExpandedRegistered((current) => ({ ...current, [key]: false }));
    setRegisteredFlash(key);
    window.setTimeout(
      () => setRegisteredFlash((current) => (current === key ? null : current)),
      900,
    );
    await onLogged();
    showGameToast(
      items.length === 1
        ? `${items[0]!.name} registrado.`
        : `${items.length} alimentos de ${MEAL_TYPE_LABELS[meal.meal_type]} registrados.`,
      { variant: 'success' },
    );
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
    await onLogged();
  };

  const totals = plan.reduce((total, meal) => {
    const mealTotals = drafts[mealKey(meal)] ? sumComposerMacros(drafts[mealKey(meal)]!) : meal.macros;
    return {
      calories: total.calories + mealTotals.calories,
      protein_g: total.protein_g + mealTotals.protein_g,
      carbs_g: total.carbs_g + mealTotals.carbs_g,
      fat_g: total.fat_g + mealTotals.fat_g,
      known: total.known && mealTotals.known !== false,
    };
  }, { calories: 0, protein_g: 0, carbs_g: 0, fat_g: 0, known: true });
  const pct = totals.known && summary.calorie_target && summary.calorie_target > 0
    ? Math.round(totals.calories / summary.calorie_target * 100)
    : null;
  const editingPlan = editingMeal ? plan.find((meal) => mealKey(meal) === editingMeal) : null;
  const togglePinnedFood = async (foodName: string, pinned: boolean) => {
    if (!editingPlan) return;
    await run(`pin-editor:${editingPlan.meal_type}:${foodName}`, async () => {
      const next = await pinRecommendedFood({
        meal_type: editingPlan.meal_type,
        food_name: foodName,
        pin: pinned,
      });
      onProfileChange(next);
      await onLogged();
    });
  };
  const missingTypes = CORE_MEAL_TYPES.filter(
    (type) => !plan.some((meal) => meal.meal_type === type),
  );

  return (
    <>
      <section className="nutrition-plan" aria-label="Plano do dia">
        <header className="nutrition-plan__head">
          <div>
            <h3>
              <ClipboardList size={15} aria-hidden /> Plano do dia
            </h3>
            {summary.calorie_target != null ? (
              <p className="nutrition-plan__sub">Meta: {Math.round(summary.calorie_target)} kcal</p>
            ) : null}
          </div>
          {pct != null ? <span className="nutrition-plan__pct">~{pct}% da meta</span> : null}
        </header>

        <div className="nutrition-plan__totals">
            {totals.known !== false ? (
              <>
                <strong className="nutrition-plan__kcal">≈ {Math.round(totals.calories)} kcal</strong>
                <p className="nutrition-plan__macros">
                  {Math.round(totals.protein_g)}g proteína · {Math.round(totals.carbs_g)}g carbo ·{' '}
                  {Math.round(totals.fat_g)}g gordura
                </p>
              </>
            ) : null}
            {summary.calorie_target != null && totals.known !== false ? (
            <div className="nutrition-bar nutrition-plan__bar" aria-hidden>
              <i style={{ width: `${Math.min(100, Math.max(0, pct ?? 0))}%` }} />
            </div>
          ) : null}
          <p className="nutrition-plan__note">{Object.keys(drafts).length > 0 ? 'Ideias para o dia. Ajuste ao seu apetite e à sua rotina.' : summary.note}</p>
        </div>

        <div className="nutrition-plan__list">
          {plan.map((meal) => {
            const key = mealKey(meal);
            const registered = mealRegistered(meal.meal_type);
            const skipped = skippedSet.has(meal.meal_type);
            const time = mealTime(profile, meal.meal_type);
            const lines = linesForMeal(meal);
            const preview = lines.slice(0, FOOD_PREVIEW_LIMIT);
            const hidden = Math.max(0, lines.length - preview.length);
            const draftMacros = drafts[key]
              ? sumComposerMacros(drafts[key]!)
              : meal.macros;
            const statusLabel = registered ? 'Registrada' : skipped ? 'Pulada' : 'Pendente';
            const collapsed = registered && !expandedRegistered[key];
            const registering = busyKey === `log-meal:${key}`;
            const cancelling = busyKey === `cancel:${key}`;
            const mealBusy = Boolean(
              busyKey?.includes(`:${key}`) || busyKey?.endsWith(`:${key}`),
            );

            return (
              <article
                key={key}
                className={[
                  'nutrition-plan-meal',
                  `is-${meal.meal_type}`,
                  busyKey === `swap:${key}` || flashMeal === key
                    ? 'is-swapping'
                    : '',
                  registeredFlash === key || registered ? 'is-registered' : '',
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
                        playClick();
                        setExpandedRegistered((current) => ({
                          ...current,
                          [key]: !current[key],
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
                          {drafts[key] && !registered ? ' · editada' : ''}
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
                    {!collapsed && draftMacros.known !== false ? (
                      <p className="nutrition-plan-meal__macroline">
                          <>
                            <em>{Math.round(draftMacros.calories)} kcal</em>
                            <span>
                              P {Math.round(draftMacros.protein_g)}g · C{' '}
                              {Math.round(draftMacros.carbs_g)}g · G {Math.round(draftMacros.fat_g)}g
                            </span>
                          </>
                      </p>
                    ) : null}
                  </header>

                  {!collapsed ? (
                    <>
                      {meal.reason && !drafts[key] ? (
                        <p className="nutrition-plan-meal__reason">{meal.reason}</p>
                      ) : null}

                      <ul className="nutrition-plan-meal__foods">
                        {preview.map((line) => {
                          const planFood = meal.foods.find((food) => food.name === line.name);
                          const pinned = planFood?.pinned;
                          const importedQuantity = drafts[key] ? undefined : planFood?.quantity;
                          const importedUnit = planFood?.unit;
                          return (
                            <li key={line.key}>
                              <button
                                type="button"
                                className={`nutrition-plan-meal__food${pinned ? ' is-pinned' : ''}`}
                                disabled={registered || skipped || Boolean(busyKey)}
                                aria-label={`Editar ${MEAL_TYPE_LABELS[meal.meal_type]}: ${line.name}`}
                                onClick={() => { playClick(); void openEditor(meal); }}
                              >
                                <FoodEmojiMark
                                  name={line.name}
                                  name_fold={line.name_fold}
                                  emoji={line.emoji}
                                  className="nutrition-plan-meal__emoji"
                                />
                                <span>
                                  {line.name}
                                  {importedQuantity != null
                                    ? ` · ${importedQuantity.toLocaleString('pt-BR')}${importedUnit ? ` ${importedUnit}` : '×'}`
                                    : line.quantity !== 1
                                      ? ` · ${line.quantity.toLocaleString('pt-BR')}×`
                                      : ''}
                                </span>
                                {pinned ? (
                                  <span className="nutrition-plan-meal__pin">Fixada</span>
                                ) : null}
                              </button>
                              {!registered && !skipped ? (
                                <button
                                  type="button"
                                  className="nutrition-plan-meal__remove-food"
                                  aria-label={`Remover ${line.name} da sugestão`}
                                  disabled={Boolean(busyKey)}
                                  onClick={() => {
                                    playClick();
                                    setDrafts((current) => ({
                                      ...current,
                                      [key]: lines.filter((item) => item.key !== line.key),
                                    }));
                                  }}
                                >
                                  <X size={13} aria-hidden />
                                </button>
                              ) : null}
                            </li>
                          );
                        })}
                      </ul>
                      {lines.length === 0 && !registered && !skipped ? (
                        <button type="button" className="nutrition-plan-meal__more" onClick={() => { playClick(); void openEditor(meal); }}>
                          <Plus size={14} aria-hidden /> Adicionar alimento
                        </button>
                      ) : null}
                      {hidden > 0 ? (
                        <button
                          type="button"
                          className="nutrition-plan-meal__more"
                          onClick={() => { playClick(); void openEditor(meal); }}
                        >
                          +{hidden} {hidden === 1 ? 'item' : 'itens'}
                        </button>
                      ) : null}

                      <div className="nutrition-plan-meal__actions">
                        {!registered ? (
                          <button
                          type="button"
                          className="nutrition-plan-meal__swap"
                          disabled={busyKey === `swap:${key}`}
                          aria-busy={busyKey === `swap:${key}`}
                            onClick={() => {
                              playClick();
                              void run(`swap:${key}`, async () => {
                                setFlashMeal(key);
                                const next = await swapRecommendedMeal({
                                  meal_type: meal.meal_type,
                                });
                                setDrafts((current) => {
                                  const copy = { ...current };
                                  delete copy[key];
                                  return copy;
                                });
                                onProfileChange(next);
                                await onLogged();
                                window.setTimeout(
                                  () =>
                                    setFlashMeal((current) =>
                                      current === key ? null : current,
                                    ),
                                  420,
                                );
                              });
                            }}
                          >
                            <RefreshCw
                              size={13}
                              aria-hidden
                              className={
                                busyKey === `swap:${key}` ? 'is-spinning' : undefined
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
                            onClick={() => {
                              playClick();
                              void run(`cancel:${key}`, () => cancelRegistration(meal.meal_type));
                            }}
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
                            disabled={registering || Boolean(busyKey) || lines.length === 0}
                            aria-busy={registering}
                            onClick={() => { playClick(); void run(`log-meal:${key}`, () => registerMeal(meal)); }}
                          >
                            {registering ? (
                              <>
                                <LoaderCircle size={13} className="is-spinning" aria-hidden />{' '}
                                Registrando…
                              </>
                            ) : registeredFlash === key ? (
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
                              onClick={() => { playClick(); onUndoSkip(meal.meal_type); }}
                            >
                              Desfazer
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="nutrition-plan-meal__skip"
                              disabled={skipBusyMeals?.has(meal.meal_type)}
                              onClick={() => { playClick(); onSkip(meal.meal_type); }}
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
              onClick={() => { playClick(); onOpenMeal(missingTypes[0]!); }}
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
              onClick={() => { playClick(); onOpenMeal('other'); }}
            >
              <Plus size={16} aria-hidden />
              <span>
                <strong>Adicionar refeição</strong>
                <small>Registrar algo a mais no dia</small>
              </span>
            </button>
          ) : null}
        </div>


      </section>

      <NutritionMealComposer
        open={Boolean(editingMeal && editingPlan)}
        title={
          editingPlan
            ? `Editar ${MEAL_TYPE_LABELS[editingPlan.meal_type]}`
            : 'Editar refeição'
        }
        subtitle="Ajuste os alimentos e as porções."
        initialLines={editLines}
        pinnedFoods={editingPlan?.foods.filter((food) => food.pinned).map((food) => food.name)}
        onTogglePinned={editingPlan ? togglePinnedFood : undefined}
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
