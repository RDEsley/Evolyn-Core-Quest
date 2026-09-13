import { useState } from 'react';
import { FileUp, Upload } from 'lucide-react';
import { GameButton } from '@/components/ui/GameButton';
import { Modal } from '@/components/ui/Modal';
import { showGameToast } from '@/lib/game-toast';
import { getErrorMessage } from '@/lib/api-errors';
import {
  createFoodLog,
  parseNutritionPlanImport,
  searchFoods,
  upsertNutritionProfile,
} from '@/lib/api/nutrition';
import {
  MEAL_TYPE_LABELS,
  type MealType,
  type NutritionProfile,
  type ParsedNutritionPlan,
} from '@shared/nutrition';
import { getTodaySaoPaulo } from '@shared/utils/timezone';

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
  const today = getTodaySaoPaulo();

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

  const applyDraft = async () => {
    if (!draft || saving) return;
    setSaving(true);
    try {
      const slots = Array.from(
        new Set(
          draft.meals
            .map((meal) => meal.meal_type)
            .filter((meal): meal is MealType => meal !== 'other'),
        ),
      );
      if (slots.length > 0) {
        const next = await upsertNutritionProfile({
          preferences: {
            ...profile.preferences,
            planned_meal_slots: slots,
            plan_imported_at: new Date().toISOString(),
          },
        });
        onProfileChange(next);
      }

      let logged = 0;
      for (const meal of draft.meals) {
        for (const item of meal.items) {
          if (item.status !== 'matched' || !item.matched_food_name) continue;
          const foods = await searchFoods(item.matched_food_name);
          const food =
            foods.find((row) => row.name === item.matched_food_name) ?? foods[0];
          if (!food) continue;
          await createFoodLog({
            food_id: food.id,
            meal_type: meal.meal_type,
            quantity: item.quantity && item.quantity > 0 ? item.quantity : 1,
            day_key: today,
          });
          logged += 1;
        }
      }
      showGameToast(
        logged > 0
          ? `Plano aplicado: ${logged} itens registrados.`
          : 'Slots do plano salvos. Itens não reconhecidos ficaram de fora.',
        { variant: 'success' },
      );
      setOpen(false);
      setDraft(null);
      onApplied();
    } catch (error) {
      showGameToast(getErrorMessage(error, 'Não foi possível aplicar o plano.'), {
        variant: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <button type="button" className="nutrition-import-trigger" onClick={() => setOpen(true)}>
        <Upload size={14} aria-hidden /> Importar plano
      </button>

      <Modal
        open={open}
        onClose={() => {
          if (saving) return;
          setOpen(false);
          setDraft(null);
        }}
        labelledBy="nutrition-import-title"
        variant="wide"
      >
        <h2 id="nutrition-import-title" className="text-base font-extrabold text-stone-800">
          Importar plano
        </h2>
        <p className="nutrition-import__hint">
          Envie um PDF selecionável ou TXT. Revise antes de salvar — nada é aplicado
          automaticamente. PDFs escaneados não têm OCR nesta versão.
        </p>

        <label className="nutrition-import__file">
          <FileUp size={16} aria-hidden />
          <span>{parsing ? 'Lendo arquivo…' : 'Escolher PDF ou TXT'}</span>
          <input
            type="file"
            accept=".pdf,.txt,text/plain,application/pdf"
            disabled={parsing || saving}
            onChange={(e) => void onFile(e.target.files?.[0] ?? null)}
          />
        </label>

        {draft ? (
          <div className="nutrition-import__review">
            {draft.message ? <p className="nutrition-import__warn">{draft.message}</p> : null}
            {draft.meals.map((meal, index) => (
              <article key={`${meal.meal_type}-${index}`}>
                <strong>
                  {meal.label}
                  {meal.time ? ` · ${meal.time}` : ''}
                </strong>
                <ul>
                  {meal.items.map((item, itemIndex) => (
                    <li key={`${item.raw_line}-${itemIndex}`}>
                      <span>{item.raw_line}</span>
                      <em className={item.status === 'matched' ? 'is-ok' : 'is-miss'}>
                        {item.status === 'matched'
                          ? item.matched_food_name
                          : 'Não reconhecido'}
                      </em>
                    </li>
                  ))}
                </ul>
              </article>
            ))}
            <div className="flex justify-end gap-2 mt-3">
              <GameButton
                variant="ghost"
                className="!w-auto px-4"
                disabled={saving}
                onClick={() => setDraft(null)}
              >
                Descartar
              </GameButton>
              <GameButton
                className="!w-auto px-5"
                disabled={saving || draft.scanned || draft.meals.length === 0}
                onClick={() => void applyDraft()}
              >
                {saving ? 'Salvando…' : 'Confirmar e salvar'}
              </GameButton>
            </div>
          </div>
        ) : null}

        <p className="nutrition-import__legend">
          Labels: {Object.values(MEAL_TYPE_LABELS).slice(0, 4).join(', ')}…
        </p>
      </Modal>
    </>
  );
}
