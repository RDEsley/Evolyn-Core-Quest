import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  ArrowLeftRight,
  Hourglass,
  ListMusic,
  Music2,
  Pause,
  Play,
  RotateCcw,
  SkipForward,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { QuitWorkoutModal } from '@/components/player/QuitWorkoutModal';
import { PlayerPauseOverlay } from '@/components/player/PlayerPauseOverlay';
import { PreWorkoutOverview } from '@/components/player/PreWorkoutOverview';
import { WorkoutVictoryScreen } from '@/components/player/WorkoutVictoryScreen';
import { WorkoutRecoveryModal } from '@/components/player/WorkoutRecoveryModal';
import { WorkoutCompanionLayer, WorkoutScene } from '@/components/player/WorkoutScene';
import { ExerciseDemo } from '@/components/exercises/ExerciseDemo';
import { ExerciseGuideSheet } from '@/components/exercises/ExerciseGuideSheet';
import { shouldPauseWorkoutForGuide, SIDE_TRANSITION_MS } from '@shared/workout-player';
import { remainingWorkoutSeconds, workoutTimerDeadline } from '@shared/workout-timer';
import { Button } from '@/components/ui/Button';
import { ProgressRing } from '@/components/ui/ProgressRing';
import '@/styles/ev-player.css';

function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.ceil(totalSeconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
import { useApp } from '@/hooks/useApp';
import { useAuth } from '@/hooks/useAuth';
import {
  playBeep,
  playCompleteSet,
  playRestStart,
  playRestEnd,
  playSideChange,
  playTimerDone,
  playWorkoutComplete,
  setSoundSettings,
} from '@/lib/sounds';
import { useTrainingMusic } from '@/features/training-music/useTrainingMusic';
import { TrainingPlaylistSheet } from '@/features/training-music/TrainingPlaylistSheet';
import '@/features/training-music/training-playlist.css';
import { getErrorMessage } from '@/lib/api-errors';
import { queueStreakUpCelebration } from '@/lib/home-celebrations';
import { showGameToast } from '@/lib/game-toast';
import { getRecommendWorkout, saveWorkoutFeedback, updateMe } from '@/lib/api';
import { isOfflineError, queueWorkoutCompletion } from '@/lib/api/workouts';
import {
  clearWorkoutDurationSession,
  computeWorkoutElapsedSeconds,
  persistWorkoutEndedAt,
  persistWorkoutPausedMs,
  persistWorkoutStartedAt,
  readWorkoutEndedAt,
  readWorkoutPausedMs,
  readWorkoutStartedAt,
} from '@/lib/workout-duration';
import {
  formatExercisePrescription,
  resolveCosmeticos,
  type LevelUpCelebration as LevelUpData,
} from '@/types';
import type { ActiveWorkout, WorkoutQueueItem, XpBreakdown } from '@/types';
import { readWorkoutOrLegacy, webWorkoutSessionStorage } from '@/lib/workout-session-storage';
import { keepScreenAwake } from '@/lib/platform/screen-awake';
import { actionHaptic } from '@/lib/platform/native-runtime';
import { useExerciseMediaPreload } from '@/hooks/useExerciseMediaPreload';
import {
  AB_INTENSITY_LABELS,
  isCustomAbTrainingProfile,
} from '@shared/ab-training-profile';

const REST_ADJUST_STEP_SEC = 5;

type Phase = 'ready' | 'working' | 'side_transition' | 'resting' | 'done';

function sideInstruction(item: WorkoutQueueItem | undefined, sideIndex: 0 | 1): string | null {
  if (!item || item.laterality !== 'per_side') return null;
  return sideIndex === 0 ? 'Lado esquerdo' : 'Lado direito';
}

export function PlayerPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { saveWorkout, exercises, ensureExercises } = useApp();
  const { user: authUser } = useAuth();
  const [initialSnapshot] = useState(() => readWorkoutOrLegacy(authUser?.id));
  const resumeRequested = Boolean(
    (location.state as { resumingWorkout?: boolean } | null)?.resumingWorkout,
  );
  const isRecoveryStart = Boolean(initialSnapshot?.startedAt && !resumeRequested);
  const [workout] = useState<ActiveWorkout | null>(initialSnapshot?.workout ?? null);
  const [exerciseIndex, setExerciseIndex] = useState(initialSnapshot?.exerciseIndex ?? 0);
  const [setIndex, setSetIndex] = useState(initialSnapshot?.setIndex ?? 0);
  const seriesIndex = setIndex;
  const setSeriesIndex = setSetIndex;
  const [sideIndex, setSideIndex] = useState<0 | 1>(initialSnapshot?.sideIndex ?? 0);
  const [phase, setPhase] = useState<Phase>((initialSnapshot?.phase as Phase) ?? 'ready');
  const [completedSeries, setCompletedSeries] = useState<string[]>(() =>
    initialSnapshot?.completedSeries ??
    (initialSnapshot?.phase === 'done'
      ? (initialSnapshot.workout?.queue ?? []).flatMap((item, exercise) =>
          Array.from({ length: item.series }, (_, set) => `${exercise}:${set}`),
        )
      : []),
  );
  const [secondsLeft, setSecondsLeft] = useState(() =>
    initialSnapshot?.timerEndsAt && !initialSnapshot.paused
      ? remainingWorkoutSeconds(initialSnapshot.timerEndsAt)
      : (initialSnapshot?.secondsLeft ?? 0),
  );
  const [restTotalSec, setRestTotalSec] = useState(
    initialSnapshot?.phase === 'resting'
      ? (initialSnapshot.timerTotalSeconds ?? initialSnapshot.secondsLeft)
      : 0,
  );
  // Pause congela o timer na recovery, mas a overlay só monta depois do gate
  // `pauseUiReady` — evita flash de 1 frame no cold start / overview.
  const [paused, setPaused] = useState(isRecoveryStart || (initialSnapshot?.paused ?? false));
  const [recoveringWorkout, setRecoveringWorkout] = useState(isRecoveryStart);
  const [showOverview, setShowOverview] = useState(
    () =>
      Boolean(initialSnapshot?.workout) &&
      !isRecoveryStart &&
      !resumeRequested &&
      !(initialSnapshot?.startedAt),
  );
  /** Overlay de pause só após sessão viva (working/resting) — nunca no prestart. */
  const [pauseUiReady, setPauseUiReady] = useState(
    () => Boolean(resumeRequested && initialSnapshot?.paused && initialSnapshot.startedAt),
  );
  const [saving, setSaving] = useState(false);
  const [xpGained, setXpGained] = useState(0);
  const [leavesGained, setLeavesGained] = useState(0);
  const [workoutDurationSeconds, setWorkoutDurationSeconds] = useState(0);
  const [xpBreakdown, setXpBreakdown] = useState<XpBreakdown | null>(null);
  const [levelUpCelebration, setLevelUpCelebration] = useState<LevelUpData | null>(null);
  const [firstWorkoutToday, setFirstWorkoutToday] = useState(true);
  const [showQuitModal, setShowQuitModal] = useState(false);
  const [showExerciseGuide, setShowExerciseGuide] = useState(false);
  const [showMusicSheet, setShowMusicSheet] = useState(false);
  const [showRodadaModal, setShowRodadaModal] = useState(false);
  const [rodadaBusy, setRodadaBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [queuedOffline, setQueuedOffline] = useState(false);
  const [workoutHistoryId, setWorkoutHistoryId] = useState<string | null>(null);
  const [muted, setMuted] = useState(() => !(authUser?.preferencias?.som_habilitado ?? true));
  const [countdownEnabled, setCountdownEnabled] = useState(
    () => authUser?.preferencias?.contagem_regressiva_habilitada ?? true,
  );
  const trainingMusicActive =
    Boolean(workout) && !showOverview && phase !== 'done' && !recoveringWorkout;
  const musicVolume = authUser?.preferencias?.music_volume ?? authUser?.preferencias?.sfx_volume ?? 0.7;
  const trainingMusic = useTrainingMusic(
    trainingMusicActive,
    musicVolume,
    !muted,
  );
  /** 3, 2, 1 antes de um exercício de tempo começar; null = sem contagem rolando. */
  const [countdownValue, setCountdownValue] = useState<number | null>(null);
  const mutedRef = useRef(muted);
  const countdownEnabledRef = useRef(countdownEnabled);
  const equippedEffectId = resolveCosmeticos(authUser?.cosmeticos).efeito_equipado;
  const prefsRef = useRef(authUser?.preferencias);
  const startTimeRef = useRef(initialSnapshot?.startedAt ?? 0);
  const endTimeRef = useRef(0);
  const timerEndsAtRef = useRef<number | null>(
    initialSnapshot?.paused
      ? null
      : (initialSnapshot?.timerEndsAt ??
          (initialSnapshot && initialSnapshot.secondsLeft > 0
            ? initialSnapshot.updatedAt + initialSnapshot.secondsLeft * 1000
            : null)),
  );
  const pausedMsRef = useRef(initialSnapshot?.pausedMs ?? 0);
  const [recoveredOfflineMs] = useState(() =>
    isRecoveryStart && initialSnapshot ? Math.max(0, Date.now() - initialSnapshot.updatedAt) : 0,
  );
  const recoveredOfflineMsRef = useRef(recoveredOfflineMs);
  const pauseStartedRef = useRef<number | null>(null);
  const sessionStartedRef = useRef(false);
  const tickHandledRef = useRef(false);
  const sideTransitionSfxRef = useRef(false);
  const sideTransitionRemainRef = useRef(SIDE_TRANSITION_MS);
  const sessionIdRef = useRef(initialSnapshot?.sessionId ?? crypto.randomUUID());
  const reduceMotion = useReducedMotion();
  const [sideTransitionLeftMs, setSideTransitionLeftMs] = useState(SIDE_TRANSITION_MS);

  useEffect(() => {
    mutedRef.current = muted;
    prefsRef.current = authUser?.preferencias;
    setSoundSettings(!muted, authUser?.preferencias?.sfx_volume ?? 0.7, {
      click: authUser?.preferencias?.click_volume,
      music: authUser?.preferencias?.music_volume,
      notification: authUser?.preferencias?.notification_volume,
    });
  }, [muted, authUser?.preferencias]);

  useEffect(() => {
    countdownEnabledRef.current = countdownEnabled;
  }, [countdownEnabled]);

  useEffect(() => keepScreenAwake(), []);

  useEffect(() => {
    // A classe permite que os modais mantenham seu próprio lock sem sobrescrever estilos.
    document.documentElement.classList.add('workout-player-open');
    document.body.classList.add('workout-player-open');
    return () => {
      document.documentElement.classList.remove('workout-player-open');
      document.body.classList.remove('workout-player-open');
    };
  }, []);

  useEffect(() => {
    if (workout && exercises.length === 0) void ensureExercises();
  }, [ensureExercises, exercises.length, workout]);

  useEffect(() => {
    return () => {
      const prefs = prefsRef.current;
      if (!prefs) return;
      void updateMe({
        preferencias: {
          som_habilitado: !mutedRef.current,
          contagem_regressiva_habilitada: countdownEnabledRef.current,
        },
      });
    };
  }, []);

  useEffect(() => {
    if (!workout) return;

    const storedStart = readWorkoutStartedAt() || initialSnapshot?.startedAt || 0;
    if (storedStart) {
      startTimeRef.current = storedStart;
      sessionStartedRef.current = true;
    }

    pausedMsRef.current = readWorkoutPausedMs() || initialSnapshot?.pausedMs || 0;
    const storedEnd = readWorkoutEndedAt();
    if (storedEnd) {
      endTimeRef.current = storedEnd;
    }
  }, [workout, initialSnapshot]);

  useEffect(() => {
    if (!workout || !authUser?.id || phase === 'done') return;
    webWorkoutSessionStorage.write({
      version: 3,
      ownerUserId: authUser.id,
      sessionId: sessionIdRef.current,
      workout,
      exerciseIndex,
      setIndex,
      sideIndex,
      phase,
      completedSeries,
      secondsLeft,
      timerTotalSeconds: phase === 'resting' ? restTotalSec : undefined,
      timerEndsAt: timerEndsAtRef.current,
      paused,
      startedAt: startTimeRef.current,
      pausedMs: pausedMsRef.current,
      updatedAt: Date.now(),
    });
  }, [
    authUser?.id,
    workout,
    exerciseIndex,
    setIndex,
    sideIndex,
    phase,
    completedSeries,
    secondsLeft,
    restTotalSec,
    paused,
  ]);

  useEffect(() => {
    if (!workout) {
      navigate('/treino', { replace: true });
    }
  }, [workout, navigate]);

  const current: WorkoutQueueItem | undefined = workout?.queue[exerciseIndex];
  const nextExercise = workout?.queue[exerciseIndex + 1];
  useExerciseMediaPreload(current?.slug, nextExercise?.slug);
  const currentExerciseDefinition = current
    ? exercises.find((exercise) => exercise.slug === current.slug)
    : undefined;
  const totalSeries = current?.series ?? 3;
  const currentSideInstruction = sideInstruction(current, sideIndex);

  const continueAfterSideTransition = useCallback(() => {
    sideTransitionSfxRef.current = false;
    sideTransitionRemainRef.current = SIDE_TRANSITION_MS;
    setSideTransitionLeftMs(SIDE_TRANSITION_MS);
    setSideIndex(1);
    setPhase('ready');
    setSecondsLeft(0);
    setPaused(false);
  }, []);

  // Troca de lado: SFX do pack + overlay ~3s (sem TTS). Pausa congela o tempo restante.
  useEffect(() => {
    if (phase !== 'side_transition') {
      sideTransitionSfxRef.current = false;
      return;
    }

    if (!sideTransitionSfxRef.current) {
      sideTransitionSfxRef.current = true;
      sideTransitionRemainRef.current = SIDE_TRANSITION_MS;
      setSideTransitionLeftMs(SIDE_TRANSITION_MS);
      playSideChange();
    }

    if (paused) return undefined;

    const startedAt = Date.now();
    const budget = sideTransitionRemainRef.current;

    const tick = () => {
      const left = Math.max(0, budget - (Date.now() - startedAt));
      setSideTransitionLeftMs(left);
      if (left <= 0) {
        continueAfterSideTransition();
      }
    };

    tick();
    const id = window.setInterval(tick, 80);
    return () => {
      window.clearInterval(id);
      const elapsed = Date.now() - startedAt;
      sideTransitionRemainRef.current = Math.max(0, budget - elapsed);
    };
  }, [phase, paused, continueAfterSideTransition]);

  const getTargetSeconds = useCallback(() => {
    if (!current) return 30;
    if (current.modo === 'reps') return 0;
    return current.tempo_seg ?? current.tempo_recomendado ?? 30;
  }, [current]);

  const getTargetReps = useCallback(() => {
    if (!current) return 12;
    return current.repeticoes ?? 12;
  }, [current]);

  const getRestSeconds = useCallback(() => {
    if (!current) return 30;
    return current.descanso_seg ?? workout?.config.descanso_padrao_seg ?? 30;
  }, [current, workout]);

  const startRest = useCallback((restSec: number) => {
    setRestTotalSec(restSec);
    setSecondsLeft(restSec);
    timerEndsAtRef.current = workoutTimerDeadline(restSec);
    setPhase('resting');
    setPaused(false);
    playRestStart();
  }, []);

  const advanceAfterSeries = useCallback(() => {
    if (!workout || !current) return;

    playCompleteSet();

    if (current.laterality === 'per_side' && sideIndex === 0) {
      timerEndsAtRef.current = null;
      sideTransitionSfxRef.current = false;
      sideTransitionRemainRef.current = SIDE_TRANSITION_MS;
      setSideTransitionLeftMs(SIDE_TRANSITION_MS);
      setPhase('side_transition');
      setSecondsLeft(0);
      setPaused(false);
      return;
    }

    const completedKey = `${exerciseIndex}:${seriesIndex}`;
    setCompletedSeries((items) =>
      items.includes(completedKey) ? items : [...items, completedKey],
    );

    if (seriesIndex + 1 < totalSeries) {
      setSetIndex((s) => s + 1);
      setSideIndex(0);
      startRest(getRestSeconds());
      return;
    }

    if (exerciseIndex + 1 < workout.queue.length) {
      setExerciseIndex((i) => i + 1);
      setSetIndex(0);
      setSideIndex(0);
      startRest(getRestSeconds());
      return;
    }

    endTimeRef.current = persistWorkoutEndedAt();
    timerEndsAtRef.current = null;
    playWorkoutComplete();
    // Atividades anexadas, quando existirem, são oferecidas após a conclusão.
    setPhase('done');
  }, [
    workout,
    current,
    sideIndex,
    seriesIndex,
    totalSeries,
    exerciseIndex,
    getRestSeconds,
    startRest,
  ]);

  const runsCountdown = phase === 'resting' || (phase === 'working' && current?.modo === 'tempo');

  useEffect(() => {
    if (!workout || paused || !runsCountdown) return;

    if (!timerEndsAtRef.current) {
      timerEndsAtRef.current = workoutTimerDeadline(secondsLeft);
    }
    const tick = () => {
      const next = remainingWorkoutSeconds(timerEndsAtRef.current ?? 0);
      setSecondsLeft((previous) => {
        if (phase === 'resting' && next < previous && next > 0 && next <= 5) {
          playBeep(520, 0.05);
        }
        return next;
      });
    };
    tick();
    const timer = window.setInterval(tick, 250);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') tick();
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [workout, paused, runsCountdown, phase, secondsLeft]);

  useEffect(() => {
    if (secondsLeft !== 0) {
      tickHandledRef.current = false;
      return;
    }
    if (!workout || paused || tickHandledRef.current) return;

    if (phase === 'resting') {
      tickHandledRef.current = true;
      timerEndsAtRef.current = null;
      playRestEnd();
      setPhase('ready');
      setSecondsLeft(0);
      setRestTotalSec(0);
      return;
    }

    if (phase === 'working' && current?.modo === 'tempo') {
      tickHandledRef.current = true;
      timerEndsAtRef.current = null;
      playTimerDone();
      advanceAfterSeries();
    }
  }, [secondsLeft, workout, paused, phase, current?.modo, advanceAfterSeries]);

  const markSessionStarted = () => {
    if (!sessionStartedRef.current) {
      startTimeRef.current = persistWorkoutStartedAt();
      sessionStartedRef.current = true;
    }
  };

  const startSeries = () => {
    if (current?.modo === 'reps') {
      markSessionStarted();
      setPaused(false);
      setPhase('working');
      return;
    }
    if (countdownEnabled) {
      setCountdownValue(3);
      return;
    }
    markSessionStarted();
    setPaused(false);
    setSecondsLeft(getTargetSeconds());
    timerEndsAtRef.current = workoutTimerDeadline(getTargetSeconds());
    setPhase('working');
  };

  // Contagem 3-2-1 antes de um exercício de tempo — só depois dela o
  // cronômetro real da série começa a valer.
  useEffect(() => {
    if (countdownValue === null) return;
    if (countdownValue === 0) {
      setCountdownValue(null);
      markSessionStarted();
      setPaused(false);
      setSecondsLeft(getTargetSeconds());
      timerEndsAtRef.current = workoutTimerDeadline(getTargetSeconds());
      setPhase('working');
      return;
    }
    playBeep(660, 0.08);
    const id = window.setTimeout(() => setCountdownValue((v) => (v === null ? null : v - 1)), 800);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- só reage ao próprio tick; markSessionStarted/getTargetSeconds são estáveis o bastante pro efeito
  }, [countdownValue]);

  const completeSeries = () => {
    if (phase !== 'working') return;
    advanceAfterSeries();
  };

  const resetForNavigation = () => {
    if (pauseStartedRef.current) {
      pausedMsRef.current += Date.now() - pauseStartedRef.current;
      pauseStartedRef.current = null;
      persistWorkoutPausedMs(pausedMsRef.current);
    }

    tickHandledRef.current = false;
    setPhase('ready');
    setSecondsLeft(0);
    setRestTotalSec(0);
    setPaused(false);
    setCountdownValue(null);
    timerEndsAtRef.current = null;
  };

  const goBackOneStep = () => {
    if (!workout || (exerciseIndex === 0 && seriesIndex === 0 && sideIndex === 0)) return;
    resetForNavigation();

    if (sideIndex === 1) {
      setSideIndex(0);
      return;
    }

    if (seriesIndex > 0) {
      setSeriesIndex((index) => Math.max(index - 1, 0));
      return;
    }

    const previousIndex = Math.max(exerciseIndex - 1, 0);
    const previousSeries = Math.max((workout.queue[previousIndex]?.series ?? 1) - 1, 0);
    setExerciseIndex(previousIndex);
    setSeriesIndex(previousSeries);
    setSideIndex(workout.queue[previousIndex]?.laterality === 'per_side' ? 1 : 0);
  };

  const goToNextExercise = () => {
    if (!workout || !current) return;
    resetForNavigation();
    if (exerciseIndex + 1 < workout.queue.length) {
      setExerciseIndex((index) => index + 1);
      setSeriesIndex(0);
      setSideIndex(0);
      return;
    }
    endTimeRef.current = persistWorkoutEndedAt();
    playWorkoutComplete();
    setPhase('done');
  };

  const skipRest = () => {
    if (phase !== 'resting') return;
    tickHandledRef.current = true;
    timerEndsAtRef.current = null;
    setPhase('ready');
    setSecondsLeft(0);
    setRestTotalSec(0);
    setPaused(false);
  };

  const adjustRestSeconds = (delta: number) => {
    setSecondsLeft((currentLeft) => {
      const elapsed = Math.max(0, restTotalSec - currentLeft);
      const nextLeft = Math.max(0, currentLeft + delta);
      setRestTotalSec(Math.max(1, elapsed + nextLeft));
      timerEndsAtRef.current = workoutTimerDeadline(nextLeft);
      return nextLeft;
    });
    void actionHaptic();
  };

  /** Reinicia o cronômetro da fase atual (exercício de tempo ou descanso) do zero. */
  const resetTimer = () => {
    if (phase === 'resting') {
      tickHandledRef.current = false;
      setSecondsLeft(restTotalSec);
      timerEndsAtRef.current = workoutTimerDeadline(restTotalSec);
      setPaused(false);
      return;
    }
    if (phase === 'working' && current?.modo === 'tempo') {
      tickHandledRef.current = false;
      setSecondsLeft(getTargetSeconds());
      timerEndsAtRef.current = workoutTimerDeadline(getTargetSeconds());
      setPaused(false);
    }
  };

  const togglePause = () => {
    if (phase === 'ready' || phase === 'done') return;
    setPaused((value) => {
      const next = !value;
      if (next) {
        if (runsCountdown && timerEndsAtRef.current) {
          setSecondsLeft(remainingWorkoutSeconds(timerEndsAtRef.current));
          timerEndsAtRef.current = null;
        }
        pauseStartedRef.current = Date.now();
        setPauseUiReady(true);
      } else if (pauseStartedRef.current) {
        pausedMsRef.current += Date.now() - pauseStartedRef.current;
        pauseStartedRef.current = null;
        persistWorkoutPausedMs(pausedMsRef.current);
        if (runsCountdown) timerEndsAtRef.current = workoutTimerDeadline(secondsLeft);
      }
      return next;
    });
  };

  const openExerciseGuide = () => {
    const shouldPause = current && shouldPauseWorkoutForGuide(phase, current.modo, paused);
    if (shouldPause) {
      pauseStartedRef.current = Date.now();
      setPaused(true);
      setPauseUiReady(true);
    }
    setShowExerciseGuide(true);
  };

  const quitWorkout = () => {
    webWorkoutSessionStorage.clear();
    clearWorkoutDurationSession();
    navigate('/treino', { replace: true });
  };

  const resumeRecoveredWorkout = () => {
    if (recoveredOfflineMsRef.current > 0) {
      pausedMsRef.current += recoveredOfflineMsRef.current;
      persistWorkoutPausedMs(pausedMsRef.current);
      recoveredOfflineMsRef.current = 0;
    }
    setRecoveringWorkout(false);
    setPaused(false);
    setPauseUiReady(false);
    setShowOverview(false);
    void actionHaptic();
  };

  /** Atalho administrativo usado para validar a conclusão do treino. */
  const skipAllForTests = () => {
    setCompletedSeries(
      workout?.queue.flatMap((item, exercise) =>
        Array.from({ length: item.series }, (_, set) => `${exercise}:${set}`),
      ) ?? [],
    );
    endTimeRef.current = Date.now();
    persistWorkoutEndedAt(endTimeRef.current);
    playWorkoutComplete();
    setPhase('done');
  };

  const handleFinish = async () => {
    if (!workout || saving || saved) return;
    setSaving(true);
    try {
      const duration = computeWorkoutElapsedSeconds({
        workout,
        startedAt: startTimeRef.current || readWorkoutStartedAt(),
        endedAt: endTimeRef.current || readWorkoutEndedAt(),
        pausedMs: pausedMsRef.current,
        pauseStartedAt: pauseStartedRef.current,
      });
      setWorkoutDurationSeconds(Math.max(duration, 1));
      const performedExercises = workout.queue.flatMap((item, index) => {
        const completedSets = completedSeries.filter((key) => key.startsWith(`${index}:`)).length;
        if (completedSets === 0) return [];
        return [{
          exercicio_id: item.exercicio_id ?? '',
          slug: item.slug,
          nome: item.nome,
          duracao_segundos:
            item.modo === 'tempo'
              ? (item.tempo_seg ?? item.tempo_recomendado)
              : (item.repeticoes ?? 12) * 3,
          musculo_principal: item.musculo_principal,
          series: completedSets,
          repeticoes_prescritas: item.modo === 'reps' ? item.repeticoes : undefined,
          repeticoes_realizadas: item.modo === 'reps' ? item.repeticoes : undefined,
          modo: item.modo,
          descanso_seg: item.descanso_seg,
        }];
      });
      if (!performedExercises.length) {
        showGameToast('Conclua ao menos uma série para registrar o treino.', { variant: 'warn' });
        return;
      }
      const payload = {
        completion_id: sessionIdRef.current,
        treino_nome: workout.treino_nome,
        treino_tipo: workout.treino_tipo,
        plano_dia_indice: workout.plano_dia_indice,
        exercicios: performedExercises,
        duracao_total_segundos: Math.max(duration, 1),
        concluido_em: new Date(endTimeRef.current || Date.now()).toISOString(),
      };
      let result: Awaited<ReturnType<typeof saveWorkout>>;
      try {
        result = await saveWorkout(payload);
      } catch (error) {
        if (!isOfflineError(error)) throw error;
        // Sem internet: guarda o treino na fila e mostra a vitória; o XP chega ao reconectar.
        await queueWorkoutCompletion(payload);
        setQueuedOffline(true);
        setFirstWorkoutToday(false);
        webWorkoutSessionStorage.clear();
        clearWorkoutDurationSession();
        setSaved(true);
        return;
      }
      setXpGained(result.xp_ganho ?? 0);
      setWorkoutHistoryId(result.history_id);
      setLeavesGained(result.abdoria_ganha ?? 0);
      setXpBreakdown(result.xp_breakdown ?? null);
      setFirstWorkoutToday(result.first_workout_today ?? true);
      if (result.streak_celebration) {
        queueStreakUpCelebration(result.streak_celebration, authUser?.id);
      }
      if (result.level_up) {
        setLevelUpCelebration(result.level_up);
        // O overlay global celebra o nível; o resumo mantém apenas o aviso compacto.
        window.dispatchEvent(
          new CustomEvent('abdoria:level-up', { detail: result.level_up }),
        );
      }
      webWorkoutSessionStorage.clear();
      clearWorkoutDurationSession();
      setSaved(true);
      if (result.rodada_completa) {
        setShowRodadaModal(true);
      }
    } catch (err) {
      showGameToast(getErrorMessage(err, 'Não foi possível salvar seu treino. Tente novamente.'), {
        variant: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  const finishTriggeredRef = useRef(false);
  useEffect(() => {
    // Salva o treino assim que os exercícios terminam — sem esperar o
    // usuário tocar em nada, mantendo a conclusão imediata e previsível.
    if (phase === 'done' && !finishTriggeredRef.current) {
      finishTriggeredRef.current = true;
      void handleFinish();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- só na transição de fase, handleFinish já se protege com `saving`/`saved`
  }, [phase]);

  const continueAfterWorkout = () => {
    navigate('/');
  };

  const handleWorkoutFeedback = async (
    effort: 'easy' | 'adequate' | 'difficult' | null,
    painReported: boolean,
  ): Promise<boolean> => {
    if (!workoutHistoryId) return false;
    try {
      await saveWorkoutFeedback({
        workout_history_id: workoutHistoryId,
        effort,
        pain_reported: painReported,
      });
      showGameToast('Feedback registrado.', { variant: 'success' });
      return true;
    } catch (error) {
      showGameToast(getErrorMessage(error, 'Não foi possível registrar o feedback.'), {
        variant: 'error',
      });
      return false;
    }
  };

  const handleRodadaManter = () => {
    setShowRodadaModal(false);
  };

  const handleRodadaTrocar = async () => {
    setRodadaBusy(true);
    try {
      const treino = await getRecommendWorkout({
        shuffle: true,
        excludePresetId: workout?.preset_id ?? null,
      });
      setShowRodadaModal(false);
      navigate(`/treino?preset=${treino.preset_id}`);
    } catch {
      setShowRodadaModal(false);
      navigate('/treino');
    } finally {
      setRodadaBusy(false);
    }
  };

  if (!workout || !current) return null;

  if (showOverview) {
    const profile = authUser?.ab_training_profile_v2;
    const intensityLabel = profile
      ? isCustomAbTrainingProfile(profile)
        ? 'Personalizado'
        : AB_INTENSITY_LABELS[profile.intensity]
      : null;
    return (
      <PreWorkoutOverview
        workout={workout}
        intensityLabel={intensityLabel}
        soundEnabled={!muted}
        musicVolume={musicVolume}
        onStart={() => {
          setShowOverview(false);
          setPaused(false);
          setPauseUiReady(false);
          void actionHaptic();
        }}
        onBack={quitWorkout}
      />
    );
  }

  if (phase === 'done') {
    return (
      <WorkoutVictoryScreen
        workoutName={workout.treino_nome}
        durationSeconds={workoutDurationSeconds}
        exerciseCount={workout.queue.length}
        setCount={workout.queue.reduce((total, item) => total + item.series, 0)}
        performedExerciseCount={new Set(completedSeries.map((key) => key.split(':')[0])).size}
        performedSetCount={completedSeries.length}
        onFeedback={handleWorkoutFeedback}
        xpGained={xpGained}
        abdoriaGained={leavesGained}
        xpBreakdown={xpBreakdown}
        levelUpCelebration={levelUpCelebration}
        equippedEffectId={equippedEffectId}
        saving={saving}
        saved={saved}
        firstWorkoutToday={firstWorkoutToday}
        footnote={queuedOffline ? 'Sem internet agora: o treino foi guardado e conta, com o XP, assim que a conexão voltar.' : undefined}
        onFinish={() => void handleFinish()}
        onContinue={continueAfterWorkout}
        showRodadaModal={showRodadaModal}
        rodadaBusy={rodadaBusy}
        onRodadaKeep={handleRodadaManter}
        onRodadaSwap={() => void handleRodadaTrocar()}
      />
    );
  }

  const targetReps = getTargetReps();
  const targetSeconds = getTargetSeconds();
  const prescription = formatExercisePrescription(current);
  const currentName = current.nome;
  // During rest the indices already point to the next step, whether that is
  // another set of this exercise or the first set of the next exercise.
  const nextSeriesLabel = `${currentName} · série ${seriesIndex + 1}`;

  const progressPct =
    phase === 'working' && current.modo === 'tempo' && targetSeconds > 0
      ? ((targetSeconds - secondsLeft) / targetSeconds) * 100
      : phase === 'working' && current.modo === 'reps'
        ? ((seriesIndex + 1) / totalSeries) * 100
        : phase === 'resting' && restTotalSec > 0
          ? Math.min(100, Math.max(0, ((restTotalSec - secondsLeft) / restTotalSec) * 100))
          : 0;

  const canTogglePause =
    phase === 'resting' ||
    phase === 'side_transition' ||
    (phase === 'working' && current.modo === 'tempo');

  const statusText =
    phase === 'ready'
      ? current.modo === 'reps'
        ? `Faça ${targetReps} repetições quando iniciar a série ${seriesIndex + 1}.`
        : `Segure por ${targetSeconds}s na série ${seriesIndex + 1}.`
      : phase === 'working'
        ? current.modo === 'reps'
          ? `Meta: ${targetReps} repetições · toque em "Série concluída" ao terminar.`
          : `Segure a posição · o tempo conta sozinho.`
        : null;

  const ringValue = Math.max(0, Math.min(1, progressPct / 100));
  const ringTone = phase === 'resting' ? 'rotina' : 'treino';
  const centerMain =
    phase === 'resting' || (phase === 'working' && current.modo === 'tempo')
      ? formatClock(secondsLeft)
      : current.modo === 'reps'
        ? String(targetReps)
        : formatClock(targetSeconds);
  const centerSub =
    phase === 'resting'
      ? 'descanso'
      : current.modo === 'reps'
        ? 'repetições'
        : phase === 'working'
          ? 'restantes'
          : 'segundos';
  const canStepBack = exerciseIndex > 0 || seriesIndex > 0 || sideIndex > 0;

  return (
    <WorkoutScene companion={<WorkoutCompanionLayer />}>
      <div className={`ev ev-bg game-app player1 player1--${phase}${paused ? ' is-paused' : ''} fixed inset-0 z-50`} data-tone={ringTone}>
        <header className="player1__top">
          <button type="button" className="player1__icon" onClick={() => setShowQuitModal(true)} aria-label="Desistir do treino">
            <X size={20} strokeWidth={2.6} />
          </button>
          <span className="player1__spacer" />
          {authUser?.role === 'admin' ? (
            <button type="button" className="player1__icon player1__icon--text" onClick={skipAllForTests} title="Pular para o fim (só admins)">
              SKIP
            </button>
          ) : null}
          <button
            type="button"
            className={`player1__icon${countdownEnabled ? ' is-on' : ''}`}
            onClick={() => {
              setCountdownEnabled((v) => !v);
              void actionHaptic();
            }}
            aria-pressed={countdownEnabled}
            aria-label={countdownEnabled ? 'Desativar contagem regressiva antes dos exercícios' : 'Ativar contagem regressiva antes dos exercícios'}
          >
            <Hourglass size={18} />
          </button>
          <button
            type="button"
            className={`player1__icon${!muted ? ' is-on' : ''}`}
            onClick={() => {
              const next = !muted;
              setMuted(next);
              setSoundSettings(!next, authUser?.preferencias?.sfx_volume ?? 0.7, {
                click: authUser?.preferencias?.click_volume,
                music: authUser?.preferencias?.music_volume,
                notification: authUser?.preferencias?.notification_volume,
              });
            }}
            aria-pressed={!muted}
            aria-label={muted ? 'Ativar sons' : 'Silenciar sons'}
          >
            {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
          </button>
          <button
            type="button"
            className={`player1__icon${trainingMusic.playing ? ' is-on' : ''}`}
            onClick={() => {
              trainingMusic.togglePlayback();
              void actionHaptic();
            }}
            disabled={!trainingMusic.available || muted || musicVolume <= 0}
            aria-pressed={trainingMusic.playing}
            aria-label={trainingMusic.playing ? 'Pausar música do treino' : trainingMusic.muted ? 'Tocar música do treino' : 'Retomar música do treino'}
          >
            {trainingMusic.playing ? <Pause size={17} fill="currentColor" /> : <Music2 size={18} />}
          </button>
          <button type="button" className="player1__icon" onClick={() => setShowMusicSheet(true)} aria-label="Abrir playlist completa">
            <ListMusic size={18} />
          </button>
        </header>

        <section className="player1__stage">
          <div
            className="player1__segments"
            role="progressbar"
            aria-valuenow={exerciseIndex + 1}
            aria-valuemin={1}
            aria-valuemax={workout.queue.length}
            aria-label={`Exercício ${exerciseIndex + 1} de ${workout.queue.length}`}
          >
            {workout.queue.map((item, i) => (
              <i key={`${item.slug}-${i}`} className={i < exerciseIndex ? 'is-done' : i === exerciseIndex ? 'is-current' : ''}>
                {i === exerciseIndex ? <b style={{ width: `${(seriesIndex / Math.max(1, totalSeries)) * 100}%` }} /> : null}
              </i>
            ))}
          </div>
          <AnimatePresence mode="wait">
            <motion.div
              key={`${current.slug}-${exerciseIndex}`}
              initial={reduceMotion ? false : { opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: reduceMotion ? 0 : 0.22 }}
              className="player1__media"
            >
              <ExerciseDemo name={currentName} slug={current.slug} className="player1__demo" decorative loading="eager" />
            </motion.div>
          </AnimatePresence>
          {currentExerciseDefinition ? (
            <button type="button" className="ev-chip ev-chip--plain player1__help" onClick={openExerciseGuide} aria-label={`Como fazer ${currentName}`}>
              <CircleHelp size={14} aria-hidden /> Como fazer
            </button>
          ) : null}
          {phase === 'side_transition' ? (
            <div className="player1__overlay" role="status" aria-live="polite">
              <ArrowLeftRight size={34} strokeWidth={2.4} aria-hidden />
              <strong>Troque de lado</strong>
              <span>Prepare-se para o lado direito</span>
              <em>{Math.max(1, Math.ceil(sideTransitionLeftMs / 1000))}</em>
            </div>
          ) : null}
          {countdownValue !== null && countdownValue > 0 ? (
            <div className="player1__overlay player1__overlay--count" role="status" aria-live="assertive">
              <AnimatePresence mode="wait">
                <motion.em
                  key={countdownValue}
                  initial={reduceMotion ? false : { scale: 0.6, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={reduceMotion ? undefined : { scale: 1.3, opacity: 0 }}
                  transition={{ duration: reduceMotion ? 0 : 0.22 }}
                >
                  {countdownValue}
                </motion.em>
              </AnimatePresence>
              <span>Prepare-se...</span>
            </div>
          ) : null}
        </section>

        <section className="player1__info">
          <p className="ev-eyebrow">
            {phase === 'resting' ? 'A seguir' : `Exercício ${exerciseIndex + 1} de ${workout.queue.length}`} · Série {seriesIndex + 1} de {totalSeries}
            {currentSideInstruction ? ` · ${currentSideInstruction}` : ''}
          </p>
          <h1 className="player1__name">{currentName}</h1>
          <p className="player1__status">
            {phase === 'resting' ? `Prepare-se para ${nextSeriesLabel}` : paused && canTogglePause ? 'Pausado' : (statusText ?? prescription)}
          </p>
        </section>

        <section className="player1__metric">
          {phase === 'resting' ? (
            <button type="button" className="player1__adjust" aria-label={`Menos ${REST_ADJUST_STEP_SEC} segundos`} onClick={() => adjustRestSeconds(-REST_ADJUST_STEP_SEC)}>
              −{REST_ADJUST_STEP_SEC}
            </button>
          ) : null}
          <button
            type="button"
            className="player1__ring"
            onClick={phase === 'ready' ? startSeries : canTogglePause ? togglePause : undefined}
            disabled={!(phase === 'ready' || canTogglePause)}
            aria-label={phase === 'ready' ? `Iniciar série ${seriesIndex + 1}` : paused ? 'Continuar' : 'Pausar'}
          >
            <ProgressRing value={phase === 'ready' ? 0 : ringValue} size={168} stroke={13} tone={ringTone}>
              <span className="ev-num player1__big">{centerMain}</span>
              <span className="player1__small">{centerSub}</span>
            </ProgressRing>
          </button>
          {phase === 'resting' ? (
            <button type="button" className="player1__adjust" aria-label={`Mais ${REST_ADJUST_STEP_SEC} segundos`} onClick={() => adjustRestSeconds(REST_ADJUST_STEP_SEC)}>
              +{REST_ADJUST_STEP_SEC}
            </button>
          ) : null}
        </section>

        <footer className="player1__dock game-player-actions">
          {canStepBack ? (
            <Button variant="soft" size="lg" icon aria-label={sideIndex > 0 ? 'Lado anterior' : seriesIndex > 0 ? 'Série anterior' : 'Exercício anterior'} onClick={goBackOneStep}>
              <ChevronLeft size={22} />
            </Button>
          ) : null}
          {phase === 'ready' ? (
            <Button size="lg" tone="treino" block onClick={startSeries}>
              <Play size={20} fill="currentColor" /> Iniciar série {seriesIndex + 1}
              {current.laterality === 'per_side' ? ` · ${sideIndex === 0 ? 'esquerdo' : 'direito'}` : ''}
            </Button>
          ) : null}
          {phase === 'side_transition' ? (
            <>
              <Button size="lg" variant="soft" icon aria-label={paused ? 'Continuar' : 'Pausar'} onClick={togglePause}>
                {paused ? <Play size={20} fill="currentColor" /> : <Pause size={20} />}
              </Button>
              <Button size="lg" tone="treino" block onClick={continueAfterSideTransition}>
                Já troquei <ChevronRight size={20} />
              </Button>
            </>
          ) : null}
          {phase === 'working' && current.modo === 'reps' ? (
            <Button size="lg" tone="brand" block onClick={completeSeries}>
              <Check size={22} strokeWidth={3} /> Série concluída
            </Button>
          ) : null}
          {phase === 'working' && current.modo === 'tempo' ? (
            <>
              <Button size="lg" variant="soft" icon aria-label={paused ? 'Continuar exercício' : 'Pausar exercício'} onClick={togglePause}>
                {paused ? <Play size={20} fill="currentColor" /> : <Pause size={20} />}
              </Button>
              <Button size="lg" variant="soft" icon aria-label="Reiniciar cronômetro do exercício" onClick={resetTimer}>
                <RotateCcw size={19} />
              </Button>
              <Button size="lg" tone="treino" block onClick={goToNextExercise}>
                {exerciseIndex + 1 < workout.queue.length ? 'Próximo' : 'Finalizar'} <ChevronRight size={20} />
              </Button>
            </>
          ) : null}
          {phase === 'resting' ? (
            <>
              <Button size="lg" variant="soft" icon aria-label={paused ? 'Continuar descanso' : 'Pausar descanso'} onClick={togglePause}>
                {paused ? <Play size={20} fill="currentColor" /> : <Pause size={20} />}
              </Button>
              <Button size="lg" variant="soft" icon aria-label="Reiniciar cronômetro de descanso" onClick={resetTimer}>
                <RotateCcw size={19} />
              </Button>
              <Button size="lg" tone="rotina" block onClick={skipRest}>
                <SkipForward size={19} /> Pular descanso
              </Button>
            </>
          ) : null}
        </footer>

        <QuitWorkoutModal
          open={showQuitModal}
          onClose={() => setShowQuitModal(false)}
          onQuit={quitWorkout}
        />

        {recoveringWorkout && (
          <WorkoutRecoveryModal
            exerciseName={currentName}
            progress={`Exercício ${exerciseIndex + 1} de ${workout.queue.length} · série ${seriesIndex + 1}`}
            onResume={resumeRecoveredWorkout}
            onQuit={quitWorkout}
          />
        )}

        {paused &&
          pauseUiReady &&
          canTogglePause &&
          !showExerciseGuide &&
          !recoveringWorkout &&
          !showQuitModal &&
          !showOverview &&
          currentExerciseDefinition && (
            <PlayerPauseOverlay
              exercise={currentExerciseDefinition}
              exerciseIndex={exerciseIndex}
              exerciseCount={workout.queue.length}
              setIndex={seriesIndex}
              setCount={totalSeries}
              sideLabel={currentSideInstruction}
              isResting={phase === 'resting'}
              onResume={togglePause}
              onRestart={resetTimer}
              onExit={() => setShowQuitModal(true)}
            />
          )}

        {currentExerciseDefinition && (
          <ExerciseGuideSheet
            exercise={currentExerciseDefinition}
            open={showExerciseGuide}
            onClose={() => setShowExerciseGuide(false)}
            prescriptionLabel={prescription}
            sideLabel={currentSideInstruction}
          />
        )}

        {showMusicSheet && (
          <TrainingPlaylistSheet
            open
            onClose={() => setShowMusicSheet(false)}
            soundEnabled={!muted}
            musicVolume={musicVolume}
            playback={trainingMusic}
          />
        )}
      </div>
    </WorkoutScene>
  );
}
