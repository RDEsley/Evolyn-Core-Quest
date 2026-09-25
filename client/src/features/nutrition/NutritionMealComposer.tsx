import { useEffect, useMemo, useState } from 'react';
import { Plus, Search, Trash2, X } from 'lucide-react';
import { GameButton } from '@/components/ui/GameButton';
import { Modal } from '@/components/ui/Modal';
import { showGameToast } from '@/lib/game-toast';
import { getErrorMessage } from '@/lib/api-errors';
import { searchFoods } from '@/lib/api/nutrition';
import {
  mealComposerLineFromFood,
  sumComposerMacros,
  type MealComposerLine,
} from '@shared/nutrition';
import { FoodEmojiMark } from './FoodEmojiMark';

const PORTION_PRESETS = [0.5, 1, 1.5, 2, 3] as const;

export function NutritionMealComposer({
  open,
  title,
  subtitle,
  initialLines,
  confirmLabel = 'Salvar',
  onClose,
  onConfirm,
}: {
  open: boolean;
  title: string;
  subtitle?: string;
  initialLines: MealComposerLine[];
  confirmLabel?: string;
  onClose: () => void;
  onConfirm: (lines: MealComposerLine[]) => void | Promise<void>;
}) {
  const [lines, setLines] = useState<MealComposerLine[]>([]);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Awaited<ReturnType<typeof searchFoods>>>([]);
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setLines(initialLines.map((line) => ({ ...line })));
    setQuery('');
    setResults([]);
    setActiveKey(initialLines[0]?.key ?? null);
  }, [open, initialLines]);

  useEffect(() => {
    if (!open || !query.trim()) {
      setResults([]);
      return;
    }
    let cancelled = false;
    const handle = window.setTimeout(() => {
      void searchFoods(query)
        .then((next) => {
          if (!cancelled) setResults(next);
        })
        .catch(() => {
          if (!cancelled) setResults([]);
        });
    }, 220);
    return () => {
      cancelled = true;
      window.clearTimeout(handle);
    };
  }, [open, query]);

  const totals = useMemo(() => sumComposerMacros(lines), [lines]);
  const active = lines.find((line) => line.key === activeKey) ?? null;

  const setQuantity = (key: string, quantity: number) => {
    if (!Number.isFinite(quantity) || quantity <= 0) return;
    setLines((current) =>
      current.map((line) => (line.key === key ? { ...line, quantity, needs_quantity_review: false } : line)),
    );
  };

  const removeLine = (key: string) => {
    setLines((current) => {
      const next = current.filter((line) => line.key !== key);
      if (activeKey === key) setActiveKey(next[0]?.key ?? null);
      return next;
    });
  };

  const addFood = (food: (typeof results)[number]) => {
    if (active?.food_id == null && active) {
      const unit = active.source_unit?.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim() ?? null;
      const sourceQuantity = active.source_quantity;
      const validSourceQuantity = sourceQuantity != null && Number.isFinite(sourceQuantity) && sourceQuantity > 0;
      const countUnit = !unit || ['un', 'unidade', 'unidades', 'porcao', 'porcoes'].includes(unit);
      const canConvertGrams = (unit === 'g' || unit === 'grama' || unit === 'gramas')
        && validSourceQuantity && food.serving_grams != null && food.serving_grams > 0;
      const quantity = canConvertGrams
        ? sourceQuantity! / food.serving_grams!
        : validSourceQuantity && countUnit
          ? sourceQuantity
          : active.quantity;
      const replacement = mealComposerLineFromFood(food, quantity, {
        key: active.key,
        source_quantity: active.source_quantity,
        source_unit: active.source_unit,
        needs_quantity_review: !validSourceQuantity || (!canConvertGrams && !countUnit),
      });
      setLines((current) => current.map((line) => line.key === active.key ? replacement : line));
      setActiveKey(replacement.key);
      setQuery('');
      setResults([]);
      return;
    }

    setLines((current) => {
      const existing = current.find((line) => line.food_id === food.id);
      if (existing) {
        setActiveKey(existing.key);
        return current.map((line) =>
          line.key === existing.key ? { ...line, quantity: line.quantity + 1 } : line,
        );
      }
      const line = mealComposerLineFromFood(food, 1);
      setActiveKey(line.key);
      return [...current, line];
    });
    setQuery('');
    setResults([]);
  };

  const confirm = async () => {
    if (saving) return;
    if (lines.some((line) => line.needs_quantity_review)) {
      showGameToast('Revise a porção do alimento escolhido para confirmar a quantidade original.', { variant: 'warn' });
      return;
    }
    if (lines.some((line) => !line.food_id)) {
      showGameToast('Resolva ou remova explicitamente cada alimento pendente.', { variant: 'warn' });
      return;
    }
    if (lines.some((line) => !Number.isFinite(line.quantity) || line.quantity <= 0)) {
      showGameToast('A porção precisa ser um número maior que zero.', { variant: 'warn' });
      return;
    }
    if (lines.length === 0) {
      showGameToast('Adicione ao menos um alimento.', { variant: 'warn' });
      return;
    }
    setSaving(true);
    try {
      await onConfirm(lines);
      onClose();
    } catch (error) {
      showGameToast(getErrorMessage(error, 'Não foi possível salvar.'), { variant: 'error' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} labelledBy="nutrition-meal-composer-title" variant="wide" autoFocus={false}>
      <header className="nutrition-composer__head">
        <div>
          <h2 id="nutrition-meal-composer-title">{title}</h2>
          {subtitle ? <p>{subtitle}</p> : null}
        </div>
        <button type="button" className="nutrition-composer__close" aria-label="Fechar" onClick={onClose}>
          <X size={18} />
        </button>
      </header>

      <div className="nutrition-composer__totals" aria-live="polite">
        {totals.known ? (
          <>
            <strong>{Math.round(totals.calories)} kcal</strong>
            <span>P {Math.round(totals.protein_g)}g · C {Math.round(totals.carbs_g)}g · G {Math.round(totals.fat_g)}g</span>
          </>
        ) : <strong>Macros indisponíveis até resolver os itens destacados</strong>}
      </div>

      <ul className="nutrition-composer__list">
        {lines.map((line) => (
          <li key={line.key} className={line.food_id == null ? 'is-pending' : undefined}>
            <button
              type="button"
              className={`nutrition-composer__line${activeKey === line.key ? ' is-active' : ''}${line.food_id == null ? ' is-pending' : ''}`}
              onClick={() => setActiveKey(line.key)}
            >
              <FoodEmojiMark
                className="nutrition-food-row__emoji nutrition-food-row__emoji--inline"
                emoji={line.emoji}
                name={line.name}
                name_fold={line.name_fold}
              />
              <span>
                <strong>{line.name}</strong>
                <small>
                  {line.food_id == null
                    ? `Pendente · quantidade original: ${line.source_quantity ?? 'não informada'}${line.source_unit ? ` ${line.source_unit}` : ''}`
                    : `${line.quantity}×${line.serving_description ? ` · ${line.serving_description}` : ''} · ${Math.round((line.calories ?? 0) * line.quantity)} kcal`}
                </small>
                {line.needs_quantity_review ? <small>Revise a porção do catálogo antes de salvar.</small> : null}
              </span>
            </button>
            <button
              type="button"
              className="nutrition-composer__remove"
              aria-label={`Remover ${line.name}`}
              onClick={() => removeLine(line.key)}
            >
              <Trash2 size={14} />
            </button>
          </li>
        ))}
      </ul>

      {active ? (
        <div className="nutrition-composer__portions">
          <p className="nutrition-picker-caption">{active.food_id ? `Porção · ${active.name}` : `Escolha um alimento para substituir · ${active.name}`}</p>
          <div className="nutrition-composer__chips">
            {PORTION_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                className={active.quantity === preset ? 'is-on' : undefined}
                onClick={() => setQuantity(active.key, preset)}
              >
                {preset}×
              </button>
            ))}
          </div>
          <label className="text-sm">
            Manual
            <input
              className="game-input mt-1 w-full"
              type="number"
              min={0.25}
              step={0.25}
              value={active.quantity}
              onChange={(event) => setQuantity(active.key, Number(event.target.value))}
            />
          </label>
        </div>
      ) : null}

      <label className="nutrition-search mt-3">
        <Search size={15} aria-hidden />
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Buscar alimento para adicionar ou substituir"
          autoComplete="off"
        />
      </label>
      {results.length > 0 ? (
        <div className="nutrition-composer__results">
          {results.slice(0, 8).map((food) => (
            <button key={food.id} type="button" className="nutrition-food-row" onClick={() => addFood(food)}>
              <span className="nutrition-food-row__main" style={{ pointerEvents: 'none' }}>
                <FoodEmojiMark
                  className="nutrition-food-row__emoji"
                  emoji={food.emoji}
                  name={food.name}
                  name_fold={food.name_fold}
                />
                <span className="nutrition-food-row__copy">
                  <strong>{food.name}</strong>
                  <small>
                    {food.serving_description} · {Math.round(food.calories)} kcal
                  </small>
                </span>
              </span>
              <Plus size={14} aria-hidden />
            </button>
          ))}
        </div>
      ) : null}

      <div className="nutrition-composer__footer">
        <GameButton variant="ghost" onClick={onClose} disabled={saving}>
          Cancelar
        </GameButton>
        <GameButton onClick={() => void confirm()} disabled={saving || lines.length === 0}>
          {saving ? 'Salvando…' : confirmLabel}
        </GameButton>
      </div>
    </Modal>
  );
}
