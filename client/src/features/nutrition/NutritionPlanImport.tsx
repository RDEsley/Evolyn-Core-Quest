import { useMemo, useState } from 'react';
import { CheckCircle2, FileUp, Trash2, Upload } from 'lucide-react';
import { GameButton } from '@/components/ui/GameButton';
import { Modal } from '@/components/ui/Modal';
import { showGameToast } from '@/lib/game-toast';
import { getErrorMessage } from '@/lib/api-errors';
import {
  parseNutritionPlanImport,
  searchFoods,
  upsertNutritionProfile,
} from '@/lib/api/nutrition';
import {
  MEAL_TYPE_LABELS,
  MEAL_TYPE_ORDER,
  type MealType,
  type NutritionProfile,
  type ParsedNutritionPlan,
  type ImportedMealBlock,
  type ImportedMealItem,
} from '@shared/nutrition';
import { foldText } from '@shared/utils/text-fold';

function readFileAsText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(reader.error ?? new Error('Falha ao ler arquivo.'));
    reader.readAsText(file);
  });
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result ?? '');
      const base64 = result.includes(',') ? result.split(',')[1]! : result;
      resolve(base64);
    };
    reader.onerror = () => reject(reader.error ?? new Error('Falha ao ler PDF.'));
    reader.readAsDataURL(file);
  });
}

const EDITABLE_MEALS = MEAL_TYPE_ORDER.filter((meal) => meal !== 'other');

export function NutritionPlanImport({
  profile,
  onProfileChange,
  onApplied,
}: {
  profile: NutritionProfile;
  onProfileChange: (next: NutritionProfile) => void;
  onApplied: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [draft, setDraft] = useState<ParsedNutritionPlan | null>(null);
  const [reminderConfirm, setReminderConfirm] = useState(false);

  const previewTotals = useMemo(() => {
    if (!draft) return null;
    return {
      meals: draft.meals.length,
      items: draft.meals.reduce((sum, meal) => sum + meal.items.length, 0),
      matched: draft.meals.reduce(
        (sum, meal) => sum + meal.items.filter((item) => item.status === 'matched').length,
        0,
      ),
    };
  }, [draft]);

  const unmatchedCount = useMemo(
    () =>
      draft?.meals.reduce(
        (sum, meal) => sum + meal.items.filter((item) => item.status === 'unmatched').length,
        0,
      ) ?? 0,
    [draft],
  );

  const onFile = async (file: File | null) => {
    if (!file) return;
    setParsing(true);
    setDraft(null);
    try {
      const lower = file.name.toLowerCase();
      let parsed: ParsedNutritionPlan;
      if (lower.endsWith('.pdf')) {
        const pdf_base64 = await readFileAsBase64(file);
        parsed = await parseNutritionPlanImport({ pdf_base64 });
      } else {
        const text = await readFileAsText(file);
        parsed = await parseNutritionPlanImport({ text });
      }
      setDraft(parsed);
      if (parsed.scanned || parsed.message) {
        showGameToast(parsed.message ?? 'Revise o plano importado.', {
          variant: parsed.scanned ? 'error' : 'info',
        });
      }
    } catch (error) {
      showGameToast(getErrorMessage(error, 'Falha na importação.'), { variant: 'error' });
    } finally {
      setParsing(false);
    }
  };

  const updateMeal = (index: number, patch: Partial<ImportedMealBlock>) => {
    setDraft((current) => {
      if (!current) return current;
      return {
        ...current,
        meals: current.meals.map((meal, mealIndex) =>
          mealIndex === index ? { ...meal, ...patch } : meal,
        ),
      };
    });
  };

  const updateItem = (
    mealIndex: number,
    itemIndex: number,
    patch: Partial<ImportedMealItem>,
  ) => {
    setDraft((current) => {
      if (!current) return current;
      return {
        ...current,
        meals: current.meals.map((meal, mIdx) => {
          if (mIdx !== mealIndex) return meal;
          return {
            ...meal,
            items: meal.items.map((item, iIdx) =>
              iIdx === itemIndex ? { ...item, ...patch } : item,
            ),
          };
        }),
      };
    });
  };

  const removeMeal = (index: number) => {
    setDraft((current) =>
      current
        ? { ...current, meals: current.meals.filter((_, mealIndex) => mealIndex !== index) }
        : current,
    );
  };

  const removeItem = (mealIndex: number, itemIndex: number) => {
    setDraft((current) => {
      if (!current) return current;
      return {
        ...current,
        meals: current.meals.map((meal, mIdx) => {
          if (mIdx !== mealIndex) return meal;
          return { ...meal, items: meal.items.filter((_, iIdx) => iIdx !== itemIndex) };
        }),
      };
    });
  };

  const rematchItem = async (mealIndex: number, itemIndex: number, query: string) => {
    const foods = await searchFoods(query);
    const folded = foldText(query);
    const exact = foods.filter((row) => foldText(row.name) === folded);
    const food =
      exact.length === 1
        ? exact[0]
        : exact.length > 1
          ? null
          : foods.length === 1
            ? foods[0]
            : null;
    updateItem(mealIndex, itemIndex, {
      food_query: query,
      matched_food_name: food?.name ?? null,
      status: food ? 'matched' : 'unmatched',
    });
  };

  const wouldOverwriteReminders = (plan: ParsedNutritionPlan) => {
    const existing = profile.preferences.meal_reminders ?? [];
    return plan.meals.some((meal) => {
      if (!meal.time || meal.meal_type === 'other') return false;
      const current = existing.find((row) => row.meal_type === meal.meal_type);
      return Boolean(current && current.time && current.time !== meal.time);
    });
  };

  const persistDraft = async (updateReminders: boolean) => {
    if (!draft || saving || draft.scanned) return;
    if (unmatchedCount > 0) {
      showGameToast(
        `${unmatchedCount} item(ns) ainda não foram mapeados. Revise o alimento antes de salvar.`,
        { variant: 'error' },
      );
      return;
    }
    setSaving(true);
    try {
      const slots = Array.from(
        new Set(
          draft.meals
            .map((meal) => meal.meal_type)
            .filter((meal): meal is MealType => meal !== 'other'),
        ),
      );

      const nextReminders = [...(profile.preferences.meal_reminders ?? [])];
      if (updateReminders) {
        for (const meal of draft.meals) {
          if (!meal.time || meal.meal_type === 'other') continue;
          const existing = nextReminders.findIndex((row) => row.meal_type === meal.meal_type);
          if (existing >= 0) {
            nextReminders[existing] = {
              ...nextReminders[existing]!,
              time: meal.time,
              enabled: true,
            };
          } else {
            nextReminders.push({
              meal_type: meal.meal_type,
              label: MEAL_TYPE_LABELS[meal.meal_type],
              time: meal.time,
              weekdays: [1, 2, 3, 4, 5, 6, 0],
              enabled: true,
            });
          }
        }
      }

      const next = await upsertNutritionProfile({
        preferences: {
          ...profile.preferences,
          planned_meal_slots: slots.length > 0 ? slots : profile.preferences.planned_meal_slots,
          meal_reminders: nextReminders,
          plan_imported_at: new Date().toISOString(),
          imported_meal_plan: {
            source: draft.source,
            imported_at: new Date().toISOString(),
            meals: draft.meals,
            raw_excerpt: draft.raw_excerpt,
          },
        },
      });
      onProfileChange(next);
      showGameToast(
        updateReminders
          ? 'Plano salvo e lembretes de refeição atualizados. Nada foi registrado como consumo.'
          : 'Plano alimentar salvo. Nada foi registrado como consumo — use Registrar quando comer.',
        { variant: 'success' },
      );
      setOpen(false);
      setDraft(null);
      setReminderConfirm(false);
      onApplied();
    } catch (error) {
      showGameToast(getErrorMessage(error, 'Não foi possível aplicar o plano.'), {
        variant: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  const applyDraft = async () => {
    if (!draft || saving || draft.scanned) return;
    if (wouldOverwriteReminders(draft)) {
      setReminderConfirm(true);
      return;
    }
    await persistDraft(true);
  };

  const closeModal = () => {
    if (saving) return;
    setOpen(false);
    setDraft(null);
    setReminderConfirm(false);
  };

  return (
    <>
      <button type="button" className="nutrition-import-trigger" onClick={() => setOpen(true)}>
        <Upload size={14} aria-hidden /> Importar plano
      </button>

      <Modal
        open={open}
        onClose={closeModal}
        labelledBy="nutrition-import-title"
        variant="wide"
        autoFocus={false}
      >
        <div className="nutrition-import-modal">
          <header className="nutrition-import-modal__header">
            <div>
              <p className="nutrition-import-modal__eyebrow">Plano alimentar</p>
              <h2 id="nutrition-import-title">Importar plano</h2>
            </div>
          </header>

          <p className="nutrition-import-modal__lead">
            Envie um PDF com texto selecionável ou um TXT. O Evolyn monta um plano reutilizável —
            sem registrar consumo nem liberar Folhas.
          </p>

          <label className={`nutrition-import-file${parsing ? ' is-busy' : ''}`}>
            <span className="nutrition-import-file__icon" aria-hidden>
              <FileUp size={18} />
            </span>
            <span className="nutrition-import-file__copy">
              <strong>{parsing ? 'Lendo arquivo…' : 'Escolher PDF ou TXT'}</strong>
              <small>Texto selecionável funciona melhor. OCR ainda não está disponível.</small>
            </span>
            <input
              type="file"
              accept=".pdf,.txt,text/plain,application/pdf"
              disabled={parsing || saving}
              onChange={(event) => void onFile(event.target.files?.[0] ?? null)}
            />
          </label>

          {draft?.scanned ? (
            <p className="nutrition-import-alert" role="alert">
              Este PDF parece escaneado (sem texto selecionável). Envie um PDF com texto ou um TXT.
            </p>
          ) : null}

          {draft && !draft.scanned ? (
            <div className="nutrition-import-review">
              {previewTotals ? (
                <div className="nutrition-import-review__summary">
                  <CheckCircle2 size={15} aria-hidden />
                  <span>
                    {previewTotals.meals} refeições · {previewTotals.matched}/
                    {previewTotals.items} itens mapeados
                  </span>
                </div>
              ) : null}
              {unmatchedCount > 0 ? (
                <p className="nutrition-import-alert" role="status">
                  Mapeie os {unmatchedCount} item(ns) pendentes antes de confirmar o plano.
                </p>
              ) : null}
              {draft.meals.map((meal, mealIndex) => (
                <article key={`${meal.meal_type}-${mealIndex}`} className="nutrition-import-meal">
                  <header>
                    <select
                      className="game-input"
                      aria-label="Tipo de refeição"
                      value={meal.meal_type}
                      onChange={(event) =>
                        updateMeal(mealIndex, {
                          meal_type: event.target.value as MealType,
                          label:
                            MEAL_TYPE_LABELS[event.target.value as MealType] ?? meal.label,
                        })
                      }
                    >
                      {EDITABLE_MEALS.map((type) => (
                        <option key={type} value={type}>
                          {MEAL_TYPE_LABELS[type]}
                        </option>
                      ))}
                    </select>
                    <input
                      className="game-input"
                      type="time"
                      aria-label="Horário"
                      value={meal.time ?? ''}
                      onChange={(event) =>
                        updateMeal(mealIndex, { time: event.target.value || null })
                      }
                    />
                    <button
                      type="button"
                      className="game-icon-btn"
                      aria-label="Remover refeição"
                      onClick={() => removeMeal(mealIndex)}
                    >
                      <Trash2 size={15} />
                    </button>
                  </header>
                  <ul>
                    {meal.items.map((item, itemIndex) => (
                      <li key={`${item.raw_line}-${itemIndex}`}>
                        <input
                          className="game-input"
                          value={item.food_query}
                          aria-label="Alimento"
                          onChange={(event) =>
                            updateItem(mealIndex, itemIndex, {
                              food_query: event.target.value,
                              status: 'unmatched',
                              matched_food_name: null,
                            })
                          }
                          onBlur={(event) =>
                            void rematchItem(mealIndex, itemIndex, event.target.value.trim())
                          }
                        />
                        <input
                          className="game-input"
                          inputMode="decimal"
                          value={item.quantity ?? ''}
                          aria-label="Quantidade"
                          onChange={(event) =>
                            updateItem(mealIndex, itemIndex, {
                              quantity: event.target.value
                                ? Number(event.target.value.replace(',', '.'))
                                : null,
                            })
                          }
                        />
                        <input
                          className="game-input"
                          value={item.unit ?? ''}
                          aria-label="Unidade"
                          onChange={(event) =>
                            updateItem(mealIndex, itemIndex, {
                              unit: event.target.value || null,
                            })
                          }
                        />
                        <small className={item.status === 'matched' ? 'is-ok' : 'is-warn'}>
                          {item.status === 'matched'
                            ? item.matched_food_name
                            : 'Não mapeado'}
                        </small>
                        <button
                          type="button"
                          className="game-icon-btn"
                          aria-label="Remover item"
                          onClick={() => removeItem(mealIndex, itemIndex)}
                        >
                          <Trash2 size={14} />
                        </button>
                      </li>
                    ))}
                  </ul>
                </article>
              ))}
            </div>
          ) : null}

          {reminderConfirm ? (
            <div
              className="nutrition-import-reminder-confirm"
              role="alertdialog"
              aria-labelledby="nutrition-reminder-confirm-title"
            >
              <strong id="nutrition-reminder-confirm-title">Atualizar lembretes?</strong>
              <p>
                O plano importado tem horários diferentes dos lembretes atuais. Deseja sobrescrever
                os lembretes de refeição?
              </p>
              <div className="nutrition-import-modal__actions">
                <GameButton
                  variant="ghost"
                  className="!w-auto px-4"
                  disabled={saving}
                  onClick={() => setReminderConfirm(false)}
                >
                  Voltar
                </GameButton>
                <GameButton
                  variant="secondary"
                  className="!w-auto px-4"
                  disabled={saving}
                  onClick={() => void persistDraft(false)}
                >
                  Só o plano
                </GameButton>
                <GameButton
                  className="!w-auto px-4"
                  disabled={saving}
                  onClick={() => void persistDraft(true)}
                >
                  {saving ? 'Salvando…' : 'Atualizar lembretes'}
                </GameButton>
              </div>
            </div>
          ) : (
            <div className="nutrition-import-modal__actions">
              <GameButton
                variant="ghost"
                className="!w-auto px-4"
                disabled={saving}
                onClick={closeModal}
              >
                Cancelar
              </GameButton>
              <GameButton
                className="!w-auto px-5"
                disabled={
                  !draft ||
                  draft.scanned ||
                  draft.meals.length === 0 ||
                  unmatchedCount > 0 ||
                  saving
                }
                onClick={() => void applyDraft()}
              >
                {saving ? 'Salvando…' : 'Confirmar plano'}
              </GameButton>
            </div>
          )}
        </div>
      </Modal>
    </>
  );
}
