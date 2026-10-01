import { useEffect, useMemo, useState } from 'react';
import { Minus, Pin, Plus, Search, Trash2, X } from 'lucide-react';
import { GameButton } from '@/components/ui/GameButton';
import { AppSurface } from '@/components/ui/AppSurface';
import { showGameToast } from '@/lib/game-toast';
import { getErrorMessage } from '@/lib/api-errors';
import { playClick } from '@/lib/sounds';
import { searchFoods } from '@/lib/api/nutrition';
import {
  mealComposerLineFromFood,
  sumComposerMacros,
  type MealComposerLine,
} from '@shared/nutrition';
import { FoodEmojiMark } from './FoodEmojiMark';

export function NutritionMealComposer({
  open,
  title,
  subtitle,
  initialLines,
  pinnedFoods = [],
  confirmLabel = 'Salvar',
  onClose,
  onConfirm,
  onTogglePinned,
}: {
  open: boolean;
  title: string;
  subtitle?: string;
  initialLines: MealComposerLine[];
  pinnedFoods?: string[];
  confirmLabel?: string;
  onClose: () => void;
  onConfirm: (lines: MealComposerLine[]) => void | Promise<void>;
  onTogglePinned?: (foodName: string, pinned: boolean) => void | Promise<void>;
}) {
  const [lines, setLines] = useState<MealComposerLine[]>([]);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Awaited<ReturnType<typeof searchFoods>>>([]);
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const [manualPortionKey, setManualPortionKey] = useState<string | null>(null);
  const [pinBusyName, setPinBusyName] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setLines(initialLines.map((line) => ({ ...line })));
    setQuery('');
    setResults([]);
    setActiveKey(initialLines[0]?.key ?? null);
    setManualPortionKey(null);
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
    if (!Number.isFinite(quantity) || quantity < 0.25 || quantity > 20) return;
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

  const adjustQuantity = (line: MealComposerLine, delta: number) => {
    const next = Math.max(0.25, Math.min(20, Math.round((line.quantity + delta) * 4) / 4));
    setQuantity(line.key, next);
  };

  const togglePinned = async (line: MealComposerLine) => {
    if (!onTogglePinned || pinBusyName) return;
    setPinBusyName(line.name);
    try {
      await onTogglePinned(line.name, !pinnedFoods.includes(line.name));
    } finally {
      setPinBusyName(null);
    }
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
      showGameToast('Confirme a porção do item destacado.', { variant: 'warn' });
      return;
    }
    if (lines.some((line) => !line.food_id)) {
      showGameToast('Escolha ou remova o alimento pendente.', { variant: 'warn' });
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
    <AppSurface open={open} coverBottomNav className="nutrition-composer-workspace" onClose={() => { if (!saving) onClose(); }} labelledBy="nutrition-meal-composer-title">
      <header className="nutrition-composer__head">
        <div>
          <h2 id="nutrition-meal-composer-title">{title}</h2>
          {subtitle ? <p>{subtitle}</p> : null}
        </div>
        <button type="button" className="nutrition-composer__close" aria-label="Fechar" disabled={saving} onClick={() => { playClick(); onClose(); }}>
          <X size={18} />
        </button>
      </header>

      {totals.known ? <div className="nutrition-composer__totals" aria-live="polite">
        <strong>{Math.round(totals.calories)} kcal</strong>
        <span>P {Math.round(totals.protein_g)}g · C {Math.round(totals.carbs_g)}g · G {Math.round(totals.fat_g)}g</span>
      </div> : null}

      <p className="nutrition-composer__hint">Toque em um alimento para ajustar a porção.</p>

      <ul className="nutrition-composer__list">
        {lines.map((line) => (
          <li key={line.key} className={line.food_id == null ? 'is-pending' : undefined}>
            <button
              type="button"
              className={`nutrition-composer__line${activeKey === line.key ? ' is-active' : ''}${line.food_id == null ? ' is-pending' : ''}`}
              aria-pressed={activeKey === line.key}
              disabled={saving}
              onClick={() => { playClick(); setActiveKey(line.key); }}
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
                    ? 'Escolher no catálogo'
                    : `${line.quantity}×${line.serving_description ? ` · ${line.serving_description}` : ''} · ${Math.round((line.calories ?? 0) * line.quantity)} kcal`}
                </small>
                {line.needs_quantity_review && line.food_id ? <small>Confirme a porção abaixo.</small> : null}
              </span>
            </button>
            {onTogglePinned && line.food_id ? (
              <button
                type="button"
                className={`nutrition-composer__pin${pinnedFoods.includes(line.name) ? ' is-on' : ''}`}
                aria-label={`${pinnedFoods.includes(line.name) ? 'Desafixar' : 'Fixar'} ${line.name} no plano`}
                aria-pressed={pinnedFoods.includes(line.name)}
                title={pinnedFoods.includes(line.name) ? 'Fixada no plano' : 'Fixar no plano'}
                disabled={pinBusyName !== null || saving}
                onClick={() => { playClick(); void togglePinned(line); }}
              >
                <Pin size={14} aria-hidden />
              </button>
            ) : null}
            <button
              type="button"
              className="nutrition-composer__remove"
              aria-label={`Remover ${line.name}`}
              disabled={saving}
              onClick={() => { playClick(); removeLine(line.key); }}
            >
              <Trash2 size={14} />
            </button>
          </li>
        ))}
      </ul>

      {active ? (
        <div className="nutrition-composer__portions">
          <p className="nutrition-picker-caption">{active.food_id ? `Porção de ${active.name}` : `Substituir ${active.name}`}</p>
          {active.food_id && active.serving_description ? <small className="nutrition-composer__serving">1× = {active.serving_description}</small> : null}
          {active.food_id ? <>
          <div className="nutrition-composer__portion-controls">
            <button
              type="button"
              className={`nutrition-composer__portion-default${active.quantity === 1 ? ' is-on' : ''}`}
              aria-pressed={active.quantity === 1}
              disabled={saving}
              onClick={() => {
                playClick();
                setQuantity(active.key, 1);
                setManualPortionKey(null);
              }}
            >
              1× padrão
            </button>
            <button
              type="button"
              className={`nutrition-composer__portion-manual${manualPortionKey === active.key ? ' is-on' : ''}`}
              aria-expanded={manualPortionKey === active.key}
              disabled={saving}
              onClick={() => { playClick(); setManualPortionKey((current) => current === active.key ? null : active.key); }}
            >
              {active.quantity === 1 ? 'Outra quantidade' : `${active.quantity}× ajustado`}
            </button>
          </div>
          {manualPortionKey === active.key ? (
            <div className="nutrition-composer__portion-stepper" aria-label={`Quantidade de porções de ${active.name}`}>
              <button type="button" aria-label="Diminuir porção" disabled={active.quantity <= 0.25 || saving} onClick={() => { playClick(); adjustQuantity(active, -0.25); }}>
                <Minus size={15} aria-hidden />
              </button>
              <label>
                <span className="sr-only">Porções</span>
                <input
                  type="number"
                  aria-label="Porções"
                  min={0.25}
                  max={20}
                  step={0.25}
                  value={active.quantity}
                  disabled={saving}
                  onChange={(event) => setQuantity(active.key, Number(event.target.value))}
                />
                <small>vezes</small>
              </label>
              <button type="button" aria-label="Aumentar porção" disabled={active.quantity >= 20 || saving} onClick={() => { playClick(); adjustQuantity(active, 0.25); }}>
                <Plus size={15} aria-hidden />
              </button>
            </div>
          ) : null}
          </> : null}
        </div>
      ) : null}

      <label className="nutrition-search mt-3">
        <Search size={15} aria-hidden />
        <input
          value={query}
          disabled={saving}
          aria-label={active && !active.food_id ? `Substituir ${active.name}` : 'Adicionar alimento'}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={active && !active.food_id ? 'Buscar substituto' : 'Adicionar alimento'}
          autoComplete="off"
        />
      </label>
      {results.length > 0 ? (
        <div className="nutrition-composer__results">
          {results.slice(0, 8).map((food) => (
            <button key={food.id} type="button" className="nutrition-food-row" disabled={saving} onClick={() => { playClick(); addFood(food); }}>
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
    </AppSurface>
  );
}
