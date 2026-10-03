import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Check,
  GraduationCap,
  Music2,
  Plus,
  Shuffle,
  SlidersHorizontal,
} from 'lucide-react';
import { arrayMove } from '@dnd-kit/sortable';
import type { DragEndEvent } from '@dnd-kit/core';
import { MAX_REP_SCHEMES } from '@/components/builder/RepSchemeCarousel';
import { BuilderTabs, type BuilderTab } from '@/components/builder/BuilderTabs';
import { useStickyTab } from '@/hooks/useStickyTab';
import { BuilderStickyBar } from '@/components/builder/BuilderStickyBar';
import { BuilderSkeleton } from '@/components/builder/BuilderSkeleton';
import { PageLoader } from '@/components/ui/PageLoader';
import { SYSTEM_LOADING_STYLE } from '@/config/system-loading';
import { TrainPresetSection } from '@/components/builder/TrainPresetSection';
import { WorkoutQueueList } from '@/components/builder/WorkoutQueueList';
import { isValidWorkoutVariation } from '@/components/builder/workout-swap';
import { AbTrainingProfileWizard } from '@/components/training/AbTrainingProfileWizard';
import { presetToQueue, sugeridoToQueue } from '@/components/builder/queue-utils';
import { filterSimilarExercises, pickPresetForCycle } from '@/components/builder/similar-exercises';
import {
  AB_INTENSITY_LABELS,
  isCustomAbTrainingProfile,
} from '@shared/ab-training-profile';
import { isPlanIntensityOptionActive } from '@shared/ab-training-active-option';
import { isEligibleAbdominalExercise } from '@shared/abdominal-training-catalog';
import '@/components/training/training-polish.css';
import type { AbTrainingIntensity } from '@shared/types';
import { GameButton } from '@/components/ui/GameButton';
import { GamePageHeader } from '@/components/ui/GamePageHeader';
import { showGameToast } from '@/lib/game-toast';
import { useApp } from '@/hooks/useApp';
import { useAuth } from '@/hooks/useAuth';
import { useConfirmation } from '@/context/confirmation-dialog-context';
import { useUserPreferences } from '@/hooks/useUserPreferences';
import { getPresets, getRecommendWorkout, updateAbTrainingProfileV2 } from '@/lib/api';
import { getErrorMessage } from '@/lib/api-errors';
import { resolveSelectedRepSchemeId } from '@/lib/user-dados';
import { estimateWorkoutDurationSeconds } from '@/lib/workout-duration';
import { createWorkoutSnapshot, webWorkoutSessionStorage } from '@/lib/workout-session-storage';
import { actionHaptic } from '@/lib/platform/native-runtime';
import { formatWalletAmount } from '@/lib/format-wallet-amount';
import { playClick, playPurchase, playSuccess } from '@/lib/sounds';
import type {
  ActiveWorkout,
  ModoExercicio,
  IWorkoutPresetDocument,
  NivelUsuario,
  Objetivo,
  RepSchemeRecommendation,
  SavedWorkoutPreset,
  TreinoBase,
  TreinoSugerido,
  WorkoutQueueItem,
} from '@/types';
import {
  CICLO_LABELS,
  formatExerciseName,
  fromSavedPresetId,
  getExerciseParamsForNivel,
  isSavedPresetId,
  normalizeCicloTreinos,
  MUSCULO_TAG_LABELS,
} from '@/types';

const TREINO_TABS = ['train', 'customize', 'library'] as const;

const CreateSchemeModal = lazy(() => import('@/components/builder/CreateSchemeModal').then((m) => ({ default: m.CreateSchemeModal })));
const SaveWorkoutModal = lazy(() => import('@/components/builder/SaveWorkoutModal').then((m) => ({ default: m.SaveWorkoutModal })));
const SimilarExerciseModal = lazy(() => import('@/components/builder/SimilarExerciseModal').then((m) => ({ default: m.SimilarExerciseModal })));
const ExercisePicker = lazy(() => import('@/components/builder/ExercisePicker').then((m) => ({ default: m.ExercisePicker })));
const ExerciseConfigModal = lazy(() => import('@/components/builder/ExerciseConfigModal').then((m) => ({ default: m.ExerciseConfigModal })));
const CoreJourneySection = lazy(() => import('@/components/training/CoreJourneySection').then((m) => ({ default: m.CoreJourneySection })));
const MuscleBarChart = lazy(() => import('@/components/dashboard/MuscleBarChart').then((m) => ({ default: m.MuscleBarChart })));
const TrainingPlaylistSheet = lazy(() => import('@/features/training-music/TrainingPlaylistSheet').then((m) => ({ default: m.TrainingPlaylistSheet })));
const LibraryTab = lazy(() => import('@/components/library/LibraryBuilderTab').then((m) => ({ default: m.LibraryBuilderTab })));

const PLAN_INTENSITY_OPTIONS: {
  id: AbTrainingIntensity | 'custom';
  title: string;
  subcopy: string;
  variant: 'leve' | 'moderado' | 'evolyn' | 'custom';
}[] = [
  {
    id: 'leve',
    title: 'Leve',
    subcopy: 'Menor volume para começar no seu ritmo.',
    variant: 'leve',
  },
  {
    id: 'moderado',
    title: 'Moderado',
    subcopy: 'Equilíbrio entre esforço e recuperação.',
    variant: 'moderado',
  },
  {
    id: 'evolyn',
    title: 'Evolyn',
    subcopy: 'Mais desafio para quem quer intensidade.',
    variant: 'evolyn',
  },
  {
    id: 'custom',
    title: 'Personalizado',
    subcopy: 'Exercícios, séries e descanso do seu jeito.',
    variant: 'custom',
  },
];

function createIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const bytes = Array.from({ length: 16 }, () => Math.floor(Math.random() * 256));
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = bytes.map((value) => value.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function TrainingPage() {
  const {
    exercises,
    customWorkout,
    customWorkoutName,
    savedWorkouts,
    purchaseSavedWorkoutSlot,
    stats,
    history,
    ensureHistory,
    loadRecommendations,
    setCustomWorkout,
    saveWorkoutPreset,
    getRepSchemes,
    addRepScheme,
    selectedRepSchemeIds,
    setSelectedRepSchemeId,
    flushPendingUserDados,
    exercisesLoading,
    loading,
    ensureExercises,
    user,
  } = useApp();
  const { user: authUser, applyUser } = useAuth();
  const { confirmAction } = useConfirmation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const presetFromUrl = searchParams.get('preset');
  const modeFromUrl = searchParams.get('modo');
  const adjustFromUrl = searchParams.get('ajustar');

  const [activeTab, setActiveTab] = useStickyTab<BuilderTab>(
    'evolyn:treino-tab',
    TREINO_TABS,
    modeFromUrl === 'personalizar' ? 'customize' : 'train',
  );
  const [allPresets, setAllPresets] = useState<IWorkoutPresetDocument[]>([]);
  const [selectedPresetId, setSelectedPresetId] = useState<string | 'custom'>('custom');
  const [draftQueue, setDraftQueue] = useState<WorkoutQueueItem[] | null>(null);
  const [builderQueue, setBuilderQueue] = useState<WorkoutQueueItem[]>([]);
  const [selectedBuilderWorkoutId, setSelectedBuilderWorkoutId] = useState<string | null>(null);
  const [builderWorkoutName, setBuilderWorkoutName] = useState('');
  const [configExerciseIndex, setConfigExerciseIndex] = useState<number | null>(null);
  const [swapExerciseIndex, setSwapExerciseIndex] = useState<number | null>(null);
  const [globalDescanso, setGlobalDescanso] = useState<number>(
    authUser?.preferencias?.descanso_padrao_seg ?? 30,
  );
  const [selectedSchemeId, setSelectedSchemeId] = useState<string | null>(null);
  const [showCreateScheme, setShowCreateScheme] = useState(false);
  const [showSaveWorkout, setShowSaveWorkout] = useState(false);
  const [purchasingWorkoutSlot, setPurchasingWorkoutSlot] = useState(false);
  const [showAbPlan, setShowAbPlan] = useState(false);
  const [showTrainingPlaylist, setShowTrainingPlaylist] = useState(false);
  const [abPlanEntryScreen, setAbPlanEntryScreen] = useState<'default' | 'custom'>('default');
  const [customizedIndices, setCustomizedIndices] = useState<Set<number>>(new Set());
  const [presetsSettled, setPresetsSettled] = useState(false);
  const [exercisesSettled, setExercisesSettled] = useState(false);
  const [recommendSettled, setRecommendSettled] = useState(false);
  const lastAppliedQueueKeyRef = useRef('');
  const lastSyncedSuggestedRef = useRef<string | null>(null);
  const manualQueueSelectionRef = useRef(0);
  const lastRestPreferenceRef = useRef(authUser?.preferencias?.descanso_padrao_seg ?? 30);
  const workoutSlotPurchaseKey = useRef<string | null>(null);
  const hasCoreProfile = Boolean(authUser?.ab_training_profile_v2);

  useEffect(() => {
    if (activeTab === 'train') void ensureHistory();
  }, [activeTab, ensureHistory]);

  useEffect(() => {
    const savedRest = authUser?.preferencias?.descanso_padrao_seg ?? 30;
    if (savedRest === lastRestPreferenceRef.current) return;
    lastRestPreferenceRef.current = savedRest;
    setGlobalDescanso(savedRest);
  }, [authUser?.preferencias?.descanso_padrao_seg]);

  const refreshRecommendations = useCallback(() => {
    void loadRecommendations({ force: true });
  }, [loadRecommendations]);

  const runRecommendLoad = useCallback(
    async (mode: 'initial' | 'background' = 'background', allowFallbackSelection = false) => {
      const selectionVersion = manualQueueSelectionRef.current;
      try {
        const loaded = await loadRecommendations({ force: true });
        if (!loaded) {
          try {
            const fallback = await getRecommendWorkout({ shuffle: false });
            const mayApply =
              manualQueueSelectionRef.current === selectionVersion &&
              (allowFallbackSelection || (
                selectedPresetId === 'custom' &&
                draftQueue === null &&
                customWorkout.length === 0 &&
                !presetFromUrl
              ));
            if (mayApply) {
              setRecommendationOverride(fallback);
              setSelectedPresetId(fallback.preset_id);
              setCustomizedIndices(new Set());
            }
          } catch (error) {
            console.error('[Training] direct workout recommendation failed', error);
          }
        }
      } finally {
        if (mode === 'initial') setRecommendSettled(true);
      }
    },
    [loadRecommendations, selectedPresetId, draftQueue, customWorkout.length, presetFromUrl],
  );

  const openAbPlan = useCallback((entry: 'default' | 'custom' = 'default') => {
    setAbPlanEntryScreen(entry);
    setShowAbPlan(true);
  }, []);

  useEffect(() => {
    if (adjustFromUrl === 'plano' && hasCoreProfile) openAbPlan();
  }, [adjustFromUrl, hasCoreProfile, openAbPlan]);

  const {
    fixedExerciseSlugs,
    blockedExerciseSlugs,
    fixedWorkoutIds,
    blockedWorkoutIds,
    toggleExercisePin,
    toggleExerciseBlock,
  } = useUserPreferences(refreshRecommendations);

  const nivel: NivelUsuario = user?.nivel ?? authUser?.nivel ?? 'iniciante';
  const abdominalLevel: NivelUsuario =
    authUser?.ab_training_profile_v2?.experience ?? 'iniciante';
  const objetivo: Objetivo = user?.objetivo ?? authUser?.objetivo ?? 'definicao';
  const schemes = getRepSchemes(nivel);
  const persistedSchemeId = selectedRepSchemeIds[nivel];
  const cicloTreinos = normalizeCicloTreinos(
    user?.preferencias?.ciclo_treinos ?? authUser?.preferencias?.ciclo_treinos,
  );
  const cicloTreinosKey = cicloTreinos.join(',');
  const suggestedPresetId = stats?.treino_sugerido?.preset_id ?? null;
  const suggestedWorkout = stats?.treino_sugerido ?? null;
  const rodadaDone =
    user?.preferencias?.ciclos_completados_rodada ??
    authUser?.preferencias?.ciclos_completados_rodada ??
    {};

  // Modo plano (corpo todo): o sugerido vem do gerador, não de presets.
  const planoTreino = user?.plano_treino ?? authUser?.plano_treino ?? null;
  const [planOverride, setPlanOverride] = useState<TreinoSugerido | null>(null);
  const [recommendationOverride, setRecommendationOverride] = useState<TreinoSugerido | null>(null);
  const [swappingWorkout, setSwappingWorkout] = useState(false);
  const saveAttemptIdRef = useRef<string | null>(null);
  const activePlanWorkout =
    planOverride ?? (suggestedWorkout?.plano_dia_indice != null ? suggestedWorkout : null);
  const isPlanSelected =
    typeof selectedPresetId === 'string' && selectedPresetId.startsWith('plano-dia-');
  const selectedPlanWorkout = isPlanSelected ? activePlanWorkout : null;
  const displayedWorkout = selectedPlanWorkout ?? (
    recommendationOverride?.preset_id === selectedPresetId
      ? recommendationOverride
      : suggestedWorkout
  );

  useEffect(() => {
    let cancelled = false;
    void ensureExercises().finally(() => {
      if (!cancelled) setExercisesSettled(true);
    });
    return () => {
      cancelled = true;
    };
  }, [ensureExercises]);

  useEffect(() => {
    if (modeFromUrl === 'personalizar') handleTabChange('customize');
    // eslint-disable-next-line react-hooks/exhaustive-deps -- deep link aplicado somente quando o parâmetro muda
  }, [modeFromUrl]);

  useEffect(() => {
    // Usuário sem plano: wizard abre imediatamente — não esperar recomendação.
    if (!hasCoreProfile) {
      setRecommendSettled(true);
      void loadRecommendations({ force: true });
      return;
    }
    void runRecommendLoad('initial');
  }, [hasCoreProfile, loadRecommendations, runRecommendLoad]);

  useEffect(() => {
    return () => {
      void flushPendingUserDados();
    };
  }, [flushPendingUserDados]);

  useEffect(() => {
    void getPresets()
      .then((list) => {
        setAllPresets(list);
        if (!manualQueueSelectionRef.current && presetFromUrl && list.some((p) => p.id === presetFromUrl)) {
          setSelectedPresetId(presetFromUrl);
          setActiveTab('train');
        }
      })
      .catch((error) => {
        console.error('[Training] workout presets failed to load', error);
        setAllPresets([]);
      })
      .finally(() => {
        setPresetsSettled(true);
      });
  }, [presetFromUrl, cicloTreinosKey, nivel, user?.objetivo, setActiveTab]);

  useEffect(() => {
    if (presetFromUrl || manualQueueSelectionRef.current > 0) return;
    const pinnedId = fixedWorkoutIds.find((id) => allPresets.some((p) => p.id === id));
    if (!pinnedId) return;
    if (selectedPresetId === pinnedId) return;
    lastSyncedSuggestedRef.current = pinnedId;
    setSelectedPresetId(pinnedId);
    setDraftQueue(null);
    setCustomizedIndices(new Set());
  }, [fixedWorkoutIds, allPresets, presetFromUrl, selectedPresetId]);

  useEffect(() => {
    if (presetFromUrl || manualQueueSelectionRef.current > 0) return;
    if (fixedWorkoutIds.length > 0) return;
    if (!suggestedPresetId || !allPresets.some((p) => p.id === suggestedPresetId)) return;
    if (lastSyncedSuggestedRef.current === suggestedPresetId) return;
    lastSyncedSuggestedRef.current = suggestedPresetId;
    setSelectedPresetId(suggestedPresetId);
    setDraftQueue(null);
    setCustomizedIndices(new Set());
    setActiveTab('train');
  }, [suggestedPresetId, allPresets, presetFromUrl, fixedWorkoutIds.length, setActiveTab]);

  // Auto-seleção no modo plano — o preset_id do plano não existe em allPresets.
  useEffect(() => {
    if (manualQueueSelectionRef.current > 0) return;
    if (!activePlanWorkout) return;
    if (presetFromUrl && !presetFromUrl.startsWith('plano-dia-')) return;
    if (lastSyncedSuggestedRef.current === activePlanWorkout.preset_id) return;
    lastSyncedSuggestedRef.current = activePlanWorkout.preset_id;
    setSelectedPresetId(activePlanWorkout.preset_id);
    setDraftQueue(null);
    setCustomizedIndices(new Set());
    setActiveTab('train');
  }, [activePlanWorkout, presetFromUrl, setActiveTab]);

  useEffect(() => {
    setSelectedSchemeId(resolveSelectedRepSchemeId(persistedSchemeId, schemes));
  }, [nivel, persistedSchemeId, schemes]);

  const exerciseMap = useMemo(() => new Map(exercises.map((e) => [e.slug, e])), [exercises]);

  const selectedPreset = allPresets.find((p) => p.id === selectedPresetId);
  const selectedSavedWorkout = isSavedPresetId(selectedPresetId)
    ? savedWorkouts.find((entry) => entry.id === fromSavedPresetId(selectedPresetId))
    : undefined;

  const scrollToSection = useCallback((id: string, delay = 0) => {
    const run = () =>
      document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    if (delay > 0) window.setTimeout(run, delay);
    else window.requestAnimationFrame(run);
  }, []);

  const baseQueue = useMemo(() => {
    const raw = (() => {
      if (selectedPresetId === 'custom') return customWorkout;
      if (selectedSavedWorkout) return selectedSavedWorkout.queue;
      if (selectedPlanWorkout) return sugeridoToQueue(selectedPlanWorkout, exerciseMap);
      if (recommendationOverride && selectedPresetId === recommendationOverride.preset_id) {
        return sugeridoToQueue(recommendationOverride, exerciseMap);
      }
      if (suggestedWorkout && selectedPresetId === suggestedWorkout.preset_id) {
        return sugeridoToQueue(suggestedWorkout, exerciseMap);
      }
      if (!selectedPreset) return [];
      return presetToQueue(selectedPreset, exerciseMap, nivel);
    })();
    // Em recomendações/presets, a configuração do usuário é a fonte de verdade.
    // Treinos personalizados/salvos preservam ajustes explícitos por exercício.
    return raw.map((item) => ({
      ...item,
      descanso_seg: item.descanso_seg ?? globalDescanso,
    }));
  }, [
    selectedPresetId,
    selectedSavedWorkout,
    selectedPlanWorkout,
    recommendationOverride,
    suggestedWorkout,
    selectedPreset,
    customWorkout,
    exerciseMap,
    nivel,
    globalDescanso,
  ]);

  const activeQueue = activeTab === 'train' ? draftQueue ?? baseQueue : builderQueue;
  const selectedBuilderWorkout = selectedBuilderWorkoutId
    ? savedWorkouts.find((entry) => entry.id === selectedBuilderWorkoutId)
    : undefined;
  const savedWorkoutSlots = Math.max(1, Math.min(3, user?.saved_workout_slots ?? 1));
  const hasFreeSavedWorkoutSlot = savedWorkouts.length < savedWorkoutSlots;
  const setVisibleQueue = useCallback((next: WorkoutQueueItem[]) => {
    if (activeTab !== 'train') {
      setBuilderQueue(next);
      return;
    }
    setDraftQueue(next);
    if (selectedPresetId === 'custom') setCustomWorkout(next);
  }, [activeTab, selectedPresetId, setCustomWorkout]);
  const sortableIds = activeQueue.map((item, i) => `${item.slug}-${i}`);
  const sessionFocusMuscles = Array.from(new Set(
    activeQueue
      .map((item) => item.musculo_principal)
      .filter((muscle): muscle is keyof typeof MUSCULO_TAG_LABELS => muscle != null && muscle in MUSCULO_TAG_LABELS),
  ));

  const safeFallbackSession = useMemo(() => {
    if (!hasCoreProfile || presetFromUrl) return null;
    const candidates = allPresets.filter((preset) => !blockedWorkoutIds.includes(preset.id));
    for (const cycle of cicloTreinos) {
      const preset = pickPresetForCycle(candidates, cycle, nivel, objetivo);
      if (!preset) continue;
      const eligible = (item: WorkoutQueueItem) => {
        const exercise = exerciseMap.get(item.slug);
        return exercise != null && isEligibleAbdominalExercise(exercise, {
          level: abdominalLevel,
          restrictions: authUser?.perfil_treino?.restricoes,
          blockedSlugs: blockedExerciseSlugs,
        });
      };
      const pinned = fixedExerciseSlugs.flatMap((slug) => {
        const exercise = exerciseMap.get(slug);
        if (!exercise) return [];
        const params = getExerciseParamsForNivel(exercise, nivel);
        const item: WorkoutQueueItem = {
          slug: exercise.slug,
          nome: exercise.nome,
          nome_pt: exercise.nome_pt,
          exercicio_id: exercise.id,
          musculo_principal: exercise.musculo_principal,
          tempo_recomendado: params.tempo_seg || exercise.tempo_recomendado || 30,
          modo: params.modo,
          series: 1,
          repeticoes: params.repeticoes,
          tempo_seg: params.tempo_seg,
          descanso_seg: params.descanso_seg,
          laterality: exercise.laterality ?? 'none',
        };
        return eligible(item) ? [item] : [];
      });
      const pool = presetToQueue(preset, exerciseMap, nivel).filter(eligible);
      const targetCount = Math.max(1, Math.min(10, preset.exercicios.length || 6));
      const queue: WorkoutQueueItem[] = [];
      const seen = new Set<string>();
      for (const item of [...pinned, ...pool]) {
        if (seen.has(item.slug)) continue;
        seen.add(item.slug);
        queue.push(item);
        if (queue.length >= targetCount) break;
      }
      if (queue.length > 0) return { preset, queue };
    }
    return null;
  }, [
    hasCoreProfile,
    presetFromUrl,
    allPresets,
    blockedWorkoutIds,
    cicloTreinos,
    nivel,
    objetivo,
    exerciseMap,
    abdominalLevel,
    authUser?.perfil_treino?.restricoes,
    blockedExerciseSlugs,
    fixedExerciseSlugs,
  ]);

  useEffect(() => {
    if (
      !safeFallbackSession ||
      !presetsSettled ||
      !exercisesSettled ||
      !recommendSettled ||
      !hasCoreProfile ||
      presetFromUrl ||
      fixedWorkoutIds.length > 0 ||
      manualQueueSelectionRef.current > 0 ||
      selectedPresetId !== 'custom' ||
      draftQueue !== null ||
      customWorkout.length > 0 ||
      baseQueue.length > 0
    ) return;
    lastSyncedSuggestedRef.current = safeFallbackSession.preset.id;
    setSelectedPresetId(safeFallbackSession.preset.id);
    setDraftQueue(safeFallbackSession.queue);
    setCustomizedIndices(new Set());
  }, [
    safeFallbackSession,
    presetsSettled,
    exercisesSettled,
    recommendSettled,
    hasCoreProfile,
    presetFromUrl,
    fixedWorkoutIds.length,
    selectedPresetId,
    draftQueue,
    customWorkout.length,
    baseQueue.length,
  ]);

  const applyRepScheme = useCallback(
    (
      scheme: RepSchemeRecommendation,
      scope: 'all' | number,
      options?: {
        force?: boolean;
        sourceQueue?: WorkoutQueueItem[];
        persistSelection?: boolean;
      },
    ) => {
      setSelectedSchemeId(scheme.id);
      if (options?.persistSelection !== false) {
        setSelectedRepSchemeId(nivel, scheme.id);
      }
      const base = options?.sourceQueue ?? activeQueue;
      const force = options?.force ?? false;

      const next = base.map((item, idx) => {
        if (scope !== 'all' && idx !== scope) return item;
        if (scope === 'all' && !force && customizedIndices.has(idx)) return item;
        if (item.modo === 'tempo') {
          // Exercícios de segurar acompanham o esquema pelo tempo, não pelas reps.
          if (!scheme.tempo_seg) return item;
          return { ...item, series: scheme.series, tempo_seg: scheme.tempo_seg };
        }
        return {
          ...item,
          series: scheme.series,
          repeticoes: scheme.repeticoes,
          modo: 'reps' as ModoExercicio,
        };
      });

      setVisibleQueue(next);

      if (scope === 'all' && force) {
        setCustomizedIndices(new Set());
      } else if (typeof scope === 'number') {
        setCustomizedIndices((prev) => new Set(prev).add(scope));
      }
    },
    [
      activeQueue,
      setVisibleQueue,
      customizedIndices,
      nivel,
      setSelectedRepSchemeId,
    ],
  );

  useEffect(() => {
    if (
      activeTab !== 'train' ||
      authUser?.ab_training_profile_v2 ||
      draftQueue !== null ||
      !selectedSchemeId ||
      baseQueue.length === 0
    )
      return;

    const scheme = schemes.find((entry) => entry.id === selectedSchemeId);
    if (!scheme) return;

    const key = `${selectedPresetId}|${baseQueue.map((item) => item.slug).join('|')}`;
    if (lastAppliedQueueKeyRef.current === key) return;
    lastAppliedQueueKeyRef.current = key;

    applyRepScheme(scheme, 'all', { force: true, sourceQueue: baseQueue });
  }, [
    activeTab,
    authUser?.ab_training_profile_v2,
    selectedPresetId,
    baseQueue,
    draftQueue,
    selectedSchemeId,
    schemes,
    applyRepScheme,
  ]);

  const [schemeLevelBusy, setSchemeLevelBusy] = useState(false);

  const applyPlanIntensity = async (intensity: AbTrainingIntensity) => {
    if (!authUser?.ab_training_profile_v2 || schemeLevelBusy) return;
    playClick();
    setSchemeLevelBusy(true);
    try {
      const next = {
        ...authUser.ab_training_profile_v2,
        intensity,
        mode: 'preset' as const,
        custom: null,
        updated_at: new Date().toISOString(),
      };
      // PATCH /users/me ignora ab_training_profile_v2 — usar rota dedicada.
      const updated = await updateAbTrainingProfileV2(next);
      applyUser(updated);
      showGameToast(`Intensidade: ${AB_INTENSITY_LABELS[intensity]}`, { variant: 'success' });
      lastSyncedSuggestedRef.current = null;
      void runRecommendLoad('background');
    } catch (error) {
      showGameToast(getErrorMessage(error, 'Não foi possível atualizar a intensidade.'), {
        variant: 'error',
      });
    } finally {
      setSchemeLevelBusy(false);
    }
  };

  const handleCreateScheme = (scheme: RepSchemeRecommendation) => {
    if (schemes.length >= MAX_REP_SCHEMES) {
      showGameToast(`Máx. de ${MAX_REP_SCHEMES} esquemas — remova um pra criar outro.`, {
        variant: 'warn',
      });
      return;
    }
    const next = addRepScheme(nivel, { ...scheme, isCustom: true });
    lastAppliedQueueKeyRef.current = '';
    const created = next[0];
    if (created) {
      setSelectedSchemeId(created.id);
      applyRepScheme(created, 'all', { force: true });
    }
  };

  const selectPreset = useCallback(
    (id: string | 'custom') => {
      if (id === 'custom') {
        manualQueueSelectionRef.current += 1;
        setActiveTab('customize');
        setSelectedPresetId('custom');
        setDraftQueue(null);
        setCustomizedIndices(new Set());
        lastAppliedQueueKeyRef.current = '';
        scrollToSection(customWorkout.length > 0 ? 'builder-queue' : 'builder-add-exercise');
        return;
      }

      manualQueueSelectionRef.current += 1;
      setActiveTab('train');
      setSelectedPresetId(id);
      setDraftQueue(null);
      setCustomizedIndices(new Set());
      lastAppliedQueueKeyRef.current = '';
      scrollToSection('builder-queue-preview');
    },
    [customWorkout.length, scrollToSection, setActiveTab],
  );

  const handleSelectCiclo = useCallback(
    (ciclo: TreinoBase) => {
      const preset = pickPresetForCycle(allPresets, ciclo, nivel, objetivo);
      if (!preset) {
        showGameToast(`Nenhum treino disponível para o ciclo ${ciclo}.`, { variant: 'warn' });
        return;
      }
      selectPreset(preset.id);
      showGameToast(`Ciclo ${ciclo} — ${CICLO_LABELS[ciclo]}`, { variant: 'info' });
    },
    [allPresets, nivel, objetivo, selectPreset],
  );

  const handleSelectDia = useCallback(
    async (indice: number) => {
      manualQueueSelectionRef.current += 1;
      try {
        const treino = await getRecommendWorkout({ dia: indice, shuffle: false });
        setPlanOverride(treino);
        lastSyncedSuggestedRef.current = treino.preset_id;
        setSelectedPresetId(treino.preset_id);
        setDraftQueue(null);
        setCustomizedIndices(new Set());
        setActiveTab('train');
        scrollToSection('builder-queue-preview');
      } catch {
        showGameToast('Não foi possível carregar esse treino.', { variant: 'warn' });
      }
    },
    [scrollToSection, setActiveTab],
  );

  const swapSourceItem = swapExerciseIndex != null ? activeQueue[swapExerciseIndex] : null;

  const similarExerciseOptions = useMemo(() => {
    if (!swapSourceItem) return [];
    const ref = exerciseMap.get(swapSourceItem.slug);
    if (!ref) return [];

    const catalog = exercises.filter((ex) =>
      isEligibleAbdominalExercise(ex, {
        level: abdominalLevel,
        restrictions: authUser?.perfil_treino?.restricoes,
        blockedSlugs: blockedExerciseSlugs,
      }),
    );
    const ranked = filterSimilarExercises(
      {
        slug: ref.slug,
        musculo_principal: ref.musculo_principal,
        modo: ref.modo === 'reps' ? 'reps' : 'tempo',
        prioridade: ref.prioridade,
      },
      catalog.map((ex) => ({
        slug: ex.slug,
        musculo_principal: ex.musculo_principal,
        modo: ex.modo === 'reps' ? 'reps' : 'tempo',
        prioridade: ex.prioridade,
        nome: ex.nome,
        nome_pt: ex.nome_pt,
      })),
      { queueSlugs: activeQueue.map((q) => q.slug) },
    );

    return ranked;
  }, [
    swapSourceItem,
    exerciseMap,
    exercises,
    blockedExerciseSlugs,
    activeQueue,
    abdominalLevel,
    authUser?.perfil_treino?.restricoes,
  ]);

  const confirmSwapExercise = useCallback(
    (newSlug: string) => {
      if (swapExerciseIndex == null) return;
      const ex = exerciseMap.get(newSlug);
      const current = activeQueue[swapExerciseIndex];
      if (!ex || !current) return;

      const params = getExerciseParamsForNivel(ex, abdominalLevel);
      const useReps = current.modo === 'reps' && ex.modo === 'reps';
      // O esquema escolhido prevalece sobre os padrões do exercício novo.
      const scheme = selectedSchemeId
        ? (schemes.find((entry) => entry.id === selectedSchemeId) ?? null)
        : null;

      const replacement: WorkoutQueueItem = {
        slug: ex.slug,
        nome: ex.nome,
        nome_pt: ex.nome_pt,
        exercicio_id: ex.id,
        musculo_principal: ex.musculo_principal,
        tempo_recomendado: params.tempo_seg || ex.tempo_recomendado || 30,
        modo: useReps ? 'reps' : params.modo,
        series: scheme?.series ?? current.series,
        repeticoes: useReps
          ? (scheme?.repeticoes ?? current.repeticoes ?? params.repeticoes)
          : params.repeticoes,
        tempo_seg: useReps
          ? undefined
          : (scheme?.tempo_seg ?? current.tempo_seg ?? params.tempo_seg),
        descanso_seg: current.descanso_seg ?? globalDescanso,
      };

      const next = activeQueue.map((item, i) => (i === swapExerciseIndex ? replacement : item));
      setVisibleQueue(next);
      setSwapExerciseIndex(null);
      showGameToast(`Trocado por ${formatExerciseName(replacement)}.`, { variant: 'success' });
    },
    [
      swapExerciseIndex,
      exerciseMap,
      activeQueue,
      abdominalLevel,
      globalDescanso,
      setVisibleQueue,
      selectedSchemeId,
      schemes,
    ],
  );

  const handleTabChange = (tab: BuilderTab) => setActiveTab(tab);

  const beginCustomWorkout = () => {
    manualQueueSelectionRef.current += 1;
    setActiveTab('customize');
  };

  const retryRecommendation = () => {
    setRecommendationOverride(null);
    setSelectedPresetId('custom');
    setDraftQueue(null);
    setRecommendSettled(false);
    manualQueueSelectionRef.current = 0;
    lastSyncedSuggestedRef.current = null;
    void runRecommendLoad('initial', true);
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = sortableIds.indexOf(String(active.id));
    const newIndex = sortableIds.indexOf(String(over.id));
    if (oldIndex < 0 || newIndex < 0) return;

    const next = arrayMove(activeQueue, oldIndex, newIndex);
    setVisibleQueue(next);

    setCustomizedIndices((prev) => {
      const remapped = new Set<number>();
      prev.forEach((idx) => {
        if (idx === oldIndex) remapped.add(newIndex);
        else if (oldIndex < newIndex && idx > oldIndex && idx <= newIndex) remapped.add(idx - 1);
        else if (oldIndex > newIndex && idx >= newIndex && idx < oldIndex) remapped.add(idx + 1);
        else remapped.add(idx);
      });
      return remapped;
    });
  };

  const addExercise = (slug: string) => {
    const ex = exerciseMap.get(slug);
    if (!ex || activeQueue.some((item) => item.slug === slug)) return;
    const params = getExerciseParamsForNivel(ex, nivel);
    const scheme = selectedSchemeId ? schemes.find((s) => s.id === selectedSchemeId) : null;

    const item: WorkoutQueueItem = {
      slug: ex.slug,
      nome: ex.nome,
      nome_pt: ex.nome_pt,
      exercicio_id: ex.id,
      musculo_principal: ex.musculo_principal,
      tempo_recomendado: params.tempo_seg || ex.tempo_recomendado,
      modo: params.modo,
      series: scheme && params.modo !== 'tempo' ? scheme.series : 3,
      repeticoes: scheme && params.modo !== 'tempo' ? scheme.repeticoes : params.repeticoes,
      tempo_seg: params.tempo_seg,
      descanso_seg: globalDescanso,
      laterality: ex.laterality ?? 'none',
    };

    const next = [...activeQueue, item];
    setVisibleQueue(next);
    scrollToSection('builder-queue', 80);
  };

  const removeExercise = (index: number) => {
    const next = activeQueue.filter((_, i) => i !== index);
    setVisibleQueue(next);
    setCustomizedIndices((prev) => {
      const updated = new Set<number>();
      prev.forEach((idx) => {
        if (idx < index) updated.add(idx);
        else if (idx > index) updated.add(idx - 1);
      });
      return updated;
    });
  };

  const updateQueueItem = (index: number, patch: Partial<WorkoutQueueItem>) => {
    const next = activeQueue.map((item, i) => (i === index ? { ...item, ...patch } : item));
    setVisibleQueue(next);

    if ('series' in patch || 'repeticoes' in patch) {
      setCustomizedIndices((prev) => new Set(prev).add(index));
    }
  };

  const startNewSavedWorkout = async () => {
    playClick();
    const editingHasChanges = selectedBuilderWorkout && (
      builderWorkoutName.trim() !== selectedBuilderWorkout.nome ||
      JSON.stringify(builderQueue) !== JSON.stringify(selectedBuilderWorkout.queue)
    );
    if (editingHasChanges && !(await confirmAction({
      title: 'Começar outro treino?',
      description: 'As alterações ainda não salvas neste treino serão descartadas.',
      confirmLabel: 'Começar outro',
      variant: 'destructive',
    }))) return;
    if (!hasFreeSavedWorkoutSlot && !(await unlockSavedWorkoutSlot())) return;
    if (!selectedBuilderWorkout && builderQueue.length > 0) return;
    setSelectedBuilderWorkoutId(null);
    setBuilderWorkoutName('');
    setBuilderQueue([]);
    setCustomizedIndices(new Set());
  };

  const unlockSavedWorkoutSlot = async () => {
    const nextSlot = savedWorkoutSlots + 1;
    if (nextSlot > 3 || purchasingWorkoutSlot) return false;
    if ((user?.gems ?? 0) < 1000) {
      showGameToast(`Você precisa de ${formatWalletAmount(1000)} Folhas Douradas para outro slot.`, { variant: 'info' });
      return false;
    }
    if (!(await confirmAction({
      title: `Liberar o slot ${nextSlot}?`,
      description: `A compra custa ${formatWalletAmount(1000)} Folhas Douradas. O valor será descontado da sua carteira ao confirmar.`,
      confirmLabel: 'Desbloquear slot',
      variant: 'default',
    }))) return false;

    setPurchasingWorkoutSlot(true);
    const idempotencyKey = workoutSlotPurchaseKey.current ?? createIdempotencyKey();
    workoutSlotPurchaseKey.current = idempotencyKey;
    try {
      const purchase = await purchaseSavedWorkoutSlot(idempotencyKey);
      workoutSlotPurchaseKey.current = null;
      playPurchase();
      showGameToast(`Slot ${purchase.slot} liberado. Agora você pode salvar outro treino.`, { variant: 'success' });
      return true;
    } catch (error) {
      showGameToast(getErrorMessage(error, 'Não foi possível liberar o slot de treino.'), { variant: 'error' });
      return false;
    } finally {
      setPurchasingWorkoutSlot(false);
    }
  };

  const handleSaveWorkout = async (nome: string): Promise<boolean> => {
    if (activeQueue.length === 0) return false;
    if (!selectedBuilderWorkout && savedWorkouts.length >= savedWorkoutSlots) {
      showGameToast('Libere um slot antes de salvar outro treino.', { variant: 'warn' });
      return false;
    }

    const existingId = selectedBuilderWorkout?.id;
    const stableId = existingId ?? saveAttemptIdRef.current ?? `saved-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    saveAttemptIdRef.current = stableId;
    const preset: SavedWorkoutPreset = {
      id: stableId,
      nome,
      queue: activeQueue.map((item) => ({
        ...item,
        descanso_seg: item.descanso_seg ?? globalDescanso,
      })),
      descanso_padrao_seg: globalDescanso,
      savedAt: new Date().toISOString(),
    };

    const persisted = await saveWorkoutPreset(preset);
    if (!persisted) return false;

    saveAttemptIdRef.current = null;
    playSuccess();
    setBuilderWorkoutName(nome);
    setSelectedBuilderWorkoutId(preset.id);
    setBuilderQueue(preset.queue);
    if (activeTab === 'library') setActiveTab('customize');
    showGameToast(
      selectedBuilderWorkout ? 'Treino atualizado em Treinos salvos.' : 'Treino salvo em Treinos salvos.',
      { variant: 'success' },
    );
    return true;
  };

  const proceedToWorkout = () => {
    if (activeQueue.length === 0) return;
    const customName = customWorkoutName.trim() || 'Meu Treino';
    const treinoNome =
      selectedPreset?.nome ?? selectedSavedWorkout?.nome ?? selectedPlanWorkout?.nome ?? customName;
    const treinoTipo: TreinoBase | 'custom' = selectedPreset?.ciclo_id ?? 'custom';
    const payload: ActiveWorkout = {
      treino_nome: treinoNome,
      treino_tipo: treinoTipo,
      ciclo_selecionado: selectedPreset?.ciclo_id,
      queue: activeQueue.map((q) => ({ ...q, descanso_seg: q.descanso_seg ?? globalDescanso })),
      config: { descanso_padrao_seg: globalDescanso },
      preset_id: selectedPresetId !== 'custom' ? selectedPresetId : undefined,
      plano_dia_indice: selectedPlanWorkout?.plano_dia_indice,
    };
    void actionHaptic();
    if (!authUser?.id) return;
    webWorkoutSessionStorage.write(createWorkoutSnapshot(payload, authUser.id));
    navigate('/player');
  };

  useEffect(() => {
    if (!presetFromUrl) return;
    scrollToSection('builder-queue-preview', 120);
  }, [presetFromUrl, scrollToSection]);

  const canSaveWorkout = builderQueue.length > 0;
  const saveWorkoutDefaultName = builderWorkoutName.trim();

  const estimatedMinutes = useMemo(() => {
    if (activeQueue.length === 0) return null;
    const payload: ActiveWorkout = {
      treino_nome: 'Preview',
      treino_tipo: 'custom',
      queue: activeQueue.map((q) => ({ ...q, descanso_seg: q.descanso_seg ?? globalDescanso })),
      config: { descanso_padrao_seg: globalDescanso },
    };
    return Math.max(1, Math.round(estimateWorkoutDurationSeconds(payload) / 60));
  }, [activeQueue, globalDescanso]);

  const hasUnsavedQueueChanges =
    draftQueue !== null && JSON.stringify(draftQueue) !== JSON.stringify(baseQueue);
  const hasCoreBalance = stats ? Object.values(stats.musculos_semana).some((count) => count > 0) : false;

  const handleSwapWorkout = async () => {
    if (swappingWorkout) return;
    if (hasUnsavedQueueChanges && !(await confirmAction({
      title: 'Trocar treino?',
      description: 'As alterações ainda não salvas na sequência serão descartadas.',
      confirmLabel: 'Trocar treino',
      variant: 'destructive',
    }))) {
      return;
    }
    if (selectedPresetId && fixedWorkoutIds.includes(selectedPresetId)) {
      showGameToast('Este treino está fixado nas suas preferências.', { variant: 'info' });
      return;
    }
    setSwappingWorkout(true);
    try {
      const eligibleSlugs = new Set(exercises.filter((exercise) => isEligibleAbdominalExercise(exercise, {
        level: abdominalLevel,
        restrictions: authUser?.perfil_treino?.restricoes,
        blockedSlugs: blockedExerciseSlugs,
      })).map((exercise) => exercise.slug));
      let replacement: TreinoSugerido | null = null;
      let excludePresetId = selectedPreset?.id ?? null;

      for (let attempt = 0; attempt < 3; attempt += 1) {
        const shuffleSeed = typeof crypto !== 'undefined' && 'randomUUID' in crypto
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
        const candidate = await getRecommendWorkout({
          shuffle: true,
          shuffleSeed,
          ...(selectedPlanWorkout?.plano_dia_indice != null
            ? { allowRepeats: true, dia: selectedPlanWorkout.plano_dia_indice }
            : excludePresetId ? { excludePresetId } : {}),
        });
        const queue = sugeridoToQueue(candidate, exerciseMap);
        const valid = !blockedWorkoutIds.includes(candidate.preset_id)
          && isValidWorkoutVariation(activeQueue, queue, {
            pinnedSlugs: fixedExerciseSlugs,
            blockedSlugs: blockedExerciseSlugs,
            eligibleSlugs,
          });
        if (valid) {
          replacement = candidate;
          break;
        }
        excludePresetId = candidate.preset_id;
      }

      if (!replacement) {
        showGameToast('Não encontramos outra variação compatível com suas preferências agora.', { variant: 'info' });
        return;
      }

      if (selectedPlanWorkout?.plano_dia_indice != null) setPlanOverride(replacement);
      else setRecommendationOverride(replacement);
      manualQueueSelectionRef.current += 1;
      setSelectedPresetId(replacement.preset_id);
      setActiveTab('train');
      setDraftQueue(null);
      setCustomizedIndices(new Set());
      lastAppliedQueueKeyRef.current = '';
      scrollToSection('builder-queue-preview');
      showGameToast('Nova variação do treino selecionada.', { variant: 'success' });
    } catch (error) {
      showGameToast(getErrorMessage(error, 'Não foi possível trocar o treino.'), { variant: 'warn' });
    } finally {
      setSwappingWorkout(false);
    }
  };

  // Com plano: skeleton até primeira leva (base + presets + exercícios + recomendação).
  // Sem plano: wizard abre já — não esperar recomendação.
  const resumableSnapshot = authUser?.id ? webWorkoutSessionStorage.read(authUser.id) : null;
  const holdInitialSkeleton =
    !resumableSnapshot &&
    hasCoreProfile &&
    loading;

  if (holdInitialSkeleton) {
    return SYSTEM_LOADING_STYLE === 'legacy' ? <BuilderSkeleton /> : <PageLoader />;
  }

  return (
    <div className="builder-page flex flex-col gap-5">
      <GamePageHeader eyebrow="Sua sessão recomendada" title="Treino">
      </GamePageHeader>

      <BuilderTabs active={activeTab} onChange={handleTabChange} />

      {activeTab === 'train' && (
        <div
          id="builder-panel-train"
          role="tabpanel"
          aria-labelledby="builder-tab-train"
          className="flex flex-col gap-5"
        >
          <TrainPresetSection
            cicloTreinos={cicloTreinos}
            rodadaDone={rodadaDone}
            suggestedWorkout={displayedWorkout}
            suggestedPresetId={displayedWorkout?.preset_id ?? suggestedPresetId}
            selectedPresetId={selectedPresetId}
            selectedPreset={selectedPreset}
            plan={
              planoTreino && activePlanWorkout
                ? {
                    dias: planoTreino.dias,
                    completados: planoTreino.dias_completados_rodada,
                    selecionadoIndice: selectedPlanWorkout?.plano_dia_indice ?? null,
                    sugeridoIndice: suggestedWorkout?.plano_dia_indice ?? null,
                    onSelectDia: (indice) => void handleSelectDia(indice),
                  }
                : null
            }
            onSelectCiclo={handleSelectCiclo}
            onSelectPreset={selectPreset}
          />

          <div className={`builder-recommendation-actions${activeQueue.length > 0 && (selectedPreset || selectedSavedWorkout || selectedPlanWorkout) ? '' : ' builder-recommendation-actions--single'}`}>
            <GameButton variant="secondary" className="builder-recommendation-actions__button" onClick={beginCustomWorkout}>
              <SlidersHorizontal size={17} aria-hidden />
              <span>Criar treino</span>
            </GameButton>
            {activeQueue.length > 0 && (selectedPreset || selectedSavedWorkout || selectedPlanWorkout) ? (
              <GameButton
                variant="ghost"
                className="builder-recommendation-actions__button"
                disabled={swappingWorkout}
                aria-busy={swappingWorkout}
                onClick={() => void handleSwapWorkout()}
              >
                <Shuffle size={17} aria-hidden />
                <span>{swappingWorkout ? 'Trocando…' : 'Trocar treino'}</span>
              </GameButton>
            ) : null}
          </div>

          <section id="builder-queue-preview">
            {activeQueue.length === 0 &&
            (!recommendSettled || !presetsSettled || !exercisesSettled) ? (
              <div className="builder-recommend-empty" role="status" aria-live="polite">
                <p className="builder-recommend-empty__title">Preparando sua sessão recomendada…</p>
                <p className="builder-recommend-empty__copy">
                  Você pode continuar quando os exercícios estiverem prontos.
                </p>
              </div>
            ) : activeQueue.length === 0 ? (
              <div className="builder-recommend-empty" role="status">
                <p className="builder-recommend-empty__title">
                  Não conseguimos montar seu treino agora.
                </p>
                <p className="builder-recommend-empty__copy">
                  Tente de novo ou monte a fila do seu jeito.
                </p>
                <div className="builder-recommend-empty__actions">
                  <GameButton className="min-h-[2.9rem] flex-1 basis-0" onClick={retryRecommendation}>
                    Tentar novamente
                  </GameButton>
                  <GameButton variant="secondary" className="min-h-[2.9rem] flex-1 basis-0" onClick={beginCustomWorkout}>
                    Criar treino
                  </GameButton>
                </div>
              </div>
            ) : (
              <WorkoutQueueList
                queue={activeQueue}
                sortableIds={sortableIds}
                exerciseMap={exerciseMap}
                emptyMessage="Adicione exercícios para começar."
                onDragEnd={handleDragEnd}
                onConfigureExercise={setConfigExerciseIndex}
              />
            )}
          </section>

          <details className="builder-advanced glass-card glass-card--treino">
            <summary className="builder-advanced__summary">
              <span className="builder-advanced__icon" aria-hidden>
                <GraduationCap size={18} />
              </span>
              <span className="builder-advanced__copy-block">
                <strong>Intensidade do plano</strong>
                <small>Controla o Plano de Core — não o nível da conta.</small>
              </span>
              <span className="builder-advanced__badge">
                {authUser?.ab_training_profile_v2
                  ? isCustomAbTrainingProfile(authUser.ab_training_profile_v2)
                    ? 'Personalizado'
                    : AB_INTENSITY_LABELS[authUser.ab_training_profile_v2.intensity]
                  : '—'}
              </span>
            </summary>
            <div className="builder-advanced__panel">
              <button
                type="button"
                className="builder-playlist-trigger"
                onClick={() => { playClick(); setShowTrainingPlaylist(true); }}
              >
                <Music2 size={18} aria-hidden />
                <span>Trilha sonora</span>
                <small>Ouça e escolha quais músicas podem tocar</small>
              </button>
              <div className="builder-level-options" role="group" aria-label="Intensidade do plano">
                {PLAN_INTENSITY_OPTIONS.map((option) => {
                  const profile = authUser?.ab_training_profile_v2;
                  const active = isPlanIntensityOptionActive(profile, option.id);
                  return (
                    <button
                      key={option.id}
                      type="button"
                      aria-pressed={active}
                      className={`builder-level-switch builder-level-switch--${option.variant}${
                        active ? ' is-active' : ''
                      }`}
                      disabled={
                        option.id === 'custom' ? schemeLevelBusy : !profile || schemeLevelBusy
                      }
                      onClick={() => {
                        if (option.id === 'custom') {
                          openAbPlan('custom');
                          return;
                        }
                        void applyPlanIntensity(option.id);
                      }}
                    >
                      <span className="builder-level-switch__title">{option.title}</span>
                      <span className="builder-level-switch__sub">{option.subcopy}</span>
                      {active ? (
                        <span className="builder-level-switch__selected">
                          <Check size={15} aria-hidden /> Selecionado
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </div>
          </details>

          <Suspense fallback={<p className="text-sm text-stone-500">Carregando sua jornada…</p>}>
            <CoreJourneySection workoutDates={history.map((entry) => entry.concluido_em)} />
          </Suspense>

          {activeQueue.length > 0 ? (
            <section className="builder-session-focus glass-card p-4" aria-labelledby="builder-session-focus-title">
              <h2 id="builder-session-focus-title" className="game-section-title !mb-1">Foco da sessão</h2>
              <p className="mb-3 text-xs font-semibold text-stone-500">O que este treino trabalha agora.</p>
              {sessionFocusMuscles.length > 0 ? (
                <p className="builder-session-focus__primary">
                  {sessionFocusMuscles.slice(0, 3).map((muscle) => MUSCULO_TAG_LABELS[muscle]).join(' · ')}
                </p>
              ) : null}
              <div className="builder-session-focus__meta">
                <span>{activeQueue.length} exercícios</span>
                <span>{estimatedMinutes == null ? 'Duração em cálculo' : `~${estimatedMinutes} min`}</span>
                <span>Descanso de {globalDescanso}s</span>
              </div>
              <div className="builder-session-focus__tags">
                <span>Core · {activeQueue.some((item) => exerciseMap.get(item.slug)?.equipamento) ? 'Com equipamento' : 'Sem equipamento especial'}</span>
              </div>
            </section>
          ) : null}

          {stats ? (
            <section className="glass-card p-4" aria-labelledby="core-balance-title">
              <h2 id="core-balance-title" className="game-section-title !mb-1">Equilíbrio do core</h2>
              {hasCoreBalance ? (
                <p className="mb-3 text-xs font-semibold text-stone-500">Como seus treinos distribuíram os estímulos nesta semana.</p>
              ) : null}
              <Suspense fallback={<p className="text-sm text-stone-500">Carregando equilíbrio…</p>}>
                <MuscleBarChart muscles={stats.musculos_semana} />
              </Suspense>
            </section>
          ) : null}

        </div>
      )}

      {activeTab === 'customize' && (
        <div
          id="builder-panel-customize"
          role="tabpanel"
          aria-labelledby="builder-tab-customize"
          className="flex flex-col gap-5"
        >
          <div className="glass-card p-4">
            <h3 className="game-section-title !mb-1">Criar treino</h3>
            <p className="text-xs font-semibold text-stone-500">
              Monte sua fila personalizada: busque exercícios, reordene e ajuste séries/repetições.
            </p>
            <label
              htmlFor="custom-workout-name"
              className="mt-4 block text-xs font-extrabold uppercase tracking-wide text-stone-500"
            >
              Nome do treino
            </label>
            <input
              id="custom-workout-name"
              className="game-input mt-2 w-full"
              value={builderWorkoutName}
              onChange={(e) => setBuilderWorkoutName(e.target.value)}
              placeholder="Ex.: Treino em casa"
              autoComplete="off"
              maxLength={64}
            />
          </div>

          <section className="glass-card p-4" aria-labelledby="saved-workouts-title">
            <div className="training-saved-workouts__head">
              <div>
                <h3 id="saved-workouts-title" className="game-section-title !mb-1">Treinos salvos</h3>
                <p>{savedWorkouts.length} de {savedWorkoutSlots} slots ocupados · máximo de 3</p>
              </div>
              {savedWorkouts.length > 0 && savedWorkouts.length < 3 ? (
                <button
                  type="button"
                  className="training-saved-workouts__new"
                  disabled={purchasingWorkoutSlot}
                  onClick={() => void startNewSavedWorkout()}
                >
                  <Plus size={15} aria-hidden /> Novo treino
                </button>
              ) : null}
            </div>
            {savedWorkouts.length === 0 ? (
              <p className="text-xs font-semibold text-stone-500">
                Seus treinos personalizados aparecem aqui depois de salvar.
              </p>
            ) : (
              <div className="flex flex-col gap-2">
                {savedWorkouts.map((entry) => (
                  <button
                    type="button"
                    key={entry.id}
                    aria-pressed={selectedBuilderWorkoutId === entry.id}
                    className={`game-tab flex w-full items-center justify-between text-left${selectedBuilderWorkoutId === entry.id ? ' game-tab--active' : ''}`}
                    onClick={() => {
                      playClick();
                      setSelectedBuilderWorkoutId(entry.id);
                      setBuilderWorkoutName(entry.nome);
                      setBuilderQueue(entry.queue.map((item) => ({ ...item })));
                    }}
                  >
                    <span className="training-saved-workouts__name">{entry.nome}</span>
                    <span className="training-saved-workouts__count">
                      {entry.queue.length} {entry.queue.length === 1 ? 'exercício' : 'exercícios'}
                    </span>
                  </button>
                ))}
              </div>
            )}
            {savedWorkouts.length >= 3 ? (
              <p className="mt-3 text-xs font-semibold text-stone-500">Os 3 treinos estão preenchidos. Selecione um para editar.</p>
            ) : null}
          </section>

          <Suspense fallback={<p className="text-sm text-stone-500">Carregando biblioteca…</p>}>
            <ExercisePicker exercises={exercises} loading={exercisesLoading} onAdd={addExercise} />
          </Suspense>

          <section id="builder-queue">
            <WorkoutQueueList
              queue={activeQueue}
              sortableIds={sortableIds}
              exerciseMap={exerciseMap}
              emptyMessage={
                exercisesLoading ? 'Carregando...' : 'Adicione exercícios da biblioteca acima.'
              }
              onDragEnd={handleDragEnd}
              onConfigureExercise={setConfigExerciseIndex}
              onRemove={removeExercise}
            />
          </section>

        </div>
      )}

      {showCreateScheme && <Suspense fallback={null}><CreateSchemeModal
        open={showCreateScheme}
        nivel={nivel}
        onClose={() => setShowCreateScheme(false)}
        onCreate={handleCreateScheme}
      /></Suspense>}
      {activeTab === 'library' && (
        <div id="builder-panel-library" role="tabpanel" aria-labelledby="builder-tab-library">
          <Suspense fallback={<p className="text-sm text-stone-500">Carregando biblioteca…</p>}>
            <LibraryTab
              onAddToWorkout={addExercise}
              selectedQueue={builderQueue}
              onRemoveFromWorkout={removeExercise}
            />
          </Suspense>
        </div>
      )}

      {showSaveWorkout && <Suspense fallback={null}><SaveWorkoutModal
        open={showSaveWorkout}
        defaultName={saveWorkoutDefaultName}
        isUpdate={Boolean(selectedBuilderWorkout)}
        onClose={() => setShowSaveWorkout(false)}
        onSave={handleSaveWorkout}
      /></Suspense>}

      {swapExerciseIndex != null && <Suspense fallback={null}><SimilarExerciseModal
        open={swapExerciseIndex != null}
        onClose={() => setSwapExerciseIndex(null)}
        sourceName={swapSourceItem ? formatExerciseName(swapSourceItem) : ''}
        options={similarExerciseOptions}
        exerciseMap={exerciseMap}
        onSelect={confirmSwapExercise}
      /></Suspense>}

      {configExerciseIndex != null && <Suspense fallback={null}><ExerciseConfigModal
        item={configExerciseIndex === null ? null : (activeQueue[configExerciseIndex] ?? null)}
        index={configExerciseIndex}
        defaultRestSeconds={globalDescanso}
        schemes={schemes}
        isPinned={
          configExerciseIndex === null
            ? false
            : fixedExerciseSlugs.includes(activeQueue[configExerciseIndex]?.slug ?? '')
        }
        isBlocked={
          configExerciseIndex === null
            ? false
            : blockedExerciseSlugs.includes(activeQueue[configExerciseIndex]?.slug ?? '')
        }
        onClose={() => setConfigExerciseIndex(null)}
        onSwap={() => {
          if (configExerciseIndex === null) return;
          setSwapExerciseIndex(configExerciseIndex);
          setConfigExerciseIndex(null);
        }}
        onTogglePin={() => {
          if (configExerciseIndex === null) return;
          const slug = activeQueue[configExerciseIndex]?.slug;
          if (slug) toggleExercisePin(slug);
        }}
        onToggleBlock={() => {
          if (configExerciseIndex === null) return;
          const slug = activeQueue[configExerciseIndex]?.slug;
          if (slug) toggleExerciseBlock(slug);
        }}
        onApplyScheme={(scheme, index) => applyRepScheme(scheme, index)}
        onUpdate={updateQueueItem}
      /></Suspense>}

      <AbTrainingProfileWizard
        open={!authUser?.ab_training_profile_v2 || showAbPlan}
        firstVisit={!authUser?.ab_training_profile_v2}
        entryScreen={showAbPlan ? abPlanEntryScreen : 'default'}
        onClose={() => {
          if (!authUser?.ab_training_profile_v2) navigate('/');
          else {
            setShowAbPlan(false);
            setAbPlanEntryScreen('default');
          }
        }}
        onReady={() => {
          setShowAbPlan(false);
          setAbPlanEntryScreen('default');
          lastSyncedSuggestedRef.current = null;
          lastAppliedQueueKeyRef.current = '';
          setDraftQueue(null);
          setCustomizedIndices(new Set());
          void runRecommendLoad('background');
        }}
      />

      {showTrainingPlaylist && <Suspense fallback={null}><TrainingPlaylistSheet
        open={showTrainingPlaylist}
        onClose={() => setShowTrainingPlaylist(false)}
        soundEnabled={authUser?.preferencias?.som_habilitado ?? true}
        musicVolume={authUser?.preferencias?.music_volume ?? authUser?.preferencias?.sfx_volume ?? 0.7}
      /></Suspense>}

      <BuilderStickyBar
        exerciseCount={activeQueue.length}
        estimatedMinutes={estimatedMinutes}
        disabled={activeTab === 'train'
          ? activeQueue.length === 0
          : !canSaveWorkout || (!selectedBuilderWorkout && !hasFreeSavedWorkoutSlot)}
        onStart={proceedToWorkout}
        mode={activeTab === 'train' ? 'start' : 'save'}
        onSave={() => setShowSaveWorkout(true)}
        saveLabel={selectedBuilderWorkout ? 'Atualizar treino salvo' : 'Salvar treino'}
        resumeAvailable={activeTab === 'train' && Boolean(resumableSnapshot)}
        onResume={() => navigate('/player', { state: { resumingWorkout: true } })}
      />
    </div>
  );
}
