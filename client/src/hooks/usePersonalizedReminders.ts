import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { usePreferencesPersist } from '@/hooks/usePreferencesPersist';
import { notificationScheduler, PERSONAL_REMINDER_DELIVERED_EVENT } from '@/lib/platform/notification-scheduler';
import {
  deriveActivityReminders,
  deriveNutritionReminders,
  deriveMyPlantReminder,
  deriveTrainingReminder,
  deriveWeightReminder,
  normalizePersonalizedReminders,
  PERSONAL_NOTIFICATION_MAX_REQUESTS,
} from '@shared/reminders';
import { listUnlockedReminderPacks } from '@shared/reminder-sounds';
import { Capacitor } from '@capacitor/core';
import { listActivities } from '@/lib/api/activities';
import { useReminderSources } from '@/hooks/useReminderSources';
import type { ActivityRecord } from '@shared/activities';
import { getTodaySaoPaulo } from '@shared/utils/timezone';

export function usePersonalizedReminders() {
  const { user } = useAuth();
  const { confirmReminderDelivery } = usePreferencesPersist();
  const optOut = user?.preferencias?.notificacoes_opt_out ?? false;
  const unlockedSoundPacks = useMemo(() => listUnlockedReminderPacks(user?.cosmeticos?.desbloqueados), [user?.cosmeticos?.desbloqueados]);
  const userId = user?.id;
  const { snapshot, loading: sourcesLoading, error: sourcesError } = useReminderSources(userId ?? '');
  const { mealReminders, weightReminder, latestWeightDay, skippedMeals: skippedMealsToday, plant } = snapshot;
  const personal = useMemo(
    () => normalizePersonalizedReminders(user?.preferencias?.lembretes_personalizados ?? []),
    [user?.preferencias?.lembretes_personalizados],
  );
  const [activities, setActivities] = useState<ActivityRecord[]>([]);
  const [activitiesUserId, setActivitiesUserId] = useState<string>();
  const personalRef = useRef(personal);
  const confirmDeliveryRef = useRef(confirmReminderDelivery);
  const retryConfirmationsRef = useRef<(() => void) | undefined>(undefined);
  const confirmingRef = useRef(new Set<string>());
  const loadEpochRef = useRef(0);

  const loadActivities = useCallback(async () => {
    if (!userId) return;
    const epoch = ++loadEpochRef.current;
    try {
      const next = await listActivities();
      if (epoch === loadEpochRef.current) {
        setActivities(next);
        setActivitiesUserId(userId);
      }
    } catch { /* Preserve the last successful activity schedule. */ }
  }, [userId]);

  useEffect(() => {
    setActivities([]);
    setActivitiesUserId(undefined);
    void loadActivities();
    const onActivityUpdated = (event: Event) => {
      const activity = (event as CustomEvent<ActivityRecord>).detail;
      if (!activity?.id) { void loadActivities(); return; }
      loadEpochRef.current += 1;
      setActivities((current) => current.some((item) => item.id === activity.id)
        ? current.map((item) => item.id === activity.id ? activity : item)
        : [...current, activity]);
      void loadActivities();
    };
    const onVisible = () => { if (document.visibilityState === 'visible') void loadActivities(); };
    window.addEventListener('evolyn:activities-updated', onActivityUpdated);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      loadEpochRef.current += 1;
      window.removeEventListener('evolyn:activities-updated', onActivityUpdated);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [loadActivities]);

  // O horário vencido não confirma entrega: o cron ou o SO ainda podem estar atrasados.
  useEffect(() => {
    personalRef.current = personal;
    confirmDeliveryRef.current = confirmReminderDelivery;
    retryConfirmationsRef.current?.();
  }, [personal, confirmReminderDelivery]);
  useEffect(() => {
    if (!userId) return;
    let active = true;
    const storageKey = `evolyn:pending-reminder-deliveries:${userId}`;
    const pending = new Map<string, string>();
    try {
      const stored: unknown = JSON.parse(localStorage.getItem(storageKey) ?? '[]');
      if (Array.isArray(stored)) {
        for (const item of stored.slice(0, PERSONAL_NOTIFICATION_MAX_REQUESTS)) {
          if (item && typeof item.reminderId === 'string' && typeof item.scheduledAt === 'string'
            && Number.isFinite(new Date(item.scheduledAt).getTime())) {
            pending.set(item.reminderId, item.scheduledAt);
          }
        }
      }
    } catch { /* Storage may be unavailable; the in-memory retry still works. */ }
    const savePending = () => {
      try {
        if (pending.size === 0) localStorage.removeItem(storageKey);
        else localStorage.setItem(storageKey, JSON.stringify(
          [...pending].map(([reminderId, scheduledAt]) => ({ reminderId, scheduledAt })),
        ));
      } catch { /* Never let unavailable storage block notification delivery. */ }
    };
    const flush = () => {
      if (!active || navigator.onLine === false) return;
      for (const [reminderId, scheduledAt] of pending) {
        const reminder = personalRef.current.find((item) => item.id === reminderId);
        if (!reminder?.enabled || reminder.schedule.kind !== 'once'
          || new Date(reminder.schedule.at).getTime() !== new Date(scheduledAt).getTime()) {
          pending.delete(reminderId);
          continue;
        }
        const key = `${userId}:${reminderId}:${scheduledAt}`;
        if (confirmingRef.current.has(key)) continue;
        confirmingRef.current.add(key);
        void confirmDeliveryRef.current(reminderId, scheduledAt)
          .then(() => {
            if (!active || pending.get(reminderId) !== scheduledAt) return;
            pending.delete(reminderId);
            savePending();
          })
          .catch((error) => console.error('Falha ao confirmar entrega do lembrete; tentaremos novamente:', error))
          .finally(() => confirmingRef.current.delete(key));
      }
      savePending();
    };
    const onDelivered = (event: Event) => {
      const { reminderId, scheduledAt } = (event as CustomEvent<{
        reminderId?: string;
        scheduledAt?: string;
      }>).detail ?? {};
      const delivered = personalRef.current.find((item) => item.id === reminderId);
      if (!delivered?.enabled || delivered.schedule.kind !== 'once' || !scheduledAt) return;
      // Legacy schedules preserve their ISO representation, while native Date payloads normalize it.
      if (new Date(delivered.schedule.at).getTime() !== new Date(scheduledAt).getTime()) return;
      pending.set(delivered.id, delivered.schedule.at);
      savePending();
      flush();
    };
    const onVisible = () => { if (document.visibilityState === 'visible') flush(); };
    const onAppState = (event: Event) => {
      if ((event as CustomEvent<{ isActive?: boolean }>).detail?.isActive) flush();
    };
    retryConfirmationsRef.current = flush;
    window.addEventListener(PERSONAL_REMINDER_DELIVERED_EVENT, onDelivered);
    window.addEventListener('focus', flush);
    window.addEventListener('online', flush);
    window.addEventListener('evolyn:app-state', onAppState);
    document.addEventListener('visibilitychange', onVisible);
    flush();
    return () => {
      active = false;
      retryConfirmationsRef.current = undefined;
      window.removeEventListener(PERSONAL_REMINDER_DELIVERED_EVENT, onDelivered);
      window.removeEventListener('focus', flush);
      window.removeEventListener('online', flush);
      window.removeEventListener('evolyn:app-state', onAppState);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [userId]);

  const reminders = useMemo(
    () => [
      ...personal,
      ...deriveActivityReminders(activities, []),
      ...deriveNutritionReminders(mealReminders, undefined, skippedMealsToday),
      ...deriveWeightReminder(weightReminder, latestWeightDay, getTodaySaoPaulo()),
      ...deriveTrainingReminder(user?.ab_training_profile_v2),
      ...deriveMyPlantReminder(plant?.settings, plant?.today),
    ],
    [
      personal,
      activities,
      mealReminders,
      weightReminder,
      latestWeightDay,
      skippedMealsToday,
      user?.ab_training_profile_v2,
      plant,
    ],
  );

  useEffect(() => {
    if (!userId && !optOut) return;
    const complete = !sourcesLoading && !sourcesError && activitiesUserId === userId;
    const sync = () =>
      void notificationScheduler.sync(complete ? reminders : personal, {
        optOut,
        unlockedSoundPacks,
        scope: complete ? 'complete' : 'personal',
      }).catch((error) => {
        console.error('Falha ao sincronizar lembretes personalizados:', error);
      });

    sync();

    if (Capacitor.isNativePlatform()) {
      const onAppState = (event: Event) => {
        const detail = (event as CustomEvent<{ isActive?: boolean }>).detail;
        if (detail?.isActive) sync();
      };
      window.addEventListener('evolyn:app-state', onAppState);
      return () => window.removeEventListener('evolyn:app-state', onAppState);
    }

    const onVisibility = () => {
      if (document.visibilityState === 'visible') sync();
    };
    window.addEventListener('focus', sync);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('focus', sync);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [reminders, personal, optOut, unlockedSoundPacks, sourcesLoading, sourcesError, activitiesUserId, userId]);
}
