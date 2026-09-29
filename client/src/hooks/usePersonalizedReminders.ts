import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { useUserPreferences } from '@/hooks/useUserPreferences';
import { notificationScheduler } from '@/lib/platform/notification-scheduler';
import {
  deriveActivityReminders,
  deriveNutritionReminders,
  deriveMyPlantReminder,
  deriveTrainingReminder,
  deriveWeightReminder,
  normalizePersonalizedReminders,
  withSpentOnceRemindersDisabled,
} from '@shared/reminders';
import { listUnlockedReminderPacks } from '@shared/reminder-sounds';
import { Capacitor } from '@capacitor/core';
import { listActivities } from '@/lib/api/activities';
import { useReminderSources } from '@/hooks/useReminderSources';
import type { ActivityRecord } from '@shared/activities';
import { getTodaySaoPaulo } from '@shared/utils/timezone';

export function usePersonalizedReminders() {
  const { user } = useAuth();
  const { patchPreferences } = useUserPreferences();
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
  const disablingSpentRef = useRef(false);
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

  // Uma vez disparado → desliga o toggle (e ao reativar agenda o próximo horário).
  useEffect(() => {
    if (!user || disablingSpentRef.current) return;
    const { reminders: next, changed } = withSpentOnceRemindersDisabled(personal);
    if (!changed) return;
    disablingSpentRef.current = true;
    void patchPreferences({ lembretes_personalizados: next })
      .catch((error) => {
        console.error('Falha ao desativar lembretes únicos expirados:', error);
      })
      .finally(() => {
        disablingSpentRef.current = false;
      });
  }, [personal, patchPreferences, user]);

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
    if ((sourcesLoading || sourcesError || !userId || activitiesUserId !== userId) && !optOut) return;
    const sync = () =>
      void notificationScheduler.sync(reminders, { optOut, unlockedSoundPacks }).catch((error) => {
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
  }, [reminders, optOut, unlockedSoundPacks, sourcesLoading, sourcesError, activitiesUserId, userId]);
}
