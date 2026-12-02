import { useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { motion, useReducedMotion } from 'framer-motion';
import { GameSwitch } from '@/components/ui/GameSwitch';
import {
  Activity,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Cloud,
  Cog,
  Flame,
  Gauge,
  Info,
  Leaf,
  LoaderCircle,
  SlidersHorizontal,
  PartyPopper,
  TimerReset,
  X,
} from 'lucide-react';
import {
  AB_CUSTOM_EXERCISE_MAX,
  AB_CUSTOM_EXERCISE_MIN,
  AB_CUSTOM_REPS_MAX,
  AB_CUSTOM_REPS_MIN,
  AB_CUSTOM_REST_MAX,
  AB_CUSTOM_REST_MIN,
  AB_CUSTOM_SERIES_MAX,
  AB_CUSTOM_SERIES_MIN,
  AB_INTENSITY_LABELS,
  DEFAULT_TRAINING_REMINDER_TIME,
  clampCustomExerciseCount,
  clampCustomReps,
  clampCustomRest,
  clampCustomSeries,
  createDefaultAbTrainingProfile,
  effortFromTargetReps,
  estimateSessionMinutesForProfile,
  exerciseCountForProfile,
  isCustomControlAtMaxIntensity,
  normalizeAbTrainingCustom,
  normalizeTrainingReminder,
  resolveCustomControlIntensity,
  type AbCustomControlIntensity,
  type AbCustomControlKey,
} from '@shared/ab-training-profile';
import type {
  AbTrainingIntensity,
  AbTrainingExperience,
  AbTrainingProfileV2,
  IUserDocument,
} from '@/types';
import { useAuth } from '@/hooks/useAuth';
import { updateAbTrainingProfileV2 } from '@/lib/api';
import {
  actionHaptic,
  errorHaptic,
  selectionHaptic,
  successHaptic,
} from '@/lib/platform/native-runtime';
import { Modal } from '@/components/ui/Modal';
import { GameButton } from '@/components/ui/GameButton';
import { showGameToast } from '@/lib/game-toast';
import { describeSync, syncTrainingToRoutine } from '@/features/routine/plan-sync';
import { LottieView } from '@/components/ui/LottieView';
import { Broto } from '@/components/ui/Broto';
import { useLottieAsset } from '@/hooks/useLottieAsset';
import {
  reminderPermissionHint,
  useEnsureReminderPermission,
} from '@/hooks/useEnsureReminderPermission';
import './training-polish.css';

type FieldTipKey = AbCustomControlKey;

const FIELD_TIPS: Record<FieldTipKey, { title: string; body: string }> = {
  exercises: {
    title: 'Exercícios',
    body: 'Quantos exercícios entram em cada treino de core.',
  },
  series: {
    title: 'Séries',
    body: 'Quantas vezes você repete cada exercício na sessão.',
  },
  reps: {
    title: 'Repetições',
    body: 'Meta de repetições por série. Em exercícios de tempo, o Evolyn adapta o alvo.',
  },
  rest: {
    title: 'Descanso',
    body: 'Pausa entre uma série e a próxima. Menos descanso = mais intensidade.',
  },
};

function rangePercent(value: number, min: number, max: number): number {
  if (max <= min) return 0;
  return Math.round(((value - min) / (max - min)) * 100);
}

const INTENSITY_AMBIENT = {
  leve: Cloud,
  moderado: Leaf,
  evolyn: Flame,
  custom: Cog,
} as const;

interface Props {
  open: boolean;
  onClose?: () => void;
  firstVisit?: boolean;
  /** Abre direto na tela custom (valores salvos ou defaults). */
  entryScreen?: 'default' | 'custom';
  onReady?: () => void;
}

type NumberedStep = 0 | 1 | 2 | 3;

interface WizardDraft {
  mode: 'preset' | 'custom' | null;
  intensity: AbTrainingIntensity | null;
  experience: AbTrainingExperience;
  customCount: number;
  customSeries: number;
  customReps: number;
  customRest: number;
  training_days: number[];
  rest_seconds: number | null;
  reminderEnabled: boolean;
  reminderTime: string;
}

const DAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const INTENSITY_ICONS = { leve: Activity, moderado: Gauge, evolyn: Flame } as const;
const TITLES = [
  'Escolha sua intensidade',
  'Monte sua semana',
  'Escolha seu descanso',
  'Seu plano está pronto',
];
const TOTAL_STEPS = 4;
const REST_OPTIONS = [20, 30, 45, 60] as const;

function emptyDraft(): WizardDraft {
  return {
    mode: null,
    intensity: null,
    experience: 'iniciante',
    customCount: 6,
    customSeries: 3,
    customReps: 12,
    customRest: 30,
    training_days: [],
    rest_seconds: 30,
    reminderEnabled: false,
    reminderTime: DEFAULT_TRAINING_REMINDER_TIME,
  };
}

function draftFromProfile(user: IUserDocument | null): WizardDraft {
  const profile = user?.ab_training_profile_v2;
  if (!profile) return emptyDraft();
  const custom = profile.custom ? normalizeAbTrainingCustom(profile.custom) : null;
  const trainingReminder = normalizeTrainingReminder(profile.training_reminder);
  return {
    mode: profile.mode === 'custom' ? 'custom' : 'preset',
    intensity: profile.intensity,
    experience: profile.experience ?? 'iniciante',
    customCount: custom?.exercise_count ?? exerciseCountForProfile(profile),
    customSeries: custom?.series ?? 3,
    customReps: custom?.target_reps ?? 12,
    customRest: custom?.rest_seconds ?? profile.rest_seconds ?? 30,
    training_days: profile.training_days,
    rest_seconds: profile.rest_seconds ?? user?.preferencias?.descanso_padrao_seg ?? 30,
    reminderEnabled: trainingReminder.enabled,
    reminderTime: trainingReminder.time,
  };
}

function validationMessage(step: NumberedStep, draft: WizardDraft): string | null {
  if (step === 0 && !draft.mode) return 'Escolha uma intensidade para continuar.';
  if (step === 0 && draft.mode === 'preset' && !draft.intensity) {
    return 'Escolha uma intensidade para continuar.';
  }
  if (step === 1 && draft.training_days.length < 2) return 'Escolha pelo menos dois dias.';
  if (step === 2 && draft.rest_seconds == null) return 'Escolha o descanso entre séries.';
  return null;
}

function toProfile(draft: WizardDraft, existing: AbTrainingProfileV2 | null): AbTrainingProfileV2 {
  const base = existing ?? createDefaultAbTrainingProfile();
  const intensity = draft.mode === 'custom' ? 'moderado' : (draft.intensity ?? 'moderado');
  const restSeconds = clampCustomRest(draft.rest_seconds ?? draft.customRest);
  return {
    ...base,
    intensity,
    experience: draft.experience,
    training_days: draft.training_days,
    volume: base.volume ?? 'equilibrado',
    rest_seconds: restSeconds,
    mode: draft.mode === 'custom' ? 'custom' : 'preset',
    custom:
      draft.mode === 'custom'
        ? {
            exercise_count: clampCustomExerciseCount(draft.customCount),
            series: clampCustomSeries(draft.customSeries),
            target_reps: clampCustomReps(draft.customReps),
            rest_seconds: restSeconds,
            effort: effortFromTargetReps(draft.customReps),
          }
        : null,
    training_reminder: {
      enabled: draft.reminderEnabled,
      time: draft.reminderTime,
    },
  };
}

export function AbTrainingProfileWizard({
  open,
  onClose,
  firstVisit,
  entryScreen = 'default',
  onReady,
}: Props) {
  const { user, applyUser } = useAuth();
  const reduceMotion = useReducedMotion();
  const { permission, capability, canDeliverReminders, ensureCanEnableReminder } =
    useEnsureReminderPermission();
  const trainingReminderHint = reminderPermissionHint(
    capability === 'opt_out' ? 'opt_out' : permission,
    canDeliverReminders,
  );
  const [phase, setPhase] = useState<'intro' | 'steps'>(firstVisit ? 'intro' : 'steps');
  const [step, setStep] = useState<NumberedStep>(0);
  const [saving, setSaving] = useState(false);
  const [draft, setDraft] = useState<WizardDraft>(() =>
    firstVisit ? emptyDraft() : draftFromProfile(user),
  );
  const [shakeNonce, setShakeNonce] = useState(0);
  const [hint, setHint] = useState<string | null>(null);
  const [fieldTip, setFieldTip] = useState<FieldTipKey | null>(null);
  const [addToRoutine, setAddToRoutine] = useState(true);
  const lastSliderValue = useRef<Partial<Record<FieldTipKey, number>>>({});
  const maxHapticOnce = useRef<Partial<Record<FieldTipKey, boolean>>>({});
  const lastHapticAt = useRef(0);
  const finalStep = step === TOTAL_STEPS - 1;
  const confetti = useLottieAsset('/assets/Confetti.json', open && finalStep);
  const customScreen = draft.mode === 'custom' && step === 0;
  const evolynMaxAll =
    customScreen &&
    isCustomControlAtMaxIntensity('exercises', draft.customCount) &&
    isCustomControlAtMaxIntensity('series', draft.customSeries) &&
    isCustomControlAtMaxIntensity('reps', draft.customReps);

  useEffect(() => {
    if (!open) return;
    const base = firstVisit ? emptyDraft() : draftFromProfile(user);
    if (entryScreen === 'custom') {
      setDraft({
        ...base,
        mode: 'custom',
        intensity: null,
        customCount: base.customCount || 6,
        customSeries: base.customSeries || 3,
        customReps: base.customReps || 12,
        customRest: base.customRest || 30,
      });
      setPhase('steps');
      setStep(0);
    } else {
      setDraft(base);
      setPhase(firstVisit ? 'intro' : 'steps');
      setStep(0);
    }
    setHint(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, entryScreen]);

  const profilePreview = toProfile(draft, user?.ab_training_profile_v2 ?? null);
  const choose = (update: Partial<WizardDraft>) => {
    void selectionHaptic();
    setHint(null);
    setDraft((current) => ({ ...current, ...update }));
  };

  const beginSliderDrag = (key: FieldTipKey) => {
    maxHapticOnce.current[key] = false;
  };

  const setCustomRange = (key: FieldTipKey, nextValue: number, update: Partial<WizardDraft>) => {
    const previous = lastSliderValue.current[key];
    if (previous !== nextValue) {
      lastSliderValue.current[key] = nextValue;
      const intensity = resolveCustomControlIntensity(key, nextValue);
      // Throttle wall-clock is intentional for haptic spacing during drag.
      // eslint-disable-next-line react-hooks/purity -- haptic throttle, not render input
      const now = Date.now();
      const throttled = now - lastHapticAt.current < 48;
      if (intensity === 'max' && !maxHapticOnce.current[key]) {
        maxHapticOnce.current[key] = true;
        lastHapticAt.current = now;
        void actionHaptic();
      } else if (!throttled) {
        lastHapticAt.current = now;
        void selectionHaptic();
      }
    }
    setHint(null);
    setDraft((current) => ({ ...current, ...update }));
  };

  const close = () => {
    if (saving) return;
    onClose?.();
  };

  const goForward = () => {
    const message = validationMessage(step, draft);
    if (message) {
      setHint(message);
      setShakeNonce((value) => value + 1);
      void errorHaptic();
      return;
    }
    setHint(null);
    setStep((current) => (current + 1) as NumberedStep);
  };

  const save = async () => {
    setSaving(true);
    try {
      const profile = toProfile(draft, user?.ab_training_profile_v2 ?? null);
      const updated = await updateAbTrainingProfileV2(profile);
      applyUser(updated);
      await successHaptic();
      let routineNote = '';
      if (addToRoutine && user?.id) {
        try {
          routineNote = ` ${describeSync(
            await syncTrainingToRoutine(user.id, {
              days: profile.training_days,
              time: draft.reminderTime,
              reminder: draft.reminderEnabled,
              minutes: estimateSessionMinutesForProfile(profile),
            }),
          )}`;
        } catch {
          routineNote = ' Não foi possível atualizar a Rotina agora.';
        }
      }
      showGameToast(`Plano de core atualizado.${routineNote}`, { variant: 'success' });
      if (onReady) onReady();
      else onClose?.();
    } catch {
      showGameToast('Não foi possível salvar seu plano.', { variant: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const celebration =
    open && finalStep && !reduceMotion && confetti != null
      ? createPortal(
          <div className="ab-plan-celebration-layer" aria-hidden>
            <LottieView data={confetti} loop={false} cover speed={0.72} />
          </div>,
          document.body,
        )
      : null;
  return (
    <>
      <Modal
        open={open}
        onClose={close}
        labelledBy="ab-plan-title"
        overlayClassName={`ab-plan-wizard-overlay${firstVisit ? ' ab-plan-wizard-overlay--setup' : ''}`}
        panelClassName="ab-plan-wizard"
        disableDismiss={saving}
        lockScroll={Boolean(firstVisit)}
        trapFocus={false}
        autoFocus={false}
      >
        {phase === 'intro' ? (
          <div className="ab-plan-intro">
            <button type="button" className="game-icon-btn ab-plan-intro__close" onClick={close} aria-label="Fechar">
              <X size={18} aria-hidden />
            </button>
            <div className="ab-plan-intro__pet" aria-hidden>
              <Broto accessory="dumbbell" size={128} animated={!reduceMotion} />
            </div>
            <h2 id="ab-plan-title">Monte seu ritmo</h2>
            <p className="ab-plan-intro__tag">Um plano que cresce com você.</p>
            <p>
              Você escolhe intensidade, dias e descanso. Depois o Evolyn usa isso para montar
              seus treinos — sem enrolação.
            </p>
            <GameButton
              className="ab-plan-intro__cta"
              onClick={() => {
                void selectionHaptic();
                setPhase('steps');
                setStep(0);
              }}
            >
              Vamos lá!
            </GameButton>
          </div>
        ) : (
          <>
            <header className="ab-plan-wizard__header">
              <div>
                <small>
                  Plano de core · {step + 1} de {TOTAL_STEPS}
                </small>
                <h2 id="ab-plan-title">{customScreen ? 'Personalizada' : TITLES[step]}</h2>
              </div>
              <button type="button" className="game-icon-btn" onClick={close} aria-label="Fechar">
                <X size={18} aria-hidden />
              </button>
            </header>
            <div
              className="ab-plan-wizard__progress"
              role="progressbar"
              aria-label="Progresso da configuração"
              aria-valuemin={1}
              aria-valuemax={TOTAL_STEPS}
              aria-valuenow={step + 1}
            >
              <span style={{ width: `${((step + 1) / TOTAL_STEPS) * 100}%` }} />
            </div>

            <div className={`ab-plan-wizard__content${shakeNonce ? ' is-shake' : ''}`} key={shakeNonce || 'steady'}>
              {step === 0 && !customScreen && (
                <div className="ab-plan-options" role="radiogroup" aria-label="Intensidade">
                  {(['leve', 'moderado', 'evolyn'] as AbTrainingIntensity[]).map((intensity) => {
                    const Icon = INTENSITY_ICONS[intensity];
                    const Ambient = INTENSITY_AMBIENT[intensity];
                    const selected = draft.mode === 'preset' && draft.intensity === intensity;
                    return (
                      <motion.button
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        key={intensity}
                        className={`ab-plan-option ab-plan-option--${intensity} ${selected ? 'is-selected' : ''}`}
                        whileTap={reduceMotion ? undefined : { scale: 0.985 }}
                        onClick={() => choose({ mode: 'preset', intensity })}
                      >
                        <span className="ab-plan-option__ambient" aria-hidden>
                          <Ambient size={72} strokeWidth={1.15} />
                          <Ambient size={44} strokeWidth={1.2} className="ab-plan-option__ambient-soft" />
                        </span>
                        <span className="ab-plan-option__icon">
                          <Icon size={22} aria-hidden />
                        </span>
                        <strong>{AB_INTENSITY_LABELS[intensity]}</strong>
                        <small>
                          {intensity === 'leve'
                            ? '4–5 exercícios, volume menor e pausas maiores.'
                            : intensity === 'moderado'
                              ? '6–7 exercícios com ritmo equilibrado.'
                              : '8–9 exercícios em um treino mais intenso.'}
                        </small>
                        {selected && <Check className="ab-plan-option__check" size={17} aria-hidden />}
                      </motion.button>
                    );
                  })}
                  <motion.button
                    type="button"
                    role="radio"
                    aria-checked={false}
                    className="ab-plan-option ab-plan-option--custom"
                    whileTap={reduceMotion ? undefined : { scale: 0.985 }}
                    onClick={() => choose({ mode: 'custom', intensity: null })}
                  >
                    <span className="ab-plan-option__ambient" aria-hidden>
                      <Cog size={72} strokeWidth={1.15} />
                      <Cog size={44} strokeWidth={1.2} className="ab-plan-option__ambient-soft" />
                    </span>
                    <span className="ab-plan-option__icon">
                      <SlidersHorizontal size={22} aria-hidden />
                    </span>
                    <strong>Personalizada</strong>
                    <small>Defina exercícios, séries e meta de repetições.</small>
                  </motion.button>
                </div>
              )}

              {customScreen && (
                <div className="ab-plan-custom-screen">
                  <button
                    type="button"
                    className="ab-plan-custom-screen__back"
                    onClick={() => choose({ mode: null, intensity: null })}
                  >
                    <ChevronLeft size={16} aria-hidden /> Voltar
                  </button>
                  {evolynMaxAll ? (
                    <p className="ab-plan-custom-screen__max-banner" role="status">
                      <Flame size={15} aria-hidden /> Evolyn MAX
                    </p>
                  ) : null}
                  {(
                    [
                      {
                        key: 'exercises' as const,
                        label: 'Exercícios por treino',
                        value: draft.customCount,
                        min: AB_CUSTOM_EXERCISE_MIN,
                        max: AB_CUSTOM_EXERCISE_MAX,
                        display: String(draft.customCount),
                      },
                      {
                        key: 'series' as const,
                        label: 'Séries por exercício',
                        value: draft.customSeries,
                        min: AB_CUSTOM_SERIES_MIN,
                        max: AB_CUSTOM_SERIES_MAX,
                        display: String(draft.customSeries),
                      },
                      {
                        key: 'reps' as const,
                        label: 'Repetições por série',
                        value: draft.customReps,
                        min: AB_CUSTOM_REPS_MIN,
                        max: AB_CUSTOM_REPS_MAX,
                        display: String(draft.customReps),
                      },
                    ] as const
                  ).map((control) => {
                    const percent = rangePercent(control.value, control.min, control.max);
                    const intensity: AbCustomControlIntensity = resolveCustomControlIntensity(
                      control.key,
                      control.value,
                    );
                    const atMax = intensity === 'max';
                    const showFlame = intensity === 'high' || intensity === 'max';
                    return (
                      <div
                        key={control.key}
                        className={`ab-plan-custom-control is-${intensity}`}
                      >
                        <div className="ab-plan-custom-control__label">
                          <span>{control.label}</span>
                          <button
                            type="button"
                            className="ab-plan-custom-control__info"
                            aria-label={`Sobre ${control.label}`}
                            onClick={() => setFieldTip(control.key)}
                          >
                            <Info size={14} aria-hidden />
                          </button>
                        </div>
                        <strong className={`ab-plan-custom-control__value is-${intensity}`}>
                          {showFlame ? <Flame size={14} aria-hidden /> : null}
                          {atMax ? 'MAX' : control.display}
                        </strong>
                        <div
                          className={`ab-plan-custom-slider is-${intensity}${reduceMotion ? ' is-static' : ''}`}
                          style={{ '--range-pct': `${percent}%` } as CSSProperties}
                        >
                          <input
                            type="range"
                            min={control.min}
                            max={control.max}
                            step={1}
                            value={control.value}
                            aria-label={control.label}
                            onPointerDown={() => beginSliderDrag(control.key)}
                            onTouchStart={() => beginSliderDrag(control.key)}
                            onChange={(event) => {
                              const nextValue = Number(event.target.value);
                              const patch =
                                control.key === 'exercises'
                                  ? { customCount: nextValue }
                                  : control.key === 'series'
                                    ? { customSeries: nextValue }
                                    : { customReps: nextValue };
                              setCustomRange(control.key, nextValue, patch);
                            }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {step === 1 && (
                <div className="ab-plan-days-step">
                  <fieldset className="ab-plan-experience">
                    <legend>Qual sua experiência com treino de core?</legend>
                    <p className="ab-plan-helper">
                      Isso ajusta a seleção de exercícios. A intensidade escolhida é uma preferência para hoje.
                    </p>
                    <div className="ab-plan-experience__options" aria-label="Experiência de treino">
                      {([
                        ['iniciante', 'Estou começando'],
                        ['intermediario', 'Já tenho prática'],
                        ['avancado', 'Tenho bastante prática'],
                      ] as const).map(([experience, label]) => (
                        <motion.button
                          type="button"
                          key={experience}
                          aria-pressed={draft.experience === experience}
                          onClick={() => choose({ experience })}
                        >
                          <span>{label}</span>
                          {draft.experience === experience && <Check size={13} aria-hidden />}
                        </motion.button>
                      ))}
                    </div>
                  </fieldset>
                  <p className="ab-plan-helper">
                    Escolha pelo menos dois dias na semana para treinar.
                  </p>
                  <div className="ab-plan-days" aria-label="Dias de treino">
                    {DAYS.map((label, day) => (
                      <motion.button
                        type="button"
                        key={day}
                        aria-pressed={draft.training_days.includes(day)}
                        whileTap={reduceMotion ? undefined : { scale: 0.92 }}
                        onClick={() =>
                          choose({
                            training_days: draft.training_days.includes(day)
                              ? draft.training_days.filter((entry) => entry !== day)
                              : [...draft.training_days, day].sort(),
                          })
                        }
                      >
                        <span>{label}</span>
                        {draft.training_days.includes(day) && <Check size={13} aria-hidden />}
                      </motion.button>
                    ))}
                  </div>
                  <p className="ab-plan-days-step__count">
                    {draft.training_days.length === 1
                      ? '1 dia selecionado'
                      : `${draft.training_days.length} dias selecionados`}
                  </p>
                  <section
                    className="ab-plan-week-organizer"
                    aria-labelledby="ab-plan-organizer-title"
                  >
                    <div className="ab-plan-week-organizer__heading">
                      <span className="ab-plan-week-organizer__icon" aria-hidden>
                        <CalendarDays size={18} />
                      </span>
                      <div>
                        <strong id="ab-plan-organizer-title">Organizar minha semana</strong>
                        <small>
                          O treino aparece como sugestão nos dias escolhidos, sem duplicar XP ou
                          progresso.
                        </small>
                      </div>
                    </div>
                    <div className="ab-plan-week-organizer__toggle">
                      <span>
                        <strong>Lembrar de treinar</strong>
                        <small>Os dias do lembrete acompanham seu plano automaticamente.</small>
                      </span>
                      <GameSwitch
                        checked={draft.reminderEnabled}
                        ariaLabel="Lembrar de treinar"
                        onCheckedChange={async (next) => {
                          if (!next) {
                            choose({ reminderEnabled: false });
                            return;
                          }
                          if (await ensureCanEnableReminder()) choose({ reminderEnabled: true });
                        }}
                      />
                    </div>
                    {draft.reminderEnabled ? (
                      <label className="ab-plan-week-organizer__time">
                        <span>Horário do lembrete</span>
                        <input
                          type="time"
                          value={draft.reminderTime}
                          onChange={(event) => choose({ reminderTime: event.target.value })}
                        />
                      </label>
                    ) : null}
                    {trainingReminderHint && draft.reminderEnabled ? (
                      <p className="ab-plan-week-organizer__hint">{trainingReminderHint}</p>
                    ) : null}
                  </section>
                </div>
              )}

              {step === 2 && (
                <div className="ab-plan-rest-step">
                  <p className="ab-plan-helper">
                    Defina o seu descanso entre as séries aqui.
                  </p>
                  <div
                    className="ab-plan-rest-options"
                    role="radiogroup"
                    aria-label="Atalhos de descanso"
                  >
                    {REST_OPTIONS.map((seconds) => {
                      const selected = (draft.rest_seconds ?? draft.customRest) === seconds;
                      return (
                        <motion.button
                          type="button"
                          role="radio"
                          aria-checked={selected}
                          key={seconds}
                          className={selected ? 'is-selected' : ''}
                          whileTap={reduceMotion ? undefined : { scale: 0.94, rotate: -1 }}
                          onClick={() => choose({ rest_seconds: seconds, customRest: seconds })}
                        >
                          <TimerReset size={20} aria-hidden />
                          <strong>{seconds}s</strong>
                          <small>
                            {seconds <= 20
                              ? 'Ritmo rápido'
                              : seconds <= 30
                                ? 'Equilibrado'
                                : seconds <= 45
                                  ? 'Recuperação maior'
                                  : 'Pausa completa'}
                          </small>
                          {selected && <Check size={16} aria-hidden />}
                        </motion.button>
                      );
                    })}
                  </div>

                  {(() => {
                    const restValue = clampCustomRest(draft.rest_seconds ?? draft.customRest);
                    const percent = rangePercent(restValue, AB_CUSTOM_REST_MIN, AB_CUSTOM_REST_MAX);
                    const intensity = resolveCustomControlIntensity('rest', restValue);
                    const atMax = intensity === 'max';
                    const showFlame = intensity === 'high' || intensity === 'max';
                    return (
                      <div className={`ab-plan-custom-control ab-plan-rest-step__fine is-${intensity}`}>
                        <div className="ab-plan-custom-control__label">
                          <span>Descanso entre séries</span>
                          <button
                            type="button"
                            className="ab-plan-custom-control__info"
                            aria-label="Sobre descanso entre séries"
                            onClick={() => setFieldTip('rest')}
                          >
                            <Info size={14} aria-hidden />
                          </button>
                        </div>
                        <strong className={`ab-plan-custom-control__value is-${intensity}`}>
                          {showFlame ? <Flame size={14} aria-hidden /> : null}
                          {atMax ? 'MAX' : `${restValue}s`}
                        </strong>
                        <div
                          className={`ab-plan-custom-slider is-${intensity}${reduceMotion ? ' is-static' : ''}`}
                          style={{ '--range-pct': `${percent}%` } as CSSProperties}
                        >
                          <input
                            type="range"
                            min={AB_CUSTOM_REST_MIN}
                            max={AB_CUSTOM_REST_MAX}
                            step={5}
                            value={restValue}
                            aria-label="Descanso entre séries"
                            onPointerDown={() => beginSliderDrag('rest')}
                            onTouchStart={() => beginSliderDrag('rest')}
                            onChange={(event) => {
                              const nextValue = Number(event.target.value);
                              setCustomRange('rest', nextValue, {
                                customRest: nextValue,
                                rest_seconds: nextValue,
                              });
                            }}
                          />
                        </div>
                        <p className="ab-plan-rest-step__fine-hint">
                          Ajuste fino de {AB_CUSTOM_REST_MIN}s a {AB_CUSTOM_REST_MAX}s. Os atalhos
                          acima atualizam este valor.
                        </p>
                      </div>
                    );
                  })()}
                </div>
              )}

              {step === 3 && (
                <motion.div
                  className="ab-plan-summary"
                  initial={reduceMotion ? false : { opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.24 }}
                >
                  <div className="ab-plan-summary__lesgo" aria-hidden>
                    <Broto accessory="dumbbell" mood="party" size={104} animated={!reduceMotion} className="broto--hop" />
                  </div>
                  <p className="ab-plan-summary__eyebrow">
                    <PartyPopper size={13} /> Tudo preparado
                  </p>
                  <h3>Seu plano está pronto.</h3>
                  <div className="ab-plan-summary__grid ab-plan-summary__grid--five">
                    <span>
                      <Flame size={16} />
                      <small>Intensidade</small>
                      <strong>
                        {draft.mode === 'custom'
                          ? 'Personalizada'
                          : AB_INTENSITY_LABELS[draft.intensity ?? 'moderado']}
                      </strong>
                    </span>
                    <span>
                      <Activity size={16} />
                      <small>Agenda</small>
                      <strong>
                        {draft.training_days.length} dias/semana
                        {draft.reminderEnabled ? ` · ${draft.reminderTime}` : ''}
                      </strong>
                    </span>
                    <span>
                      <TimerReset size={16} />
                      <small>Descanso</small>
                      <strong>{profilePreview.rest_seconds}s entre séries</strong>
                    </span>
                    <span>
                      <Gauge size={16} />
                      <small>Sessão</small>
                      <strong>
                        {exerciseCountForProfile(profilePreview)} ex. · ~
                        {estimateSessionMinutesForProfile(profilePreview)} min
                      </strong>
                    </span>
                  </div>
                  <label className="ab-plan-routine">
                    <input
                      type="checkbox"
                      checked={addToRoutine}
                      onChange={(event) => setAddToRoutine(event.target.checked)}
                    />
                    <span>
                      <strong>Adicionar à Rotina</strong>
                      <small>
                        O treino entra nos dias escolhidos. Se você já tem um bloco “Treino”, o Evolyn
                        aproveita e não duplica.
                      </small>
                    </span>
                  </label>
                  {addToRoutine ? (
                    <label className="ab-plan-routine__time">
                      <span>Horário do treino na Rotina</span>
                      <input
                        type="time"
                        value={draft.reminderTime}
                        onChange={(event) => choose({ reminderTime: event.target.value })}
                      />
                    </label>
                  ) : null}
                </motion.div>
              )}
              {hint && <p className="ab-plan-wizard__hint">{hint}</p>}
            </div>

            <footer className={`ab-plan-wizard__footer${customScreen ? ' is-custom-only' : ''}`}>
              {!customScreen && (
                <GameButton
                  variant="secondary"
                  className={
                    step === 0 && !firstVisit
                      ? 'ab-plan-wizard__back is-placeholder'
                      : 'ab-plan-wizard__back'
                  }
                  disabled={(step === 0 && !firstVisit) || saving}
                  aria-hidden={step === 0 && !firstVisit}
                  tabIndex={step === 0 && !firstVisit ? -1 : undefined}
                  onClick={() => {
                    if (step === 0 && firstVisit) {
                      setPhase('intro');
                      return;
                    }
                    setStep((current) => (current - 1) as NumberedStep);
                  }}
                >
                  <ChevronLeft size={18} aria-hidden /> Voltar
                </GameButton>
              )}
              <GameButton
                className="ab-plan-wizard__next"
                disabled={saving}
                onClick={() => (finalStep ? void save() : goForward())}
              >
                {saving ? (
                  <>
                    <LoaderCircle className="animate-spin" size={18} aria-hidden /> Preparando…
                  </>
                ) : finalStep ? (
                  <>
                    {firstVisit ? 'Começar' : 'Salvar'} <ChevronRight size={18} aria-hidden />
                  </>
                ) : (
                  <>
                    Continuar <ChevronRight size={18} aria-hidden />
                  </>
                )}
              </GameButton>
            </footer>
          </>
        )}
      </Modal>
      <Modal
        open={fieldTip != null}
        onClose={() => setFieldTip(null)}
        labelledBy="ab-plan-field-tip-title"
        panelClassName="ab-plan-field-tip"
      >
        {fieldTip ? (
          <>
            <h3 id="ab-plan-field-tip-title">{FIELD_TIPS[fieldTip].title}</h3>
            <p>{FIELD_TIPS[fieldTip].body}</p>
            <GameButton onClick={() => setFieldTip(null)}>Entendi</GameButton>
          </>
        ) : null}
      </Modal>
      {celebration}
    </>
  );
}
