import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Clock3,
  FileText,
  Flame,
  Leaf,
  Minus,
  Plus,
  Scale,
  Target,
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
  avoid_foods: string;
  allergies: string[];
  allergies_other: string;
  meals: NutritionMealReminder[];
  weight_reminder: NutritionWeightReminder;
  import_pdf: boolean | null;
}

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
    avoid_foods: '',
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
    avoid_foods: (prefs.avoid_foods ?? []).join(', '),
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
  if (!body.peso_kg || Number(body.peso_kg) < 30) missing.push('peso');
  if (!body.altura_cm || Number(body.altura_cm) < 120) missing.push('altura');
  if (!body.idade || Number(body.idade) < 14) missing.push('idade');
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
        return 'Para estimar a referência, complete peso, altura, idade e sexo.';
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
          idade: draft.body.idade ? Number(draft.body.idade) : undefined,
          altura_cm: draft.body.altura_cm ? Number(draft.body.altura_cm) : undefined,
          peso_kg: draft.body.peso_kg ? Number(draft.body.peso_kg) : undefined,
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
      const avoid = draft.avoid_foods
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean)
        .slice(0, 24);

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
        avoid_foods: avoid,
        allergies: allergiesPayload,
        allergies_note: otherNote || undefined,
        meal_reminders: draft.meals,
        planned_meal_slots: draft.meals
          .filter((meal) => meal.enabled && meal.meal_type !== 'custom')
          .map((meal) => meal.meal_type as Exclude<typeof meal.meal_type, 'custom'>),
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
      await refreshUser();
      showGameToast('Plano alimentar pronto. Bora no seu ritmo.', { variant: 'success' });
      onCompleted(saved, { openImport: draft.import_pdf === true });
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
  const preferenceChips = [
    ...draft.allergies.filter((item) => item !== OTHER_ALLERGY),
    ...(draft.allergies.includes(OTHER_ALLERGY) && draft.allergies_other.trim()
      ? [draft.allergies_other.trim()]
      : []),
    ...draft.avoid_foods
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean)
      .slice(0, 4),
  ];

  return (
    <Modal
      open={open}
      onClose={onClose}
      labelledBy="nutrition-setup-title"
      overlayClassName="nutrition-wizard-overlay"
      panelClassName="nutrition-wizard"
      lockScroll={false}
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

          <div className="nutrition-wizard__progress" aria-hidden>
            {STEP_TITLES.map((_, index) => (
              <span key={index} className={index <= step ? 'is-on' : undefined} />
            ))}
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
                  <div className="nutrition-choice-grid nutrition-choice-grid--compact">
                    {DIET_STYLES.map((style) => (
                      <button
                        key={style}
                        type="button"
                        className={draft.diet_style === style ? 'is-selected' : undefined}
                        onClick={() =>
                          setDraft((current) => ({ ...current, diet_style: style }))
                        }
                      >
                        <strong>{DIET_LABELS[style]}</strong>
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <p className="nutrition-field-label">Alergias</p>
                  <div className="nutrition-chip-row" role="group" aria-label="Alergias">
                    {ALLERGY_PRESETS.map((label) => (
                      <button
                        key={label}
                        type="button"
                        className={draft.allergies.includes(label) ? 'is-on' : undefined}
                        onClick={() => toggleAllergy(label)}
                      >
                        {label}
                      </button>
                    ))}
                    <button
                      type="button"
                      className={draft.allergies.includes(OTHER_ALLERGY) ? 'is-on' : undefined}
                      onClick={() => toggleAllergy(OTHER_ALLERGY)}
                    >
                      Outro
                    </button>
                  </div>
                  {draft.allergies.includes(OTHER_ALLERGY) && (
                    <input
                      className="game-input mt-2 w-full"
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
                    O Evolyn não verifica alergênicos. Confira rótulos — isto é só lembrete pessoal.
                  </p>
                </div>

                <label className="nutrition-field-block">
                  <span className="nutrition-field-label">Evitar (opcional)</span>
                  <input
                    className="game-input w-full"
                    value={draft.avoid_foods}
                    onChange={(e) =>
                      setDraft((current) => ({ ...current, avoid_foods: e.target.value }))
                    }
                    placeholder="Ex.: fritura, refrigerante"
                    autoComplete="off"
                  />
                </label>
              </div>
            )}

            {step === 3 && (
              <div className="nutrition-meal-routine">
                {NUTRITION_CORE_MEALS.map((mealType) => {
                  const meal = draft.meals.find((item) => item.meal_type === mealType)!;
                  return (
                    <div
                      key={mealType}
                      className={`nutrition-meal-routine__row${meal.enabled ? ' is-on' : ''}`}
                    >
                      <button
                        type="button"
                        className="nutrition-meal-routine__toggle"
                        aria-pressed={meal.enabled}
                        onClick={() => updateMeal(mealType, { enabled: !meal.enabled })}
                      >
                        <span className="nutrition-meal-routine__check" aria-hidden />
                        <span>{MEAL_TYPE_LABELS[mealType]}</span>
                      </button>
                      <input
                        className="game-input nutrition-meal-routine__time"
                        type="time"
                        value={meal.time}
                        disabled={!meal.enabled}
                        onChange={(e) => updateMeal(mealType, { time: e.target.value })}
                      />
                    </div>
                  );
                })}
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
                <div className="nutrition-review__tile">
                  <Target size={16} aria-hidden />
                  <div>
                    <small>Objetivo</small>
                    <strong>
                      {GOAL_OPTIONS.find((item) => item.id === draft.goal)?.title ?? '—'}
                    </strong>
                  </div>
                </div>
                <div className="nutrition-review__tile">
                  <Flame size={16} aria-hidden />
                  <div>
                    <small>Referência</small>
                    <strong>
                      {draft.goal === 'track'
                        ? 'Sem meta calórica'
                        : preview.calorie_target != null
                          ? `~${preview.calorie_target} kcal`
                          : 'Estimativa pendente'}
                    </strong>
                    {draft.goal !== 'track' && preview.calorie_target != null && (
                      <span>
                        {preview.protein_target_g} P · {preview.carbs_target_g} C ·{' '}
                        {preview.fat_target_g} G
                      </span>
                    )}
                  </div>
                </div>
                <div className="nutrition-review__tile">
                  <Leaf size={16} aria-hidden />
                  <div>
                    <small>Seu estilo</small>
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
                      {draft.import_pdf ? 'Importar após salvar' : 'Usar recomendações Evolyn'}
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
                {(preferenceChips.length > 0 || draft.allergies.length > 0) && (
                  <div className="nutrition-review__tile nutrition-review__tile--prefs">
                    <AlertTriangle size={16} aria-hidden />
                    <div>
                      <small>Preferências</small>
                      <div className="nutrition-chip-row nutrition-chip-row--static">
                        {preferenceChips.length > 0 ? (
                          preferenceChips.map((chip) => (
                            <span key={chip} className="is-on">
                              {chip}
                            </span>
                          ))
                        ) : (
                          <strong>Sem restrições extras</strong>
                        )}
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
