import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import {
  AlertTriangle,
  Armchair,
  Bike,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Dumbbell,
  Footprints,
  Leaf,
  Minus,
  Plus,
  Scale,
  Target,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { useReducedMotion } from 'framer-motion';
import { Modal } from '@/components/ui/Modal';
import { GameButton } from '@/components/ui/GameButton';
import { GameSwitch } from '@/components/ui/GameSwitch';
import { LottieView } from '@/components/ui/LottieView';
import { BrandMark } from '@/components/brand/BrandMark';
import { useLottieAsset } from '@/hooks/useLottieAsset';
import { useAuth } from '@/hooks/useAuth';
import { useEnsureReminderPermission } from '@/hooks/useEnsureReminderPermission';
import { showGameToast } from '@/lib/game-toast';
import { getErrorMessage } from '@/lib/api-errors';
import { updateMe } from '@/lib/api/users';
import { upsertNutritionProfile } from '@/lib/api/nutrition';
import { describeSync, syncNutritionToRoutine } from '@/features/routine/plan-sync';
import {
  MEAL_TYPE_LABELS,
  estimateNutritionTargets,
  normalizeWeightReminder,
  type NutritionGoal,
  type NutritionMealReminder,
  type NutritionProfile,
  type NutritionWeightReminder,
} from '@shared/nutrition';
import type { SexoBiologico } from '@/types';
import { GOAL_OPTIONS, defaultMealReminders, NUTRITION_CORE_MEALS } from './nutrition-utils';

/**
 * Configuração da Alimentação.
 * Ordem: objetivo → corpo → atividade → preferências → refeições → resumo.
 * Em "Só quero acompanhar" os passos de corpo e atividade somem: não há meta para estimar.
 */
type StepId = 'goal' | 'body' | 'activity' | 'prefs' | 'meals' | 'review';

const STEP_TITLES: Record<StepId, string> = {
  goal: 'O que você quer agora?',
  body: 'Seus dados',
  activity: 'Quanto você se movimenta?',
  prefs: 'Como você come?',
  meals: 'Suas refeições',
  review: 'Confira seu plano',
};

type DietChoice = 'omnivore' | 'vegetarian' | 'vegan';

const DIET_OPTIONS: Array<{ id: DietChoice; title: string; hint: string }> = [
  { id: 'omnivore', title: 'Como de tudo', hint: 'Carnes, ovos, laticínios e vegetais.' },
  { id: 'vegetarian', title: 'Vegetariano', hint: 'Sem carnes; ovos e laticínios podem.' },
  { id: 'vegan', title: 'Vegano', hint: 'Nada de origem animal.' },
];

/** Rótulos guardados em `preferences.allergies` (as sugestões filtram por eles). */
const RESTRICTIONS: Array<{ id: string; label: string }> = [
  { id: 'Lactose', label: 'Sem lactose' },
  { id: 'Glúten', label: 'Sem glúten' },
  { id: 'Amendoim', label: 'Amendoim' },
  { id: 'Castanhas', label: 'Castanhas' },
  { id: 'Ovo', label: 'Ovo' },
  { id: 'Soja', label: 'Soja' },
  { id: 'Peixe/Frutos do mar', label: 'Peixe e frutos do mar' },
];
const RESTRICTION_IDS = new Set(RESTRICTIONS.map((item) => item.id));

const ACTIVITY_LEVELS: Array<{
  factor: number;
  title: string;
  hint: string;
  Icon: typeof Armchair;
}> = [
  { factor: 1.2, title: 'Pouco', hint: 'Passo o dia sentado e quase não treino.', Icon: Armchair },
  { factor: 1.375, title: 'Leve', hint: 'Caminhadas ou treino 1 a 3 vezes por semana.', Icon: Footprints },
  { factor: 1.55, title: 'Moderado', hint: 'Treino 3 a 5 vezes por semana.', Icon: Bike },
  { factor: 1.725, title: 'Intenso', hint: 'Treino quase todo dia ou trabalho físico.', Icon: Dumbbell },
];

const MEAL_PRESETS: Array<{ count: number; label: string; meals: CoreMealType[] }> = [
  { count: 3, label: '3 refeições', meals: ['breakfast', 'lunch', 'dinner'] },
  { count: 4, label: '4 refeições', meals: ['breakfast', 'lunch', 'snack', 'dinner'] },
  { count: 5, label: '5 refeições', meals: ['breakfast', 'lunch', 'snack', 'dinner', 'supper'] },
];

const WEIGHT_CADENCES: Array<{ id: NutritionWeightReminder['cadence']; label: string }> = [
  { id: 'off', label: 'Não lembrar' },
  { id: 'daily', label: 'Todo dia' },
  { id: 'weekly', label: 'Toda semana' },
  { id: 'monthly', label: 'Todo mês' },
];

const WEIGHT_CADENCE_LABELS: Record<NutritionWeightReminder['cadence'], string> = {
  off: 'Sem lembrete',
  daily: 'Todo dia',
  weekly: 'Toda semana',
  monthly: 'Todo mês',
  custom: 'Dias escolhidos',
};

type CoreMealType = (typeof NUTRITION_CORE_MEALS)[number];
type BodyField = 'idade' | 'altura_cm' | 'peso_kg';

const BODY_META: Record<
  BodyField,
  { label: string; unit: string; min: number; max: number; step: number; start: number }
> = {
  idade: { label: 'Idade', unit: 'anos', min: 14, max: 100, step: 1, start: 25 },
  altura_cm: { label: 'Altura', unit: 'cm', min: 120, max: 230, step: 1, start: 170 },
  peso_kg: { label: 'Peso', unit: 'kg', min: 30, max: 250, step: 0.5, start: 70 },
};

const ESTIMATE_MIN_AGE = 18;

interface BodyDraft {
  idade: string;
  altura_cm: string;
  peso_kg: string;
  sexo: SexoBiologico | '';
}

interface WizardDraft {
  goal: NutritionGoal | null;
  body: BodyDraft;
  activity_factor: number | null;
  diet: DietChoice | null;
  restrictions: string[];
  restrictions_other: string;
  meals: NutritionMealReminder[];
  weight_reminder: NutritionWeightReminder;
  add_to_routine: boolean;
  import_pdf: boolean;
}

function bodyFromUser(user: {
  idade?: number;
  altura_cm?: number;
  peso_kg?: number;
  simulacao_definicao?: { sexo?: SexoBiologico };
} | null): BodyDraft {
  return {
    idade: user?.idade != null ? String(user.idade) : '',
    altura_cm: user?.altura_cm != null ? String(Number(user.altura_cm)) : '',
    peso_kg: user?.peso_kg != null ? String(Number(user.peso_kg)) : '',
    sexo: user?.simulacao_definicao?.sexo ?? '',
  };
}

function hasAnyBody(body: BodyDraft): boolean {
  return Boolean(body.idade || body.altura_cm || body.peso_kg || body.sexo);
}

/** Fator salvo → nível mais próximo (perfis antigos podem ter valores intermediários). */
function nearestActivity(factor: number | null | undefined): number | null {
  if (factor == null || !Number.isFinite(factor)) return null;
  return ACTIVITY_LEVELS.reduce((best, level) =>
    Math.abs(level.factor - factor) < Math.abs(best.factor - factor) ? level : best,
  ).factor;
}

function restrictionsFromProfile(prefs: NutritionProfile['preferences'] | undefined): {
  restrictions: string[];
  restrictions_other: string;
} {
  const selected = new Set<string>();
  const other: string[] = [];
  for (const raw of prefs?.allergies ?? []) {
    const item = raw.trim();
    if (!item || item === 'Outro') continue;
    if (RESTRICTION_IDS.has(item)) selected.add(item);
    else other.push(item);
  }
  if (prefs?.lactose_free || prefs?.diet_style === 'lactose_free') selected.add('Lactose');
  const note = prefs?.allergies_note?.trim();
  if (note && other.length === 0) other.push(note);
  return { restrictions: [...selected], restrictions_other: other.join(', ') };
}

function dietFromProfile(prefs: NutritionProfile['preferences'] | undefined): DietChoice {
  if (prefs?.diet_style === 'vegan' || prefs?.vegan) return 'vegan';
  if (prefs?.diet_style === 'vegetarian' || prefs?.vegetarian) return 'vegetarian';
  return 'omnivore';
}

function buildDraft(mode: 'first' | 'edit', profile: NutritionProfile | null, body: BodyDraft): WizardDraft {
  const prefs = profile?.preferences;
  const restrictions = restrictionsFromProfile(prefs);
  // Na primeira vez nada vem marcado: objetivo e atividade são escolhas da pessoa.
  return {
    goal: mode === 'edit' ? profile?.goal ?? null : null,
    body,
    activity_factor: mode === 'edit' ? nearestActivity(profile?.activity_factor) : null,
    diet: mode === 'edit' ? dietFromProfile(prefs) : null,
    restrictions: mode === 'edit' ? restrictions.restrictions : [],
    restrictions_other: mode === 'edit' ? restrictions.restrictions_other : '',
    meals: defaultMealReminders(mode === 'edit' ? prefs?.meal_reminders : null),
    weight_reminder: normalizeWeightReminder(mode === 'edit' ? prefs?.weight_reminder : null),
    add_to_routine: true,
    import_pdf: false,
  };
}

function needsTargets(goal: NutritionGoal | null): boolean {
  return goal != null && goal !== 'track';
}

function parseBodyNumber(value: string): number {
  const n = Number(String(value).replace(',', '.'));
  return Number.isFinite(n) ? n : Number.NaN;
}

/** Problemas dos dados do corpo, já com a mensagem certa (vazio x fora do limite). */
function bodyIssues(body: BodyDraft): Partial<Record<BodyField | 'sexo', string>> {
  const issues: Partial<Record<BodyField | 'sexo', string>> = {};
  for (const field of ['idade', 'altura_cm', 'peso_kg'] as const) {
    const meta = BODY_META[field];
    const raw = body[field].trim();
    if (!raw) {
      issues[field] = `Informe ${meta.label.toLocaleLowerCase('pt-BR')}.`;
      continue;
    }
    const value = parseBodyNumber(raw);
    if (!Number.isFinite(value) || value < meta.min || value > meta.max) {
      issues[field] = `${meta.label} deve ficar entre ${meta.min} e ${meta.max} ${meta.unit}.`;
    }
  }
  if (!body.sexo) issues.sexo = 'Escolha o sexo biológico.';
  return issues;
}

function formatBodyValue(field: BodyField, value: number): string {
  if (field === 'peso_kg') {
    const rounded = Math.round(value * 2) / 2;
    return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
  }
  return String(Math.round(value));
}

function bmiOf(body: BodyDraft): number | null {
  const peso = parseBodyNumber(body.peso_kg);
  const altura = parseBodyNumber(body.altura_cm) / 100;
  if (!Number.isFinite(peso) || !Number.isFinite(altura) || altura <= 0) return null;
  return peso / (altura * altura);
}

/**
 * No celular, tocar no rodapé com um campo em foco fechava o teclado no pointerdown; o layout
 * subia e o clique se perdia (era preciso tocar de novo ou mexer numa opção). Mantém o foco até o clique.
 */
function keepTap(event: PointerEvent) {
  if (event.pointerType !== 'mouse') event.preventDefault();
}

const HOLD_DELAY_MS = 420;
const HOLD_REPEAT_MS = 90;

/** Botão de passo: toque simples muda um passo; segurar repete depois de uma pausa (antes um toque podia contar dois). */
function HoldButton({ label, onStep, children }: { label: string; onStep: () => void; children: ReactNode }) {
  const timerRef = useRef<number | null>(null);
  const stepRef = useRef(onStep);
  useEffect(() => {
    stepRef.current = onStep;
  }, [onStep]);

  const stop = () => {
    if (timerRef.current != null) {
      window.clearTimeout(timerRef.current);
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };
  useEffect(() => stop, []);

  return (
    <button
      type="button"
      className="nwiz-stepper__btn"
      aria-label={label}
      onPointerDown={(event: PointerEvent) => {
        if (event.button !== 0) return;
        event.preventDefault();
        stop();
        stepRef.current();
        timerRef.current = window.setTimeout(() => {
          timerRef.current = window.setInterval(() => stepRef.current(), HOLD_REPEAT_MS);
        }, HOLD_DELAY_MS);
      }}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onKeyDown={(event: KeyboardEvent) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          stepRef.current();
        }
      }}
    >
      {children}
    </button>
  );
}

function BodyStepper({
  field,
  value,
  onChange,
  invalid = false,
}: {
  field: BodyField;
  value: string;
  onChange: (next: string) => void;
  invalid?: boolean;
}) {
  const meta = BODY_META[field];
  const valueRef = useRef(value);
  const [text, setText] = useState(value);
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    valueRef.current = value;
    if (!focused) setText(value);
  }, [value, focused]);

  const nudge = (dir: 1 | -1) => {
    const current = parseBodyNumber(valueRef.current);
    const base = Number.isFinite(current) ? current : meta.start;
    const next = Number.isFinite(current) ? base + dir * meta.step : base;
    const formatted = formatBodyValue(field, Math.min(meta.max, Math.max(meta.min, next)));
    valueRef.current = formatted;
    onChange(formatted);
  };

  const inputId = `nwiz-${field}`;
  return (
    <div className={`nwiz-stepper${invalid ? ' is-invalid' : ''}`}>
      <label className="nwiz-stepper__label" htmlFor={inputId}>{meta.label}</label>
      <div className="nwiz-stepper__controls">
        <HoldButton label={`Diminuir ${meta.label}`} onStep={() => nudge(-1)}>
          <Minus size={18} aria-hidden />
        </HoldButton>
        <span className="nwiz-stepper__field">
          <input
            id={inputId}
            className="nwiz-stepper__input"
            inputMode="decimal"
            autoComplete="off"
            placeholder="—"
            value={text}
            aria-invalid={invalid || undefined}
            onFocus={(event) => {
              setFocused(true);
              event.target.select();
            }}
            onChange={(event) => {
              setText(event.target.value);
              onChange(event.target.value.trim());
            }}
            onBlur={() => {
              setFocused(false);
              const n = parseBodyNumber(text);
              if (!text.trim() || !Number.isFinite(n)) {
                onChange('');
                return;
              }
              onChange(formatBodyValue(field, Math.min(meta.max, Math.max(meta.min, n))));
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') (event.target as HTMLInputElement).blur();
            }}
          />
          <small aria-hidden>{meta.unit}</small>
        </span>
        <HoldButton label={`Aumentar ${meta.label}`} onStep={() => nudge(1)}>
          <Plus size={18} aria-hidden />
        </HoldButton>
      </div>
    </div>
  );
}

function ChoiceCard({
  selected,
  title,
  hint,
  icon,
  onSelect,
}: {
  selected: boolean;
  title: string;
  hint: string;
  icon?: ReactNode;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      className={`nwiz-choice${selected ? ' is-selected' : ''}`}
      onClick={onSelect}
    >
      {icon ? <span className="nwiz-choice__icon" aria-hidden>{icon}</span> : null}
      <span className="nwiz-choice__text">
        <strong>{title}</strong>
        <small>{hint}</small>
      </span>
      <span className="nwiz-choice__mark" aria-hidden />
    </button>
  );
}

export function NutritionSetupWizard({
  open,
  mode,
  profile,
  onClose,
  onCompleted,
}: {
  open: boolean;
  mode: 'first' | 'edit';
  profile: NutritionProfile | null;
  onClose: () => void;
  onCompleted: (profile: NutritionProfile, options?: { openImport?: boolean }) => void;
}) {
  const { user, applyUser, refreshUser } = useAuth();
  const { ensureCanEnableReminder } = useEnsureReminderPermission();
  const reduceMotion = useReducedMotion();
  const [phase, setPhase] = useState<'intro' | 'steps'>(mode === 'first' ? 'intro' : 'steps');
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState<WizardDraft>(() => buildDraft(mode, profile, bodyFromUser(user)));
  const [bodyFromProfile, setBodyFromProfile] = useState(() => hasAnyBody(bodyFromUser(user)));
  const [hint, setHint] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [showIssues, setShowIssues] = useState(false);
  const contentRef = useRef<HTMLDivElement>(null);

  const steps = useMemo<StepId[]>(
    () =>
      needsTargets(draft.goal)
        ? ['goal', 'body', 'activity', 'prefs', 'meals', 'review']
        : ['goal', 'prefs', 'meals', 'review'],
    [draft.goal],
  );
  const current: StepId = steps[Math.min(step, steps.length - 1)]!;
  const lastStep = step >= steps.length - 1;

  const showIntro = open && phase === 'intro';
  const cooking = useLottieAsset('/assets/cooking.json', showIntro);

  useEffect(() => {
    if (!open) return;
    const body = bodyFromUser(user);
    setDraft(buildDraft(mode, profile, body));
    setBodyFromProfile(hasAnyBody(body));
    setPhase(mode === 'first' ? 'intro' : 'steps');
    setStep(0);
    setHint(null);
    setShowIssues(false);
    setSaving(false);
    // Reinicia só ao abrir; o usuário recarregado durante o uso não apaga o que foi digitado.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, mode]);

  useEffect(() => {
    if (contentRef.current) contentRef.current.scrollTop = 0;
  }, [current]);

  const age = parseBodyNumber(draft.body.idade);
  const tooYoungForTargets = needsTargets(draft.goal) && Number.isFinite(age) && age < ESTIMATE_MIN_AGE;

  const estimate = useMemo(() => {
    if (!needsTargets(draft.goal)) return null;
    return estimateNutritionTargets({
      goal: draft.goal!,
      sexo: draft.body.sexo || null,
      idade: parseBodyNumber(draft.body.idade) || null,
      peso_kg: parseBodyNumber(draft.body.peso_kg) || null,
      altura_cm: parseBodyNumber(draft.body.altura_cm) || null,
      activity_factor: draft.activity_factor,
    });
  }, [draft.goal, draft.body, draft.activity_factor]);

  const bmi = bmiOf(draft.body);
  const enabledMeals = draft.meals
    .filter((meal) => meal.enabled)
    .sort((a, b) => a.time.localeCompare(b.time));

  const validate = (id: StepId): string | null => {
    if (id === 'goal' && !draft.goal) return 'Escolha um objetivo para continuar.';
    if (id === 'body' && needsTargets(draft.goal)) {
      const issues = Object.values(bodyIssues(draft.body));
      if (issues.length > 0) return issues[0]!;
      if (tooYoungForTargets) {
        return 'A meta de calorias só é calculada a partir dos 18 anos. Volte e escolha “Só quero acompanhar”.';
      }
    }
    if (id === 'activity' && needsTargets(draft.goal) && draft.activity_factor == null) {
      return 'Escolha o nível que mais parece com a sua semana.';
    }
    if (id === 'prefs' && !draft.diet) return 'Escolha como você come.';
    if (id === 'prefs' && draft.restrictions.includes('Outra') && !draft.restrictions_other.trim()) {
      return 'Escreva qual é a outra restrição ou desmarque “Outra”.';
    }
    if (id === 'meals') {
      if (enabledMeals.length === 0) return 'Ligue pelo menos uma refeição.';
      if (enabledMeals.some((meal) => !/^\d{2}:\d{2}$/.test(meal.time))) return 'Confira os horários das refeições.';
      const times = enabledMeals.map((meal) => meal.time);
      if (new Set(times).size !== times.length) return 'Duas refeições estão no mesmo horário.';
    }
    return null;
  };

  /** Fecha o teclado antes de validar: o campo em foco já mandou o valor para o rascunho. */
  const releaseFocus = () => {
    const active = document.activeElement;
    if (active instanceof HTMLElement && contentRef.current?.contains(active)) active.blur();
  };

  const showHint = (message: string) => {
    setHint(message);
    window.setTimeout(
      () => document.querySelector('.nwiz-hint')?.scrollIntoView({ block: 'nearest', behavior: reduceMotion ? 'auto' : 'smooth' }),
      30,
    );
  };

  const goForward = () => {
    releaseFocus();
    const message = validate(current);
    if (message) {
      if (current === 'body') setShowIssues(true);
      showHint(message);
      return;
    }
    setHint(null);
    setStep((value) => Math.min(steps.length - 1, value + 1));
  };

  const goBack = () => {
    setHint(null);
    if (step === 0) {
      if (mode === 'first') setPhase('intro');
      else onClose();
      return;
    }
    setStep((value) => Math.max(0, value - 1));
  };

  const save = async () => {
    releaseFocus();
    const message = steps.map(validate).find(Boolean) ?? null;
    if (message) {
      showHint(message);
      return;
    }
    setSaving(true);
    try {
      let weightReminder = draft.weight_reminder;
      let weightNote: string | null = null;
      if (weightReminder.cadence !== 'off' && !(await ensureCanEnableReminder())) {
        // Sem permissão o aviso não chegaria: salva desligado e conta o porquê.
        weightReminder = { ...weightReminder, cadence: 'off' };
        weightNote = 'O lembrete de pesagem ficou desligado porque as notificações estão bloqueadas.';
      }

      if (needsTargets(draft.goal)) {
        const updated = await updateMe({
          idade: Math.round(parseBodyNumber(draft.body.idade)),
          altura_cm: Math.round(parseBodyNumber(draft.body.altura_cm)),
          peso_kg: parseBodyNumber(draft.body.peso_kg),
          simulacao_definicao: {
            gordura_meta_pct: user?.simulacao_definicao?.gordura_meta_pct ?? 20,
            ...(user?.simulacao_definicao ?? {}),
            sexo: draft.body.sexo as SexoBiologico,
          },
        });
        applyUser(updated);
      }

      const otherItems = draft.restrictions.includes('Outra')
        ? draft.restrictions_other.split(/[,;]/).map((item) => item.trim()).filter(Boolean)
        : [];
      const allergies = [...draft.restrictions.filter((item) => item !== 'Outra'), ...otherItems];
      const lactoseFree = draft.restrictions.includes('Lactose');

      const preferences = {
        diet_style: draft.diet ?? 'omnivore',
        vegetarian: draft.diet === 'vegetarian' || draft.diet === 'vegan',
        vegan: draft.diet === 'vegan',
        lactose_free: lactoseFree,
        avoid_foods: [] as string[],
        allergies,
        allergies_note: otherItems.join(', ') || undefined,
        meal_reminders: draft.meals,
        planned_meal_slots: enabledMeals.map((meal) => meal.meal_type as CoreMealType),
        weight_reminder: weightReminder,
      };

      const saved = await upsertNutritionProfile(
        needsTargets(draft.goal)
          ? {
              goal: draft.goal,
              target_mode: 'estimated',
              activity_factor: draft.activity_factor,
              reestimate: true,
              preferences,
              setup_completed: true,
            }
          : {
              goal: 'track',
              target_mode: 'none',
              calorie_target: null,
              protein_target_g: null,
              carbs_target_g: null,
              fat_target_g: null,
              preferences,
              setup_completed: true,
            },
      );

      let routineNote: string | null = null;
      if (draft.add_to_routine && user?.id) {
        try {
          routineNote = describeSync(await syncNutritionToRoutine(user.id, draft.meals));
        } catch {
          routineNote = 'Não foi possível atualizar a Rotina agora.';
        }
      }
      onCompleted(saved, { openImport: draft.import_pdf });
      void refreshUser().catch((error: unknown) => {
        console.error('[Nutrition] profile saved; user refresh failed', error);
      });
      const notes = [routineNote, weightNote].filter(Boolean).join(' ');
      showGameToast(`Plano alimentar pronto.${notes ? ` ${notes}` : ''}`, { variant: 'success' });
    } catch (error) {
      showHint(getErrorMessage(error, 'Não foi possível salvar o plano. Tente de novo.'));
    } finally {
      setSaving(false);
    }
  };

  const setBody = (patch: Partial<BodyDraft>) => {
    setHint(null);
    setDraft((value) => ({ ...value, body: { ...value.body, ...patch } }));
  };

  const updateMeal = (mealType: string, patch: Partial<NutritionMealReminder>) => {
    setHint(null);
    setDraft((value) => ({
      ...value,
      meals: value.meals.map((meal) => (meal.meal_type === mealType ? { ...meal, ...patch } : meal)),
    }));
  };

  const applyPreset = (meals: CoreMealType[]) => {
    setHint(null);
    setDraft((value) => ({
      ...value,
      meals: value.meals.map((meal) => ({ ...meal, enabled: meals.includes(meal.meal_type as CoreMealType) })),
    }));
  };

  const toggleRestriction = (id: string) => {
    setHint(null);
    setDraft((value) => {
      const on = value.restrictions.includes(id);
      return {
        ...value,
        restrictions: on ? value.restrictions.filter((item) => item !== id) : [...value.restrictions, id],
        restrictions_other: id === 'Outra' && on ? '' : value.restrictions_other,
      };
    });
  };

  const issues = needsTargets(draft.goal) ? bodyIssues(draft.body) : {};
  const enabledSet = enabledMeals.map((meal) => meal.meal_type).sort().join(',');
  const activePreset = MEAL_PRESETS.find((preset) => [...preset.meals].sort().join(',') === enabledSet);
  const restrictionLabels = [
    ...RESTRICTIONS.filter((item) => draft.restrictions.includes(item.id)).map((item) => item.label),
    ...(draft.restrictions.includes('Outra') && draft.restrictions_other.trim() ? [draft.restrictions_other.trim()] : []),
  ];
  const activity = ACTIVITY_LEVELS.find((level) => level.factor === draft.activity_factor);
  const weightOptions = draft.weight_reminder.cadence === 'custom'
    ? [...WEIGHT_CADENCES, { id: 'custom' as const, label: 'Dias escolhidos' }]
    : WEIGHT_CADENCES;
  const progressPct = ((step + 1) / steps.length) * 100;

  return (
    <Modal
      open={open}
      onClose={onClose}
      labelledBy="nutrition-setup-title"
      overlayClassName="nutrition-wizard-overlay"
      panelClassName="nutrition-wizard nwiz"
      lockScroll
      trapFocus={false}
      autoFocus={false}
      disableDismiss={saving}
    >
      {phase === 'intro' ? (
        <div className="nwiz-intro" data-tone="alimentacao">
          <button type="button" className="game-icon-btn nwiz-intro__close" onClick={onClose} aria-label="Fechar">
            <X size={18} aria-hidden />
          </button>
          {cooking ? (
            <div className="nwiz-intro__lottie" aria-hidden>
              <LottieView data={cooking} loop={!reduceMotion} contain />
            </div>
          ) : (
            <BrandMark size={120} alt="" />
          )}
          <h2 id="nutrition-setup-title">Vamos montar sua alimentação</h2>
          <p>Leva menos de um minuto. Você escolhe:</p>
          <ul className="nwiz-intro__list">
            <li><Target size={16} aria-hidden /> seu objetivo e uma meta de calorias</li>
            <li><Leaf size={16} aria-hidden /> o que você come e o que evita</li>
            <li><Clock3 size={16} aria-hidden /> os horários das suas refeições</li>
          </ul>
          <GameButton className="nwiz-intro__cta" onClick={() => { setPhase('steps'); setStep(0); }}>
            Começar
          </GameButton>
          <small className="nwiz-intro__note">Dá para mudar tudo depois em Progresso → Plano.</small>
        </div>
      ) : (
        <>
          <header className="nutrition-wizard__header nwiz-header">
            <div>
              <small>Passo {step + 1} de {steps.length}</small>
              <h2 id="nutrition-setup-title">{STEP_TITLES[current]}</h2>
            </div>
            <button type="button" className="game-icon-btn" onClick={onClose} aria-label="Fechar" disabled={saving}>
              <X size={18} aria-hidden />
            </button>
          </header>

          <div
            className="nwiz-progress"
            role="progressbar"
            aria-valuemin={1}
            aria-valuemax={steps.length}
            aria-valuenow={step + 1}
            aria-label={`Passo ${step + 1} de ${steps.length}`}
          >
            <span style={{ width: `${progressPct}%` }} />
          </div>

          <div className="nutrition-wizard__content nwiz-content" ref={contentRef} data-tone="alimentacao">
            {current === 'goal' && (
              <div className="nwiz-stack" role="radiogroup" aria-label="Objetivo">
                {GOAL_OPTIONS.map((option) => (
                  <ChoiceCard
                    key={option.id}
                    selected={draft.goal === option.id}
                    title={option.title}
                    hint={option.hint}
                    onSelect={() => {
                      setHint(null);
                      setDraft((value) => ({ ...value, goal: option.id }));
                    }}
                  />
                ))}
              </div>
            )}

            {current === 'body' && (
              <div className="nwiz-stack">
                <p className="nwiz-note">
                  {bodyFromProfile
                    ? 'Trouxemos o que está no seu perfil. Confira se ainda está certo — o que mudar aqui atualiza o perfil.'
                    : 'Usamos só para calcular sua meta. Não é orientação médica.'}
                </p>
                <div className="nwiz-stepper-grid">
                  <BodyStepper field="peso_kg" invalid={showIssues && Boolean(issues.peso_kg)} value={draft.body.peso_kg} onChange={(peso_kg) => setBody({ peso_kg })} />
                  <BodyStepper field="altura_cm" invalid={showIssues && Boolean(issues.altura_cm)} value={draft.body.altura_cm} onChange={(altura_cm) => setBody({ altura_cm })} />
                  <BodyStepper field="idade" invalid={showIssues && Boolean(issues.idade)} value={draft.body.idade} onChange={(idade) => setBody({ idade })} />
                </div>
                <div>
                  <p className="nwiz-label" id="nwiz-sex-label">Sexo biológico <span>(muda o cálculo do metabolismo)</span></p>
                  <div className={`nwiz-seg${showIssues && issues.sexo ? ' is-invalid' : ''}`} role="radiogroup" aria-labelledby="nwiz-sex-label">
                    {([['masculino', 'Masculino'], ['feminino', 'Feminino']] as const).map(([id, label]) => (
                      <button key={id} type="button" role="radio" aria-checked={draft.body.sexo === id} onClick={() => setBody({ sexo: id })}>
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
                {tooYoungForTargets ? (
                  <div className="nwiz-alert" role="status">
                    <AlertTriangle size={18} aria-hidden />
                    <span>
                      A meta de calorias é só para maiores de 18 anos.{' '}
                      <button
                        type="button"
                        className="nwiz-link"
                        onClick={() => {
                          setDraft((value) => ({ ...value, goal: 'track' }));
                          setStep(1);
                          setHint(null);
                        }}
                      >
                        Seguir só acompanhando
                      </button>
                    </span>
                  </div>
                ) : null}
              </div>
            )}

            {current === 'activity' && (
              <div className="nwiz-stack" role="radiogroup" aria-label="Nível de atividade">
                <p className="nwiz-note">Conta o treino e o dia a dia. Na dúvida, escolha o menor.</p>
                {ACTIVITY_LEVELS.map(({ factor, title, hint: levelHint, Icon }) => (
                  <ChoiceCard
                    key={factor}
                    selected={draft.activity_factor === factor}
                    title={title}
                    hint={levelHint}
                    icon={<Icon size={20} />}
                    onSelect={() => {
                      setHint(null);
                      setDraft((value) => ({ ...value, activity_factor: factor }));
                    }}
                  />
                ))}
              </div>
            )}

            {current === 'prefs' && (
              <div className="nwiz-stack">
                <div>
                  <p className="nwiz-label">Estilo</p>
                  <div className="nwiz-stack nwiz-stack--tight" role="radiogroup" aria-label="Estilo alimentar">
                    {DIET_OPTIONS.map((option) => (
                      <ChoiceCard
                        key={option.id}
                        selected={draft.diet === option.id}
                        title={option.title}
                        hint={option.hint}
                        onSelect={() => {
                          setHint(null);
                          setDraft((value) => ({ ...value, diet: option.id }));
                        }}
                      />
                    ))}
                  </div>
                </div>
                <div>
                  <p className="nwiz-label">Restrições e alergias <span>(opcional)</span></p>
                  <div className="nwiz-chips" role="group" aria-label="Restrições e alergias">
                    {[...RESTRICTIONS, { id: 'Outra', label: 'Outra' }].map((item) => {
                      const on = draft.restrictions.includes(item.id);
                      return (
                        <button key={item.id} type="button" aria-pressed={on} className={on ? 'is-on' : undefined} onClick={() => toggleRestriction(item.id)}>
                          {item.label}
                        </button>
                      );
                    })}
                  </div>
                  {draft.restrictions.includes('Outra') ? (
                    <input
                      className="nwiz-input"
                      value={draft.restrictions_other}
                      onChange={(event) => setDraft((value) => ({ ...value, restrictions_other: event.target.value }))}
                      placeholder="Ex.: camarão, kiwi"
                      aria-label="Outras restrições"
                      maxLength={120}
                      autoComplete="off"
                    />
                  ) : null}
                  <p className="nwiz-note nwiz-note--small">As sugestões evitam o que você marcar. Confira sempre o rótulo.</p>
                </div>
              </div>
            )}

            {current === 'meals' && (
              <div className="nwiz-stack">
                <div className="nwiz-seg" role="radiogroup" aria-label="Quantas refeições">
                  {MEAL_PRESETS.map((preset) => (
                    <button
                      key={preset.count}
                      type="button"
                      role="radio"
                      aria-checked={activePreset?.count === preset.count}
                      onClick={() => applyPreset(preset.meals)}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
                <ul className="nwiz-meals">
                  {draft.meals.map((meal) => {
                    const mealType = meal.meal_type as CoreMealType;
                    const label = MEAL_TYPE_LABELS[mealType];
                    return (
                      <li key={mealType} className={meal.enabled ? 'is-on' : undefined}>
                        <GameSwitch
                          checked={meal.enabled}
                          ariaLabel={`${meal.enabled ? 'Tirar' : 'Incluir'} ${label}`}
                          onCheckedChange={(enabled) => updateMeal(mealType, { enabled })}
                        />
                        <span className="nwiz-meals__name">{label}</span>
                        <input
                          className="nwiz-input nwiz-meals__time"
                          type="time"
                          value={meal.time}
                          disabled={!meal.enabled}
                          aria-label={`Horário de ${label}`}
                          onChange={(event) => updateMeal(mealType, { time: event.target.value })}
                        />
                      </li>
                    );
                  })}
                </ul>
                <section className="nwiz-box" aria-labelledby="nwiz-weight-title">
                  <p className="nwiz-label" id="nwiz-weight-title"><Scale size={15} aria-hidden /> Lembrete para se pesar</p>
                  <div className="nwiz-chips" role="radiogroup" aria-labelledby="nwiz-weight-title">
                    {weightOptions.map((option) => {
                      const on = draft.weight_reminder.cadence === option.id;
                      return (
                        <button
                          key={option.id}
                          type="button"
                          role="radio"
                          aria-checked={on}
                          className={on ? 'is-on' : undefined}
                          onClick={() => setDraft((value) => ({ ...value, weight_reminder: { ...value.weight_reminder, cadence: option.id } }))}
                        >
                          {option.label}
                        </button>
                      );
                    })}
                  </div>
                  {draft.weight_reminder.cadence !== 'off' ? (
                    <label className="nwiz-inline-field">
                      <span>Horário</span>
                      <input
                        className="nwiz-input nwiz-meals__time"
                        type="time"
                        value={draft.weight_reminder.time}
                        onChange={(event) => setDraft((value) => ({ ...value, weight_reminder: { ...value.weight_reminder, time: event.target.value } }))}
                      />
                    </label>
                  ) : null}
                </section>
              </div>
            )}

            {current === 'review' && (
              <div className="nwiz-stack">
                <section className="nwiz-hero" aria-label="Meta do dia">
                  <small>{GOAL_OPTIONS.find((item) => item.id === draft.goal)?.title ?? 'Objetivo'}</small>
                  {!needsTargets(draft.goal) ? (
                    <p>Sem meta de calorias: você registra o que come e acompanha a semana.</p>
                  ) : estimate ? (
                    <>
                      <p className="nwiz-hero__kcal"><b>{estimate.calorie_target}</b> kcal por dia</p>
                      <ul className="nwiz-hero__macros" aria-label="Macros do dia">
                        <li><b>{estimate.protein_target_g} g</b><span>Proteína</span></li>
                        <li><b>{estimate.carbs_target_g} g</b><span>Carboidrato</span></li>
                        <li><b>{estimate.fat_target_g} g</b><span>Gordura</span></li>
                      </ul>
                    </>
                  ) : (
                    <p>Não deu para calcular com esses dados. Volte e confira peso, altura, idade e sexo.</p>
                  )}
                </section>

                {draft.goal === 'lose' && bmi != null && bmi < 18.5 ? (
                  <div className="nwiz-alert" role="status">
                    <AlertTriangle size={18} aria-hidden />
                    <span>Pelo seu peso e altura, perder peso pode não ser uma boa ideia. Considere “Manter” e converse com um profissional.</span>
                  </div>
                ) : null}

                <ul className="nwiz-summary">
                  {activity ? (
                    <li><activity.Icon size={18} aria-hidden /><div><small>Atividade</small><strong>{activity.title}</strong></div></li>
                  ) : null}
                  <li>
                    <Leaf size={18} aria-hidden />
                    <div>
                      <small>Estilo</small>
                      <strong>{DIET_OPTIONS.find((option) => option.id === draft.diet)?.title ?? 'Estilo'}{restrictionLabels.length ? ` · ${restrictionLabels.join(', ').toLocaleLowerCase('pt-BR')}` : ''}</strong>
                    </div>
                  </li>
                  <li>
                    <Clock3 size={18} aria-hidden />
                    <div>
                      <small>{enabledMeals.length} {enabledMeals.length === 1 ? 'refeição' : 'refeições'}</small>
                      <strong>{enabledMeals.map((meal) => `${MEAL_TYPE_LABELS[meal.meal_type as CoreMealType]} ${meal.time}`).join(' · ')}</strong>
                    </div>
                  </li>
                  <li>
                    <Scale size={18} aria-hidden />
                    <div>
                      <small>Pesagem</small>
                      <strong>
                        {draft.weight_reminder.cadence === 'off'
                          ? 'Sem lembrete'
                          : `${WEIGHT_CADENCE_LABELS[draft.weight_reminder.cadence]} às ${draft.weight_reminder.time}`}
                      </strong>
                    </div>
                  </li>
                </ul>

                <div className="nwiz-box nwiz-toggles">
                  <div className="nwiz-toggle">
                    <CalendarClock size={18} aria-hidden />
                    <span>
                      <strong>Colocar as refeições na Rotina</strong>
                      <small>Viram blocos com aviso. Se já existir “Almoço” ou “Jantar” lá, o Evolyn aproveita.</small>
                    </span>
                    <GameSwitch
                      checked={draft.add_to_routine}
                      ariaLabel="Colocar as refeições na Rotina"
                      onCheckedChange={(add_to_routine) => setDraft((value) => ({ ...value, add_to_routine }))}
                    />
                  </div>
                  <div className="nwiz-toggle">
                    <UtensilsCrossed size={18} aria-hidden />
                    <span>
                      <strong>Tenho plano de nutricionista</strong>
                      <small>Depois de salvar, abre a importação do PDF para você revisar.</small>
                    </span>
                    <GameSwitch
                      checked={draft.import_pdf}
                      ariaLabel="Tenho plano de nutricionista"
                      onCheckedChange={(import_pdf) => setDraft((value) => ({ ...value, import_pdf }))}
                    />
                  </div>
                </div>

                <p className="nwiz-note nwiz-note--small">Uma referência de bem-estar. Não substitui nutricionista ou médico.</p>
              </div>
            )}

            {hint ? <p className="nwiz-hint" role="alert">{hint}</p> : null}
          </div>

          <footer className="nutrition-wizard__footer">
            <GameButton variant="secondary" className="nutrition-wizard__back" disabled={saving} onPointerDown={keepTap} onClick={goBack}>
              <ChevronLeft size={16} aria-hidden />
              <span>Voltar</span>
            </GameButton>
            {!lastStep ? (
              <GameButton className="nutrition-wizard__next" onPointerDown={keepTap} onClick={goForward}>
                <span>Continuar</span>
                <ChevronRight size={16} aria-hidden />
              </GameButton>
            ) : (
              <GameButton className="nutrition-wizard__next" disabled={saving} onPointerDown={keepTap} onClick={() => void save()}>
                <span>{saving ? 'Salvando…' : 'Salvar plano'}</span>
              </GameButton>
            )}
          </footer>
        </>
      )}
    </Modal>
  );
}
