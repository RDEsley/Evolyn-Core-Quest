import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Clock3,
  FileText,
  Leaf,
  Minus,
  Plus,
  Scale,
  Upload,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { useReducedMotion } from 'framer-motion';
import { Modal } from '@/components/ui/Modal';
import { GameButton } from '@/components/ui/GameButton';
import { LottieView } from '@/components/ui/LottieView';
import { BrandMark } from '@/components/brand/BrandMark';
import { useLottieAsset } from '@/hooks/useLottieAsset';
import { useAuth } from '@/hooks/useAuth';
import { useEnsureReminderPermission } from '@/hooks/useEnsureReminderPermission';
import { showGameToast } from '@/lib/game-toast';
import { getErrorMessage } from '@/lib/api-errors';
import { updateMe } from '@/lib/api/users';
import { upsertNutritionProfile } from '@/lib/api/nutrition';
import {
  DIET_STYLES,
  MEAL_TYPE_LABELS,
  estimateNutritionTargets,
  normalizeWeightReminder,
  type DietStyle,
  type NutritionGoal,
  type NutritionMealReminder,
  type NutritionWeightReminder,
  type NutritionProfile,
  type NutritionTargetMode,
} from '@shared/nutrition';
import type { SexoBiologico } from '@/types';
import {
  GOAL_OPTIONS,
  defaultMealReminders,
  dietStyleFlags,
  NUTRITION_CORE_MEALS,
} from './nutrition-utils';

type NumberedStep = 0 | 1 | 2 | 3 | 4 | 5;

const STEP_TITLES = [
  'Qual é o seu ritmo?',
  'Seus dados',
  'Preferências',
  'Rotina de refeições',
  'Você já tem um plano?',
  'Seu plano',
];

const DIET_LABELS: Record<DietStyle, string> = {
  omnivore: 'Onívoro',
  vegetarian: 'Vegetariano',
  vegan: 'Vegano',
  lactose_free: 'Sem lactose',
};

const ALLERGY_PRESETS = [
  'Lactose',
  'Amendoim',
  'Castanhas',
  'Ovo',
  'Soja',
  'Glúten',
  'Peixe/Frutos do mar',
] as const;

const OTHER_ALLERGY = 'Outro';

interface BodyDraft {
  idade: string;
  altura_cm: string;
  peso_kg: string;
  sexo: SexoBiologico | '';
}

interface WizardDraft {
  goal: NutritionGoal | null;
  body: BodyDraft;
  diet_style: DietStyle;
  allergies: string[];
  allergies_other: string;
  meals: NutritionMealReminder[];
  weight_reminder: NutritionWeightReminder;
  import_pdf: boolean | null;
}

type CoreMealType = (typeof NUTRITION_CORE_MEALS)[number];

type BodyField = 'idade' | 'altura_cm' | 'peso_kg';

const BODY_META: Record<
  BodyField,
  { label: string; unit: string; min: number; max: number; step: number; fallback: number }
> = {
  idade: { label: 'Idade', unit: 'anos', min: 14, max: 100, step: 1, fallback: 25 },
  altura_cm: { label: 'Altura', unit: 'cm', min: 120, max: 230, step: 1, fallback: 170 },
  peso_kg: { label: 'Peso', unit: 'kg', min: 30, max: 250, step: 0.5, fallback: 70 },
};

function emptyDraft(userBody: BodyDraft): WizardDraft {
  return {
    goal: null,
    body: userBody,
    diet_style: 'omnivore',
    allergies: [],
    allergies_other: '',
    meals: defaultMealReminders(),
    weight_reminder: normalizeWeightReminder(null),
    import_pdf: null,
  };
}

function parseStoredAllergies(prefs: NutritionProfile['preferences'] | undefined): {
  allergies: string[];
  allergies_other: string;
} {
  const stored = prefs?.allergies ?? [];
  const known = new Set<string>(ALLERGY_PRESETS);
  const selected: string[] = [];
  let other = prefs?.allergies_note?.trim() ?? '';
  for (const item of stored) {
    if (known.has(item)) selected.push(item);
    else if (item === OTHER_ALLERGY) {
      if (!selected.includes(OTHER_ALLERGY)) selected.push(OTHER_ALLERGY);
    } else if (item.trim()) {
      if (!selected.includes(OTHER_ALLERGY)) selected.push(OTHER_ALLERGY);
      if (!other) other = item.trim();
    }
  }
  if (other && !selected.includes(OTHER_ALLERGY)) selected.push(OTHER_ALLERGY);
  return { allergies: selected, allergies_other: other };
}

function draftFromProfile(profile: NutritionProfile | null, userBody: BodyDraft): WizardDraft {
  const prefs = profile?.preferences ?? {};
  const allergyState = parseStoredAllergies(prefs);
  return {
    goal: profile?.goal ?? 'maintain',
    body: userBody,
    diet_style:
      prefs.diet_style ??
      (prefs.vegan ? 'vegan' : prefs.vegetarian ? 'vegetarian' : prefs.lactose_free ? 'lactose_free' : 'omnivore'),
    allergies: allergyState.allergies,
    allergies_other: allergyState.allergies_other,
    meals: defaultMealReminders(prefs.meal_reminders),
    weight_reminder: normalizeWeightReminder(prefs.weight_reminder),
    import_pdf: null,
  };
}

function bodyFromUser(user: {
  idade?: number;
  altura_cm?: number;
  peso_kg?: number;
  simulacao_definicao?: { sexo?: SexoBiologico };
} | null): BodyDraft {
  return {
    idade: user?.idade != null ? String(user.idade) : '',
    altura_cm: user?.altura_cm != null ? String(user.altura_cm) : '',
    peso_kg: user?.peso_kg != null ? String(user.peso_kg) : '',
    sexo: user?.simulacao_definicao?.sexo ?? '',
  };
}

function needsBiometrics(goal: NutritionGoal | null): boolean {
  return goal != null && goal !== 'track';
}

function missingBodyFields(body: BodyDraft): string[] {
  const missing: string[] = [];
  const fields: BodyField[] = ['peso_kg', 'altura_cm', 'idade'];
  for (const field of fields) {
    const meta = BODY_META[field];
    const value = body[field].trim() ? parseBodyNumber(body[field], Number.NaN) : Number.NaN;
    if (!Number.isFinite(value) || value < meta.min || value > meta.max) {
      missing.push(meta.label.toLocaleLowerCase('pt-BR'));
    }
  }
  if (!body.sexo) missing.push('sexo');
  return missing;
}

function parseBodyNumber(value: string, fallback: number): number {
  const n = Number(String(value).replace(',', '.'));
  return Number.isFinite(n) ? n : fallback;
}

function formatBodyValue(field: BodyField, value: number): string {
  if (field === 'peso_kg') {
    const rounded = Math.round(value * 2) / 2;
    return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
  }
  return String(Math.round(value));
}

function BodyStepper({
  field,
  value,
  onChange,
}: {
  field: BodyField;
  value: string;
  onChange: (next: string) => void;
}) {
  const meta = BODY_META[field];
  const [editing, setEditing] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const holdRef = useRef<number | null>(null);
  const valueRef = useRef(value);

  useEffect(() => {
    valueRef.current = value;
  }, [value]);

  const numeric = parseBodyNumber(value, meta.fallback);
  const display = value.trim() ? formatBodyValue(field, numeric) : '—';

  const nudge = (dir: 1 | -1) => {
    const current = valueRef.current;
    const base = current.trim()
      ? parseBodyNumber(current, meta.fallback)
      : meta.fallback;
    const next = Math.min(meta.max, Math.max(meta.min, base + dir * meta.step));
    const formatted = formatBodyValue(field, next);
    valueRef.current = formatted;
    onChange(formatted);
  };

  const clearHold = () => {
    if (holdRef.current != null) {
      window.clearInterval(holdRef.current);
      holdRef.current = null;
    }
  };

  const startHold = (dir: 1 | -1) => {
    nudge(dir);
    clearHold();
    holdRef.current = window.setInterval(() => nudge(dir), 120);
  };

  useEffect(() => () => clearHold(), []);

  useEffect(() => {
    if (editing) inputRef.current?.focus();
  }, [editing]);

  return (
    <div className="nutrition-stepper">
      <span className="nutrition-stepper__label">{meta.label}</span>
      <div className="nutrition-stepper__controls">
        <button
          type="button"
          className="nutrition-stepper__btn"
          aria-label={`Diminuir ${meta.label}`}
          onPointerDown={(e) => {
            e.preventDefault();
            startHold(-1);
          }}
          onPointerUp={clearHold}
          onPointerLeave={clearHold}
          onPointerCancel={clearHold}
        >
          <Minus size={16} aria-hidden />
        </button>
        {editing ? (
          <input
            ref={inputRef}
            className="nutrition-stepper__input"
            inputMode="decimal"
            aria-label={meta.label}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onBlur={() => {
              const n = parseBodyNumber(value, meta.fallback);
              const clamped = Math.min(meta.max, Math.max(meta.min, n));
              onChange(formatBodyValue(field, clamped));
              setEditing(false);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
            }}
          />
        ) : (
          <button
            type="button"
            className="nutrition-stepper__value"
            onClick={() => setEditing(true)}
            aria-label={`Editar ${meta.label}`}
          >
            <strong>{display}</strong>
            <small>{meta.unit}</small>
          </button>
        )}
        <button
          type="button"
          className="nutrition-stepper__btn"
          aria-label={`Aumentar ${meta.label}`}
          onPointerDown={(e) => {
            e.preventDefault();
            startHold(1);
          }}
          onPointerUp={clearHold}
          onPointerLeave={clearHold}
          onPointerCancel={clearHold}
        >
          <Plus size={16} aria-hidden />
        </button>
      </div>
    </div>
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
  const [step, setStep] = useState<NumberedStep>(0);
  const [draft, setDraft] = useState<WizardDraft>(() =>
    mode === 'edit'
      ? draftFromProfile(profile, bodyFromUser(user))
      : emptyDraft(bodyFromUser(user)),
  );
  const [hint, setHint] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const showIntro = open && phase === 'intro';
  const cooking = useLottieAsset('/assets/cooking.json', showIntro);
  const showBack = phase === 'steps' && (step > 0 || mode === 'first');

  useEffect(() => {
    if (!open) return;
    const body = bodyFromUser(user);
    if (mode === 'edit') {
      setDraft(draftFromProfile(profile, body));
      setPhase('steps');
      setStep(0);
    } else {
      setDraft(emptyDraft(body));
      setPhase('intro');
      setStep(0);
    }
    setHint(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, mode]);

  const preview = useMemo(() => {
    if (!draft.goal || draft.goal === 'track') {
      return {
        target_mode: 'none' as NutritionTargetMode,
        calorie_target: null as number | null,
        protein_target_g: null as number | null,
        carbs_target_g: null as number | null,
        fat_target_g: null as number | null,
      };
    }
    const estimated = estimateNutritionTargets({
      goal: draft.goal,
      sexo: draft.body.sexo || null,
      idade: Number(draft.body.idade) || null,
      peso_kg: Number(draft.body.peso_kg) || null,
      altura_cm: Number(draft.body.altura_cm) || null,
    });
    if (!estimated) {
      return {
        target_mode: 'estimated' as NutritionTargetMode,
        calorie_target: null,
        protein_target_g: null,
        carbs_target_g: null,
        fat_target_g: null,
      };
    }
    return estimated;
  }, [draft.goal, draft.body]);

  const validate = (current: NumberedStep): string | null => {
    if (current === 0 && !draft.goal) return 'Escolha um objetivo para continuar.';
    if (current === 1 && needsBiometrics(draft.goal)) {
      const missing = missingBodyFields(draft.body);
      if (missing.length > 0) {
        return `Confira ${missing.join(', ')} dentro dos limites e informe o sexo para estimar a referência.`;
      }
    }
    if (current === 3) {
      const enabled = draft.meals.filter((meal) => meal.enabled);
      if (enabled.length === 0) return 'Ative ao menos uma refeição.';
      if (enabled.some((meal) => !/^\d{1,2}:\d{2}$/.test(meal.time))) {
        return 'Confira os horários das refeições.';
      }
    }
    if (current === 4 && draft.import_pdf == null) {
      return 'Escolha se já possui um plano em PDF.';
    }
    return null;
  };

  const goForward = () => {
    const message = validate(step);
    if (message) {
      setHint(message);
      return;
    }
    setHint(null);
    setStep((current) => Math.min(5, current + 1) as NumberedStep);
  };

  const goBack = () => {
    setHint(null);
    if (step === 0 && mode === 'first') {
      setPhase('intro');
      return;
    }
    setStep((current) => Math.max(0, current - 1) as NumberedStep);
  };

  const save = async () => {
    const message = validate(3) ?? (draft.goal ? null : 'Escolha um objetivo.');
    if (message) {
      setHint(message);
      return;
    }
    if (
      draft.weight_reminder.cadence !== 'off' &&
      !(await ensureCanEnableReminder())
    ) {
      setHint('Ative as notificações ou deixe o lembrete de pesagem desligado.');
      return;
    }
    setSaving(true);
    try {
      if (needsBiometrics(draft.goal) || draft.body.peso_kg || draft.body.idade) {
        const updated = await updateMe({
          idade: draft.body.idade ? parseBodyNumber(draft.body.idade, BODY_META.idade.fallback) : undefined,
          altura_cm: draft.body.altura_cm ? parseBodyNumber(draft.body.altura_cm, BODY_META.altura_cm.fallback) : undefined,
          peso_kg: draft.body.peso_kg ? parseBodyNumber(draft.body.peso_kg, BODY_META.peso_kg.fallback) : undefined,
          simulacao_definicao: draft.body.sexo
            ? {
                gordura_meta_pct: user?.simulacao_definicao?.gordura_meta_pct ?? 20,
                ...(user?.simulacao_definicao ?? {}),
                sexo: draft.body.sexo,
              }
            : undefined,
        });
        applyUser(updated);
      }

      const flags = dietStyleFlags(draft.diet_style);

      const allergies = draft.allergies.filter((item) => item !== OTHER_ALLERGY);
      const otherNote = draft.allergies.includes(OTHER_ALLERGY)
        ? draft.allergies_other.trim()
        : '';
      const allergiesPayload = [
        ...allergies,
        ...(draft.allergies.includes(OTHER_ALLERGY) ? [OTHER_ALLERGY] : []),
      ];

      const preferences = {
        diet_style: draft.diet_style,
        ...flags,
        // Allergies alone cover restrictions in the UI; keep avoid_foods empty for backend compat.
        avoid_foods: [] as string[],
        allergies: allergiesPayload,
        allergies_note: otherNote || undefined,
        meal_reminders: draft.meals,
        planned_meal_slots: draft.meals
          .filter(
            (meal) =>
              meal.enabled && meal.meal_type !== 'custom' && meal.meal_type !== 'other',
          )
          .map((meal) => meal.meal_type as CoreMealType),
        weight_reminder: draft.weight_reminder,
      };

      const body =
        draft.goal === 'track'
          ? {
              goal: 'track' as const,
              target_mode: 'none' as const,
              calorie_target: null,
              protein_target_g: null,
              carbs_target_g: null,
              fat_target_g: null,
              preferences,
              setup_completed: true,
            }
          : {
              goal: draft.goal!,
              target_mode: 'estimated' as const,
              reestimate: true,
              preferences,
              setup_completed: true,
      };

      const saved = await upsertNutritionProfile(body);
      onCompleted(saved, { openImport: draft.import_pdf === true });
      void refreshUser().catch((error: unknown) => {
        console.error('[Nutrition] profile saved; user refresh failed', error);
      });
      showGameToast('Plano alimentar pronto. Bora no seu ritmo.', { variant: 'success' });
    } catch (error) {
      showGameToast(getErrorMessage(error, 'Não foi possível salvar o plano.'), {
        variant: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  const updateMeal = (mealType: string, patch: Partial<NutritionMealReminder>) => {
    setDraft((current) => ({
      ...current,
      meals: current.meals.map((meal) =>
        meal.meal_type === mealType ? { ...meal, ...patch } : meal,
      ),
    }));
  };

  const addMealRow = (mealType: CoreMealType) => {
    setHint(null);
    updateMeal(mealType, { enabled: true });
  };

  const removeMealRow = (mealType: CoreMealType) => {
    updateMeal(mealType, { enabled: false });
  };

  const toggleAllergy = (label: string) => {
    setDraft((current) => {
      const on = current.allergies.includes(label);
      return {
        ...current,
        allergies: on
          ? current.allergies.filter((item) => item !== label)
          : [...current.allergies, label],
        allergies_other: label === OTHER_ALLERGY && on ? '' : current.allergies_other,
      };
    });
  };

  const enabledMeals = draft.meals.filter((meal) => meal.enabled);
  const availableMeals = NUTRITION_CORE_MEALS.filter(
    (mealType) => !draft.meals.find((meal) => meal.meal_type === mealType)?.enabled,
  );
  const allergyChips = [
    ...draft.allergies.filter((item) => item !== OTHER_ALLERGY),
    ...(draft.allergies.includes(OTHER_ALLERGY) && draft.allergies_other.trim()
      ? [draft.allergies_other.trim()]
      : []),
  ];
  const progressPct = ((step + 1) / STEP_TITLES.length) * 100;

  return (
    <Modal
      open={open}
      onClose={onClose}
      labelledBy="nutrition-setup-title"
      overlayClassName="nutrition-wizard-overlay"
      panelClassName="nutrition-wizard"
      lockScroll
      trapFocus={false}
      autoFocus={false}
      disableDismiss={saving}
    >
      {phase === 'intro' ? (
        <div className="nutrition-wizard-intro">
          <button
            type="button"
            className="game-icon-btn nutrition-wizard-intro__close"
            onClick={onClose}
            aria-label="Fechar"
          >
            <X size={18} aria-hidden />
          </button>
          {cooking ? (
            <div className="nutrition-wizard-intro__lottie" aria-hidden>
              <LottieView data={cooking} loop={!reduceMotion} contain />
            </div>
          ) : (
            <BrandMark size={120} alt="" />
          )}
          <h2 id="nutrition-setup-title">Alimentação no seu ritmo</h2>
          <p className="nutrition-wizard-intro__tag">Registrar, equilibrar e seguir leve.</p>
          <p>Monte um plano simples: Objetivo, Preferências e Horários. Sem pressão.</p>
          <GameButton
            className="nutrition-wizard-intro__cta"
            onClick={() => {
              setPhase('steps');
              setStep(0);
            }}
          >
            Começar
          </GameButton>
        </div>
      ) : (
        <>
          <header className="nutrition-wizard__header">
            <div>
              <small>
                Plano alimentar · {step + 1} de {STEP_TITLES.length}
              </small>
              <h2 id="nutrition-setup-title">{STEP_TITLES[step]}</h2>
            </div>
            <button type="button" className="game-icon-btn" onClick={onClose} aria-label="Fechar">
              <X size={18} />
            </button>
          </header>

          <div
            className="nutrition-wizard__progress"
            role="progressbar"
            aria-valuemin={1}
            aria-valuemax={STEP_TITLES.length}
            aria-valuenow={step + 1}
            aria-label={`Passo ${step + 1} de ${STEP_TITLES.length}`}
          >
            <div className="nutrition-wizard__progress-track">
              <div
                className="nutrition-wizard__progress-fill"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>

          <div className="nutrition-wizard__content">
            {step === 0 && (
              <div className="nutrition-choice-grid">
                {GOAL_OPTIONS.map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    className={draft.goal === option.id ? 'is-selected' : undefined}
                    onClick={() => {
                      setHint(null);
                      setDraft((current) => ({ ...current, goal: option.id }));
                    }}
                  >
                    <strong>{option.title}</strong>
                    <small>{option.hint}</small>
                  </button>
                ))}
              </div>
            )}

            {step === 1 && (
              <div className="nutrition-body-step">
                {!needsBiometrics(draft.goal) ? (
                  <p className="nutrition-wizard-note">
                    No modo só registrar, estes dados são opcionais.
                  </p>
                ) : (
                  <p className="nutrition-wizard-note">
                    Só para estimar uma referência gentil — não é orientação clínica.
                  </p>
                )}
                <div className="nutrition-stepper-grid">
                  <BodyStepper
                    field="idade"
                    value={draft.body.idade}
                    onChange={(idade) =>
                      setDraft((current) => ({
                        ...current,
                        body: { ...current.body, idade },
                      }))
                    }
                  />
                  <BodyStepper
                    field="altura_cm"
                    value={draft.body.altura_cm}
                    onChange={(altura_cm) =>
                      setDraft((current) => ({
                        ...current,
                        body: { ...current.body, altura_cm },
                      }))
                    }
                  />
                  <BodyStepper
                    field="peso_kg"
                    value={draft.body.peso_kg}
                    onChange={(peso_kg) =>
                      setDraft((current) => ({
                        ...current,
                        body: { ...current.body, peso_kg },
                      }))
                    }
                  />
                </div>
                <div className="nutrition-sex-row" role="group" aria-label="Sexo biológico">
                  {(
                    [
                      ['masculino', 'Masculino'],
                      ['feminino', 'Feminino'],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      className={draft.body.sexo === id ? 'is-on' : undefined}
                      onClick={() =>
                        setDraft((current) => ({
                          ...current,
                          body: { ...current.body, sexo: id },
                        }))
                      }
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {step === 2 && (
              <div className="nutrition-prefs-step">
                <div>
                  <p className="nutrition-field-label">Estilo alimentar</p>
                  <p className="nutrition-preference-hint">As sugestões seguem esta escolha.</p>
                  <div
                    className="nutrition-chip-row nutrition-diet-chips"
                    role="radiogroup"
                    aria-label="Estilo alimentar"
                  >
                    {DIET_STYLES.map((style) => (
                      <button
                        key={style}
                        type="button"
                        role="radio"
                        aria-checked={draft.diet_style === style}
                        className={draft.diet_style === style ? 'is-on' : undefined}
                        onClick={() =>
                          setDraft((current) => ({ ...current, diet_style: style }))
                        }
                      >
                        {DIET_LABELS[style]}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <p className="nutrition-field-label">Alergias</p>
                  <div
                    className="nutrition-chip-row nutrition-allergy-chips"
                    role="group"
                    aria-label="Alergias"
                  >
                    {ALLERGY_PRESETS.map((label) => (
                      <button
                        key={label}
                        type="button"
                        className={draft.allergies.includes(label) ? 'is-on' : undefined}
                        aria-pressed={draft.allergies.includes(label)}
                        onClick={() => toggleAllergy(label)}
                      >
                        {label}
                      </button>
                    ))}
                    <button
                      type="button"
                      className={draft.allergies.includes(OTHER_ALLERGY) ? 'is-on' : undefined}
                      aria-pressed={draft.allergies.includes(OTHER_ALLERGY)}
                      onClick={() => toggleAllergy(OTHER_ALLERGY)}
                    >
                      Outro
                    </button>
                  </div>
                  {draft.allergies.includes(OTHER_ALLERGY) && (
                    <input
                      className="game-input nutrition-allergy-other mt-2 w-full"
                      value={draft.allergies_other}
                      onChange={(e) =>
                        setDraft((current) => ({
                          ...current,
                          allergies_other: e.target.value,
                        }))
                      }
                      placeholder="Descreva a alergia"
                      autoComplete="off"
                    />
                  )}
                  <p className="nutrition-wizard-disclaimer mt-2">
                    Confira também os alergênicos nos rótulos.
                  </p>
                </div>
              </div>
            )}

            {step === 3 && (
              <div className="nutrition-meal-routine">
                <p className="nutrition-wizard-note">
                  Monte as refeições do dia. Adicione ou remova conforme seu ritmo.
                </p>
                {enabledMeals.length === 0 ? (
                  <p className="nutrition-meal-routine__empty">Nenhuma refeição ainda.</p>
                ) : (
                  enabledMeals.map((meal) => {
                    const mealType = meal.meal_type as CoreMealType;
                    return (
                      <div
                        key={mealType}
                        className="nutrition-meal-routine__row is-on"
                      >
                        <div className="nutrition-meal-routine__label">
                          <span>{MEAL_TYPE_LABELS[mealType]}</span>
                        </div>
                        <input
                          className="game-input nutrition-meal-routine__time"
                          type="time"
                          value={meal.time}
                          aria-label={`Horário de ${MEAL_TYPE_LABELS[mealType]}`}
                          onChange={(e) => updateMeal(mealType, { time: e.target.value })}
                        />
                        <button
                          type="button"
                          className="nutrition-meal-routine__remove"
                          aria-label={`Remover ${MEAL_TYPE_LABELS[mealType]}`}
                          onClick={() => removeMealRow(mealType)}
                        >
                          <Minus size={15} aria-hidden />
                        </button>
                      </div>
                    );
                  })
                )}
                {availableMeals.length > 0 && (
                  <div className="nutrition-meal-routine__add">
                    <p className="nutrition-field-label">Adicionar refeição</p>
                    <div className="nutrition-chip-row" role="group" aria-label="Adicionar refeição">
                      {availableMeals.map((mealType) => (
                        <button
                          key={mealType}
                          type="button"
                          className="nutrition-meal-routine__add-chip"
                          onClick={() => addMealRow(mealType)}
                        >
                          <Plus size={13} aria-hidden /> {MEAL_TYPE_LABELS[mealType]}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                <p className="nutrition-wizard-note">
                  Horários em America/Sao_Paulo. Você pode ajustar depois.
                </p>
                <div className="nutrition-weight-reminder-inline">
                  <div>
                    <strong>Lembrete de pesagem</strong>
                    <small>Opcional e silencioso depois que você registrar.</small>
                  </div>
                  <select
                    className="game-input"
                    aria-label="Frequência do lembrete de pesagem"
                    value={draft.weight_reminder.cadence}
                    onChange={(event) =>
                      setDraft((current) => ({
                        ...current,
                        weight_reminder: {
                          ...current.weight_reminder,
                          cadence: event.target.value as NutritionWeightReminder['cadence'],
                        },
                      }))
                    }
                  >
                    <option value="off">Desligado</option>
                    <option value="daily">Diário</option>
                    <option value="weekly">Semanal</option>
                    <option value="monthly">Mensal</option>
                    <option value="custom">Personalizado</option>
                  </select>
                  {draft.weight_reminder.cadence !== 'off' && (
                    <input
                      className="game-input"
                      type="time"
                      aria-label="Horário do lembrete de pesagem"
                      value={draft.weight_reminder.time}
                      onChange={(event) =>
                        setDraft((current) => ({
                          ...current,
                          weight_reminder: { ...current.weight_reminder, time: event.target.value },
                        }))
                      }
                    />
                  )}
                </div>
              </div>
            )}

            {step === 4 && (
              <div className="nutrition-choice-grid">
                <p className="nutrition-wizard-note" style={{ gridColumn: '1 / -1' }}>
                  Você já possui um plano alimentar do nutricionista?
                </p>
                <button
                  type="button"
                  className={draft.import_pdf === false ? 'is-selected' : undefined}
                  onClick={() => {
                    setHint(null);
                    setDraft((current) => ({ ...current, import_pdf: false }));
                  }}
                >
                  <strong>Não</strong>
                  <small>Seguir com o plano recomendado do Evolyn.</small>
                </button>
                <button
                  type="button"
                  className={draft.import_pdf === true ? 'is-selected' : undefined}
                  onClick={() => {
                    setHint(null);
                    setDraft((current) => ({ ...current, import_pdf: true }));
                  }}
                >
                  <strong>
                    <Upload size={14} aria-hidden /> Sim, quero importar PDF
                  </strong>
                  <small>Depois do setup você revisa refeições e horários.</small>
                </button>
                {draft.import_pdf === true ? (
                  <p className="nutrition-wizard-note" style={{ gridColumn: '1 / -1' }}>
                    <FileText size={14} aria-hidden /> PDF com texto selecionável funciona melhor.
                    Escaneados sem texto continuam com erro claro (sem OCR nesta versão).
                  </p>
                ) : null}
              </div>
            )}

            {step === 5 && (
              <div className="nutrition-review">
                <div className="nutrition-review__hero">
                  <small>Objetivo</small>
                  <strong>
                    {GOAL_OPTIONS.find((item) => item.id === draft.goal)?.title ?? '—'}
                  </strong>
                  <span>
                    {draft.goal === 'track'
                      ? 'Sem meta calórica'
                      : preview.calorie_target != null
                        ? `~${preview.calorie_target} kcal · ${preview.protein_target_g} P · ${preview.carbs_target_g} C · ${preview.fat_target_g} G`
                        : 'Estimativa pendente'}
                  </span>
                </div>

                <div className="nutrition-review__grid">
                  <div className="nutrition-review__tile">
                    <Leaf size={16} aria-hidden />
                    <div>
                      <small>Estilo</small>
                      <strong>{DIET_LABELS[draft.diet_style]}</strong>
                    </div>
                  </div>
                  <div className="nutrition-review__tile">
                    <Clock3 size={16} aria-hidden />
                    <div>
                      <small>Rotina</small>
                      <strong>
                        {enabledMeals.length}{' '}
                        {enabledMeals.length === 1 ? 'refeição' : 'refeições'}
                      </strong>
                      {enabledMeals.length > 0 && (
                        <span>
                          {enabledMeals[0]!.time}
                          {enabledMeals.length > 1
                            ? ` → ${enabledMeals[enabledMeals.length - 1]!.time}`
                            : ''}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="nutrition-review__tile">
                    <FileText size={16} aria-hidden />
                    <div>
                      <small>Plano PDF</small>
                      <strong>
                        {draft.import_pdf ? 'Importar após salvar' : 'Recomendações Evolyn'}
                      </strong>
                    </div>
                  </div>
                  <div className="nutrition-review__tile">
                    <Scale size={16} aria-hidden />
                    <div>
                      <small>Pesagem</small>
                      <strong>
                        {draft.weight_reminder.cadence === 'off'
                          ? 'Sem lembrete'
                          : `${draft.weight_reminder.cadence === 'daily' ? 'Diário' : draft.weight_reminder.cadence === 'weekly' ? 'Semanal' : draft.weight_reminder.cadence === 'monthly' ? 'Mensal' : 'Personalizado'} · ${draft.weight_reminder.time}`}
                      </strong>
                    </div>
                  </div>
                </div>

                {allergyChips.length > 0 && (
                  <div className="nutrition-review__tile nutrition-review__tile--prefs">
                    <AlertTriangle size={16} aria-hidden />
                    <div>
                      <small>Alergias</small>
                      <div className="nutrition-chip-row nutrition-chip-row--static">
                        {allergyChips.map((chip) => (
                          <span key={chip} className="is-on">
                            {chip}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
                <p className="nutrition-wizard-disclaimer">
                  Referência de bem-estar — não substitui orientação profissional.
                </p>
              </div>
            )}

            {hint && <p className="nutrition-wizard-hint">{hint}</p>}
          </div>

          <footer
            className={`nutrition-wizard__footer${showBack ? '' : ' is-next-only'}`}
          >
            {showBack && (
              <GameButton
                variant="secondary"
                className="nutrition-wizard__back"
                disabled={saving}
                onClick={goBack}
              >
                <ChevronLeft size={16} aria-hidden />
                <span>Voltar</span>
              </GameButton>
            )}
            {step < 5 ? (
              <GameButton className="nutrition-wizard__next" onClick={goForward}>
                <span>Continuar</span>
                <ChevronRight size={16} aria-hidden />
              </GameButton>
            ) : (
              <GameButton
                className="nutrition-wizard__next"
                disabled={saving}
                onClick={() => void save()}
              >
                <UtensilsCrossed size={16} aria-hidden />
                <span>{saving ? 'Salvando…' : 'Usar este plano'}</span>
              </GameButton>
            )}
          </footer>
        </>
      )}
    </Modal>
  );
}
