import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { AlertTriangle, Check, Loader2, X } from 'lucide-react';
import { GameButton } from '@/components/ui/GameButton';
import { Modal } from '@/components/ui/Modal';
import { PageLoader } from '@/components/ui/PageLoader';
import { RoutineCompleteScreen } from '@/features/activities/RoutineCompleteScreen';
import { useActivitiesData } from '@/features/activities/useActivitiesData';
import {
  isRoutineFullyRunnable,
  resolveRoutineHealth,
  routineDoneActivityIdsToday,
} from '@shared/activities';
import { getTodaySaoPaulo } from '@shared/utils/timezone';
import { emitXpEarned, emitActivityMetaOrb } from '@/lib/xp-orbs';
import { playCompleteSet } from '@/lib/sounds';
import { selectionHaptic } from '@/lib/platform/native-runtime';
import { showGameToast } from '@/lib/game-toast';
import { restoreRoutine } from '@/lib/api/activities';
import { getErrorMessage } from '@/lib/api-errors';
import {
  acquireActivityCompletionLock,
  releaseActivityCompletionLock,
} from '@/lib/activity-completion-lock';

/** Voltar do runner deve reabrir a aba Rotinas (não o fallback Hoje). */
const ACTIVITIES_ROUTINES = '/atividades?tab=hoje';

export function RoutineRunnerPage() {
  const { routineId } = useParams();
  const navigate = useNavigate();
  const data = useActivitiesData();
  const [celebrate, setCelebrate] = useState(false);
  const [confirmExit, setConfirmExit] = useState(false);
  const [optimisticDone, setOptimisticDone] = useState<Set<string>>(() => new Set());
  const [pendingIds, setPendingIds] = useState<Set<string>>(() => new Set());
  const [archiving, setArchiving] = useState(false);
  const itemRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  /** Snapshot: rotina já estava 100% ao abrir o Runner — não celebra de novo. */
  const openedCompleteRef = useRef<boolean | null>(null);

  const routine = data.routines.find((item) => item.id === routineId);
  const today = getTodaySaoPaulo();
  const liveIds = useMemo(
    () => new Set(data.activities.map((activity) => activity.id)),
    [data.activities],
  );
  const health = useMemo(
    () => (routine ? resolveRoutineHealth(routine, liveIds) : null),
    [routine, liveIds],
  );
  const needsAttention = Boolean(health && !isRoutineFullyRunnable(health));

  const doneIds = useMemo(() => {
    if (!routine) return new Set<string>();
    const todayLogs = data.logs.filter((log) => log.day_key === today);
    return routineDoneActivityIdsToday(routine, todayLogs);
  }, [data.logs, today, routine]);

  const items = useMemo(() => {
    if (!routine || needsAttention) return [];
    return (routine.items ?? [])
      .slice()
      .sort((a, b) => a.position - b.position)
      .map((item) => data.activities.find((activity) => activity.id === item.activity_id))
      .filter((activity): activity is NonNullable<typeof activity> => Boolean(activity));
  }, [routine, data.activities, needsAttention]);

  const total = items.length;

  useEffect(() => {
    if (!data.loading && !routine) navigate(ACTIVITIES_ROUTINES, { replace: true });
  }, [data.loading, routine, navigate]);

  useEffect(() => {
    if (openedCompleteRef.current !== null || data.loading || !routine || total === 0) return;
    openedCompleteRef.current = doneIds.size >= total;
  }, [data.loading, routine, total, doneIds]);

  useEffect(() => {
    if (optimisticDone.size === 0) return;
    setOptimisticDone((prev) => {
      let changed = false;
      const next = new Set(prev);
      for (const id of prev) {
        if (doneIds.has(id) && !pendingIds.has(id)) {
          next.delete(id);
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [doneIds, optimisticDone.size, pendingIds]);

  useEffect(() => {
    if (total === 0) return;
    let effective = 0;
    for (const activity of items) {
      if (doneIds.has(activity.id) || optimisticDone.has(activity.id)) effective += 1;
    }
    if (effective >= Math.max(0, total - 1)) {
      void import('@/hooks/useLottieAsset').then((m) =>
        m.prewarmLottieAsset('/assets/rotina-check.json'),
      );
    }
  }, [doneIds, items, optimisticDone, total]);

  if (data.loading || !routine || !health) return <PageLoader />;

  if (needsAttention) {
    const copy =
      health.state === 'empty'
        ? 'As atividades usadas nesta rotina não estão mais disponíveis.'
        : `${health.unavailableItems} atividade${health.unavailableItems === 1 ? '' : 's'} desta rotina não ${health.unavailableItems === 1 ? 'está' : 'estão'} mais disponível${health.unavailableItems === 1 ? '' : 'eis'}.`;

    return (
      <div className="routine-runner game-app fixed inset-x-0 top-[var(--top-navbar-height)] bottom-[calc(4.85rem+env(safe-area-inset-bottom,0px))] z-40 flex flex-col overflow-hidden md:right-0 md:bottom-0 md:left-64">
        <div className="routine-runner__ambient" aria-hidden />
        <header className="routine-runner__header relative z-10 flex items-center justify-between">
          <button type="button" onClick={() => navigate(ACTIVITIES_ROUTINES)} aria-label="Voltar">
            <X size={24} />
          </button>
          <p className="text-sm font-extrabold">{routine.name}</p>
          <span className="w-6" />
        </header>
        <div className="relative z-10 flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
          <span className="grid place-items-center rounded-2xl bg-amber-50 p-3 text-amber-700">
            <AlertTriangle size={28} aria-hidden />
          </span>
          <div>
            <h2 className="text-lg font-extrabold text-stone-800">Esta rotina precisa de atenção</h2>
            <p className="mt-2 text-sm font-semibold text-stone-600">{copy}</p>
          </div>
          <div className="flex w-full max-w-sm flex-col gap-2">
            <GameButton
              onClick={() =>
                navigate(ACTIVITIES_ROUTINES, { state: { editRoutineId: routine.id }, replace: true })
              }
            >
              Editar rotina
            </GameButton>
            <GameButton
              variant="secondary"
              disabled={archiving}
              onClick={() => {
                setArchiving(true);
                void data
                  .archiveRoutine(routine.id)
                  .then(async () => {
                    await data.reload();
                    showGameToast('Rotina removida', {
                      variant: 'info',
                      duration: 5000,
                      actionLabel: 'Desfazer',
                      onAction: () => {
                        void restoreRoutine(routine.id).then(() => data.reload());
                      },
                    });
                    navigate(ACTIVITIES_ROUTINES, { replace: true });
                  })
                  .catch((error) => {
                    showGameToast(getErrorMessage(error, 'Não foi possível remover.'), {
                      variant: 'error',
                    });
                  })
                  .finally(() => setArchiving(false));
              }}
            >
              {archiving ? 'Removendo…' : 'Remover rotina'}
            </GameButton>
            <GameButton variant="ghost" onClick={() => navigate(ACTIVITIES_ROUTINES)}>
              Voltar
            </GameButton>
          </div>
        </div>
      </div>
    );
  }

  const doneNow = items.filter(
    (activity) => doneIds.has(activity.id) || optimisticDone.has(activity.id),
  ).length;
  const allDone = total > 0 && doneNow === total;
  const progressPct = total > 0 ? Math.round((doneNow / total) * 100) : 0;

  const leaveRunner = () => navigate(ACTIVITIES_ROUTINES);

  const handleComplete = async (activityId: string, activityName: string) => {
    if (
      doneIds.has(activityId) ||
      optimisticDone.has(activityId) ||
      pendingIds.has(activityId) ||
      data.isBusy(activityId)
    ) {
      return;
    }

    const activity = data.activities.find((item) => item.id === activityId);
    if (!activity) return;
    if (!acquireActivityCompletionLock()) {
      showGameToast('Aguarde a conclusão anterior.', { variant: 'info' });
      return;
    }

    const completingLast =
      openedCompleteRef.current !== true && doneNow + 1 >= total && total > 0;
    const originEl = itemRefs.current.get(activityId) ?? null;

    setOptimisticDone((prev) => new Set(prev).add(activityId));
    setPendingIds((prev) => new Set(prev).add(activityId));
    void selectionHaptic();

    try {
      const result = await data.complete(activity, {
        routineId: routine.id,
        silentFeedback: true,
      });

      setPendingIds((prev) => {
        const next = new Set(prev);
        next.delete(activityId);
        return next;
      });

      if (!result) {
        setOptimisticDone((prev) => {
          const next = new Set(prev);
          next.delete(activityId);
          return next;
        });
        return;
      }

      if (result.xp_ganho > 0) emitXpEarned(result.xp_ganho, originEl);
      if (result.meta_points_gained > 0) {
        emitActivityMetaOrb(result.meta_points_gained, originEl, {
          dayKey: result.log.day_key,
          activityPoints: result.activity_points_today,
          target: result.activity_points_target,
        });
      }
      playCompleteSet();
      const rewards = [
        result.xp_ganho > 0 ? `+${result.xp_ganho} XP` : null,
        result.meta_points_gained > 0 ? `+${result.meta_points_gained} pts` : null,
      ].filter(Boolean).join(' · ');
      const ganho = rewards || 'Registrado';
      showGameToast(`${activityName}: ${ganho}`, { variant: 'success' });

      if (completingLast) setCelebrate(true);
    } finally {
      releaseActivityCompletionLock();
    }
  };

  if (celebrate) {
    return <RoutineCompleteScreen routineName={routine.name} onContinue={leaveRunner} />;
  }

  return (
    <div className="routine-runner game-app fixed inset-x-0 top-[var(--top-navbar-height)] bottom-[calc(4.85rem+env(safe-area-inset-bottom,0px))] z-40 flex flex-col overflow-hidden md:right-0 md:bottom-0 md:left-64">
      <div className="routine-runner__ambient" aria-hidden />
      <header className="routine-runner__header relative z-10">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => (allDone ? leaveRunner() : setConfirmExit(true))}
            aria-label={allDone ? 'Fechar rotina' : 'Sair'}
          >
            <X size={24} />
          </button>
          <div className="min-w-0 flex-1 text-center">
            <p className="truncate text-sm font-extrabold text-stone-800">{routine.name}</p>
            {total > 0 && (
              <small className="text-[0.65rem] font-bold text-emerald-700/80">
                {doneNow}/{total} · {progressPct}%
              </small>
            )}
          </div>
          <span className="w-6" />
        </div>
        <div
          className="routine-runner__progress"
          role="progressbar"
          aria-valuenow={doneNow}
          aria-valuemin={0}
          aria-valuemax={total}
          aria-label={`Progresso ${doneNow} de ${total}`}
        >
          <div className="routine-runner__progress-fill" style={{ width: `${progressPct}%` }} />
        </div>
      </header>

      <ul className="relative z-10 flex flex-1 flex-col gap-2 overflow-y-auto p-4">
        {items.map((activity) => {
          const done = doneIds.has(activity.id) || optimisticDone.has(activity.id);
          const pending = pendingIds.has(activity.id);
          const scheduled = routine.items?.find((item) => item.activity_id === activity.id);
          return (
            <li key={activity.id}>
              <button
                type="button"
                ref={(node) => {
                  if (node) itemRefs.current.set(activity.id, node);
                  else itemRefs.current.delete(activity.id);
                }}
                className={`routine-runner__item${done ? ' routine-runner__item--done' : ''}${pending ? ' routine-runner__item--pending' : ''}`}
                disabled={done || pending}
                onClick={() => void handleComplete(activity.id, activity.name)}
              >
                <span className="routine-runner__check" aria-hidden>
                  {pending ? (
                    <Loader2 className="animate-spin" size={16} />
                  ) : done ? (
                    <Check size={16} strokeWidth={3} />
                  ) : null}
                </span>
                <span className="min-w-0 flex-1 text-left">
                  <strong className="block truncate">{activity.name}</strong>
                  {scheduled?.scheduled_time && (
                    <small className="font-semibold text-stone-400">{scheduled.scheduled_time}</small>
                  )}
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      <Modal open={confirmExit} onClose={() => setConfirmExit(false)} labelledBy="exit-routine-title">
        <div className="p-4">
          <h2 id="exit-routine-title" className="text-base font-extrabold text-stone-800">
            Sair da rotina?
          </h2>
          <p className="mt-2 text-sm font-semibold text-stone-600">
            Seu progresso de hoje fica salvo. Você pode continuar depois.
          </p>
          <div className="mt-4 flex flex-col gap-2">
            <GameButton
              onClick={() => {
                setConfirmExit(false);
                leaveRunner();
              }}
            >
              Sair
            </GameButton>
            <GameButton variant="secondary" onClick={() => setConfirmExit(false)}>
              Continuar rotina
            </GameButton>
          </div>
        </div>
      </Modal>
    </div>
  );
}
