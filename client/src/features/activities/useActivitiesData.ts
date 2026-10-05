import { useCallback, useEffect, useRef, useState } from 'react';
import {
  archiveActivity as archiveActivityApi,
  completeActivity,
  createActivity as createActivityApi,
  createRoutine,
  listActivities,
  listActivityLogs,
  listRoutines,
  restoreActivity as restoreActivityApi,
  updateActivity as updateActivityApi,
  updateRoutine,
  archiveRoutine,
} from '@/lib/api/activities';
import { getInsights } from '@/lib/api/day';
import {
  emitXpEarned,
  emitActivityMetaOrb,
  captureXpOrigin,
  type XpEarnedOriginRect,
} from '@/lib/xp-orbs';
import { playCompleteSet } from '@/lib/sounds';
import { successHaptic } from '@/lib/platform/native-runtime';
import { notificationScheduler } from '@/lib/platform/notification-scheduler';
import { deriveActivityReminders } from '@shared/reminders';
import { useApp } from '@/hooks/useApp';
import { useAuth } from '@/hooks/useAuth';
import { useMidnightRefresh } from '@/context/MidnightRefreshContext';
import { showGameToast } from '@/lib/game-toast';
import { emitProgressionFeedback } from '@/lib/progression-feedback';
import { getErrorMessage } from '@/lib/api-errors';
import type { ActivityLogRecord, ActivityRecord, RoutineRecord } from '@shared/activities';
import { insertActivityBySortOrder, resolveActivityCompletionFeedback, type EvolynInsight } from '@shared/activities';
import { addDaysSaoPaulo, getTodaySaoPaulo } from '@shared/utils/timezone';
import { App as CapApp } from '@capacitor/app';

export function useActivitiesData() {
  const { markStreakSecuredToday } = useApp();
  const { applyUser, user } = useAuth();
  const [activities, setActivities] = useState<ActivityRecord[]>([]);
  const [routines, setRoutines] = useState<RoutineRecord[]>([]);
  const [logs, setLogs] = useState<ActivityLogRecord[]>([]);
  const [insights, setInsights] = useState<EvolynInsight[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [busyIds, setBusyIds] = useState<Set<string>>(() => new Set());
  const inFlightRef = useRef<Set<string>>(new Set());
  const retryCompletionIds = useRef<Map<string, string>>(new Map());
  const confirmedLogs = useRef<Map<string, ActivityLogRecord>>(new Map());
  const lastResumeReloadAt = useRef(0);
  const reloadSeqRef = useRef(0);
  /** Monotonic seq so stale complete responses never overwrite newer applyUser/stats. */
  const completeSeqRef = useRef(0);
  const lastAppliedUserSeqRef = useRef(0);
  const reconcileTimerRef = useRef<number | null>(null);
  const mountedRef = useRef(true);
  /** Completions ainda aguardando resposta — reconcile só após o burst estabilizar. */
  const inFlightCompletesRef = useRef(0);
  const reconcileNeededRef = useRef(false);

  const reload = useCallback(async () => {
    const reloadSeq = ++reloadSeqRef.current;
    const today = getTodaySaoPaulo();
    const from = addDaysSaoPaulo(today, -29);
    try {
      const [nextActivities, nextRoutines, nextLogs, nextInsights] = await Promise.all([
        listActivities(),
        listRoutines(),
        listActivityLogs(from, today),
        getInsights().catch(() => []),
      ]);
      if (reloadSeq !== reloadSeqRef.current) return;
      setActivities(nextActivities);
      setRoutines(nextRoutines);
      setLogs((current) => {
        const received = new Set(nextLogs.map((entry) => entry.id));
        const protectedLogs = current.filter((entry) => confirmedLogs.current.has(entry.id) && !received.has(entry.id));
        return [...protectedLogs, ...nextLogs];
      });
      setInsights(nextInsights);
      setLoadError(false);
    } catch (error) {
      if (reloadSeq === reloadSeqRef.current) setLoadError(true);
      throw error;
    }
  }, []);

  useEffect(() => {
    setLoading(true);
    void reload()
      .catch((error) => {
        showGameToast(getErrorMessage(error, 'Não foi possível carregar suas atividades.'), {
          variant: 'error',
        });
      })
      .finally(() => setLoading(false));
  }, [reload]);

  useMidnightRefresh(() => {
    void reload();
  });

  useEffect(() => {
    let nativeListener: { remove: () => Promise<void> } | undefined;
    let cancelled = false;
    const revalidate = () => {
      if (document.visibilityState === 'hidden') return;
      const now = Date.now();
      if (now - lastResumeReloadAt.current < 4_000) return;
      lastResumeReloadAt.current = now;
      void reload().catch(() => undefined);
    };
    const onVisibility = () => revalidate();
    const onFocus = () => revalidate();
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('focus', onFocus);
    void CapApp.addListener('appStateChange', ({ isActive }) => {
      if (isActive) revalidate();
    }).then((listener) => {
      if (cancelled) void listener.remove();
      else nativeListener = listener;
    });
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('focus', onFocus);
      void nativeListener?.remove();
    };
  }, [reload]);

  const scheduleBackgroundReconcile = useCallback(() => {
    if (!mountedRef.current) return;
    if (reconcileTimerRef.current != null) {
      window.clearTimeout(reconcileTimerRef.current);
    }
    // Uma reconciliação por burst — só dispara após settle (sem completes in-flight).
    const tick = () => {
      reconcileTimerRef.current = null;
      if (!mountedRef.current) return;
      if (inFlightCompletesRef.current > 0) {
        reconcileTimerRef.current = window.setTimeout(tick, 750);
        return;
      }
      if (!reconcileNeededRef.current) return;
      reconcileNeededRef.current = false;
      void reload().catch(() => undefined);
    };
    reconcileTimerRef.current = window.setTimeout(tick, 750);
  }, [reload]);

  useEffect(
    () => {
      mountedRef.current = true;
      return () => {
        mountedRef.current = false;
        if (reconcileTimerRef.current != null) {
          window.clearTimeout(reconcileTimerRef.current);
          reconcileTimerRef.current = null;
        }
      };
    },
    [],
  );
  const complete = useCallback(
    async (
      activity: ActivityRecord,
      options?: {
        kind?: 'full' | 'minimum';
        note?: string;
        metrics?: Record<string, unknown>;
        value?: number;
        durationMin?: number;
        routineId?: string;
        clientCompletionId?: string;
        occurrenceKey?: string;
        /** Caller (ex.: RoutineRunner) emite XP/som/toast — não duplicar aqui. */
        silentFeedback?: boolean;
        /** UI já deu haptic imediato (swipe/check/rotina); ainda emite XP/som/toast. */
        suppressHaptic?: boolean;
        /**
         * Insere log otimista (move card de grupo). Preferir false no swipe/check
         * quando o card já tem acknowledgement visual local.
         */
        optimisticUi?: boolean;
        /** Snapshot da origem antes do card mudar de grupo no layout. */
        origin?: XpEarnedOriginRect | null;
      },
    ) => {
      if (inFlightRef.current.has(activity.id)) return null;
      inFlightRef.current.add(activity.id);
      inFlightCompletesRef.current += 1;
      setBusyIds((prev) => new Set(prev).add(activity.id));
      const requestSeq = ++completeSeqRef.current;

      const today = getTodaySaoPaulo();
      const completionKey = [activity.id, options?.routineId ?? 'quick', options?.kind ?? 'full', today].join(':');
      const clientCompletionId = options?.clientCompletionId ??
        retryCompletionIds.current.get(completionKey) ?? crypto.randomUUID();
      if (!options?.clientCompletionId) retryCompletionIds.current.set(completionKey, clientCompletionId);
      const optimisticKey = `optimistic:${activity.id}:${today}`;
      if (options?.optimisticUi) {
        setLogs((prev) => {
          if (prev.some((entry) => entry.activity_id === activity.id && entry.day_key === today && !entry.routine_id)) {
            return prev;
          }
          const optimistic: ActivityLogRecord = {
            id: optimisticKey,
            user_id: user?.id ?? '',
            activity_id: activity.id,
            activity_name_snapshot: activity.name,
            routine_id: null,
            day_key: today,
            completed_at: new Date().toISOString(),
            kind: options.kind ?? 'full',
            occurrence_key: today,
            client_completion_id: optimisticKey,
            metrics: options.metrics ?? {},
            note: options.note ?? null,
            duration_min: null,
            value: options.value ?? null,
            xp_awarded: 0,
            leaves_awarded: 0,
            source: 'quick',
            legacy_history_id: null,
          };
          return [optimistic, ...prev];
        });
      }

      try {
        const result = await completeActivity(activity.id, {
          client_completion_id: clientCompletionId,
          occurrence_key: options?.occurrenceKey,
          kind: options?.kind ?? 'full',
          note: options?.note,
          metrics: options?.metrics,
          value: options?.value,
          duration_min: options?.durationMin,
          routine_id: options?.routineId,
        });
        if (!options?.clientCompletionId) retryCompletionIds.current.delete(completionKey);

        // Sempre reconcilia o log desta atividade; user/stats só se a resposta não for stale.
        const appliedUser = requestSeq >= lastAppliedUserSeqRef.current;
        if (appliedUser) {
          lastAppliedUserSeqRef.current = requestSeq;
          applyUser(result.user);
          markStreakSecuredToday(result.user);
        }

        if (result.log) {
          confirmedLogs.current.set(result.log.id, result.log);
          setLogs((prev) => {
            const withoutOptimistic = prev.filter((entry) => entry.id !== optimisticKey);
            if (withoutOptimistic.some((entry) => entry.id === result.log.id)) {
              return withoutOptimistic;
            }
            return [result.log, ...withoutOptimistic];
          });
        }

        const feedback = resolveActivityCompletionFeedback(options);
        if (feedback.emitHaptic) {
          void successHaptic();
        }
        if (feedback.emitXpSoundToast) {
          const card = Array.from(document.querySelectorAll<HTMLElement>('[data-activity-id]'))
            .find((element) => element.dataset.activityId === activity.id && element.getBoundingClientRect().height > 0);
          const rewardOrigin = captureXpOrigin(card) ?? options?.origin;
          // XP anima para a barra da conta; pontos seguem para a Meta em evento separado.
          if (result.xp_ganho > 0) emitXpEarned(result.xp_ganho, rewardOrigin, 'navbar', { showAmount: true });
          if (result.meta_points_gained > 0) {
            emitActivityMetaOrb(result.meta_points_gained, rewardOrigin, {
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
          showGameToast(`${activity.name}: ${ganho}`, { variant: 'success' });
        }

        // Cada resposta idempotente carrega seus próprios unlocks. Mesmo quando
        // o snapshot de user é antigo para aplicação, a celebração não pode sumir.
        emitProgressionFeedback({
          level_up: result.level_up,
          new_achievements: result.new_achievements,
          streak_celebration: result.streak_celebration,
          userId: user?.id,
        });

        const derived = deriveActivityReminders([activity], []);
        for (const reminder of derived) {
          void notificationScheduler.cancel(reminder.id);
        }
        if (options?.routineId) {
          const routine = routines.find((entry) => entry.id === options.routineId);
          const item = routine?.items?.find((entry) => entry.activity_id === activity.id);
          if (item?.reminder_enabled && item.scheduled_time) {
            void notificationScheduler.cancel(`routine-item:${routine!.id}:${activity.id}:${item.scheduled_time}`);
          }
        }

        window.dispatchEvent(new Event('evolyn:quests-changed'));
        reconcileNeededRef.current = true;
        scheduleBackgroundReconcile();

        return result;
      } catch (error) {
        if (options?.optimisticUi) {
          setLogs((prev) => prev.filter((entry) => entry.id !== optimisticKey));
        }
        showGameToast(getErrorMessage(error, 'Não foi possível registrar.'), {
          variant: 'error',
        });
        return null;
      } finally {
        inFlightCompletesRef.current = Math.max(0, inFlightCompletesRef.current - 1);
        inFlightRef.current.delete(activity.id);
        setBusyIds((prev) => {
          const next = new Set(prev);
          next.delete(activity.id);
          return next;
        });
        // Se o último do burst saiu após o timer ter adiado, agenda o settle final.
        if (reconcileNeededRef.current && inFlightCompletesRef.current === 0) {
          scheduleBackgroundReconcile();
        }
      }
    },
    [applyUser, markStreakSecuredToday, routines, scheduleBackgroundReconcile, user],
  );

  const createActivity = useCallback(
    async (body: Record<string, unknown>) => {
      const created = await createActivityApi(body);
      setActivities((prev) => [created, ...prev.filter((item) => item.id !== created.id)]);
      void reload().catch(() => undefined);
      return created;
    },
    [reload],
  );

  const updateActivity = useCallback(async (id: string, body: Record<string, unknown>) => {
    const updated = await updateActivityApi(id, body);
    setActivities((prev) => prev.map((item) => (item.id === id ? updated : item)));
    window.dispatchEvent(new CustomEvent('evolyn:activities-updated', { detail: updated }));
    return updated;
  }, []);

  const archiveActivity = useCallback(async (id: string) => {
    let snapshot: ActivityRecord | undefined;
    setActivities((prev) => {
      snapshot = prev.find((item) => item.id === id);
      return prev.filter((item) => item.id !== id);
    });
    try {
      return await archiveActivityApi(id);
    } catch (error) {
      if (snapshot) {
        const restored = snapshot;
        setActivities((prev) => insertActivityBySortOrder(prev, restored));
      }
      throw error;
    }
  }, []);

  const restoreActivity = useCallback(async (id: string, optimistic?: ActivityRecord) => {
    if (optimistic) {
      setActivities((prev) => insertActivityBySortOrder(prev, { ...optimistic, archived_at: null }));
    }
    try {
      const restored = await restoreActivityApi(id);
      setActivities((prev) => insertActivityBySortOrder(prev, restored));
      return restored;
    } catch (error) {
      if (optimistic) {
        setActivities((prev) => prev.filter((item) => item.id !== id));
      }
      throw error;
    }
  }, []);

  return {
    activities,
    routines,
    logs,
    insights,
    loading,
    loadError,
    busyId: busyIds.values().next().value ?? null,
    busyIds,
    isBusy: (id: string) => busyIds.has(id) || inFlightRef.current.has(id),
    reload,
    complete,
    createActivity,
    updateActivity,
    archiveActivity,
    restoreActivity,
    createRoutine,
    updateRoutine,
    archiveRoutine,
  };
}
