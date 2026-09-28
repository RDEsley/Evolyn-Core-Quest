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
import { getNutritionDay, getNutritionProfile, getWeightLogs } from '@/lib/api/nutrition';
import type { ActivityRecord } from '@shared/activities';
import type { MealType, NutritionMealReminder, NutritionWeightReminder } from '@shared/nutrition';
import { getTodaySaoPaulo } from '@shared/utils/timezone';
import { getMyPlantHome } from '@/lib/api/plant';
import type { PlantHomeSnapshot } from '@shared/myplant';

export function usePersonalizedReminders() {
  const { user } = useAuth();
  const { patchPreferences } = useUserPreferences();
  const optOut = user?.preferencias?.notificacoes_opt_out ?? false;
  const unlockedSoundPacks = listUnlockedReminderPacks(user?.cosmeticos?.desbloqueados);
  const personal = useMemo(
    () => normalizePersonalizedReminders(user?.preferencias?.lembretes_personalizados ?? []),
    [user?.preferencias?.lembretes_personalizados],
  );
  const [activities, setActivities] = useState<ActivityRecord[]>([]);
  const [mealReminders, setMealReminders] = useState<NutritionMealReminder[]>([]);
  const [weightReminder, setWeightReminder] = useState<NutritionWeightReminder>();
  const [latestWeightDay, setLatestWeightDay] = useState<string | null>(null);
  const [skippedMealsToday, setSkippedMealsToday] = useState<MealType[]>([]);
  const [plant, setPlant] = useState<PlantHomeSnapshot | null>(null);
  const disablingSpentRef = useRef(false);
  const loadEpochRef = useRef(0);

  const loadDerivedSources = useCallback(() => {
    if (!user) return Promise.resolve();
    const epoch = ++loadEpochRef.current;
    return Promise.all([
      listActivities().catch(() => [] as ActivityRecord[]),
      getNutritionProfile().catch(() => null),
      getWeightLogs(7).catch(() => null),
      getNutritionDay(getTodaySaoPaulo()).catch(() => null),
      getMyPlantHome().catch(() => null),
    ])
      .then(([nextActivities, profile, weights, day, plantSnapshot]) => {
        if (epoch !== loadEpochRef.current) return;
        setActivities(nextActivities);
        setMealReminders(profile?.preferences?.meal_reminders ?? []);
        setWeightReminder(profile?.preferences?.weight_reminder);
        setLatestWeightDay(weights?.latest?.day_key ?? null);
        setSkippedMealsToday(day?.skipped_meals ?? []);
        setPlant(plantSnapshot);
      })
      .catch(() => {
        /* dispatcher ainda funciona com lembretes livres */
      });
  }, [user]);

  useEffect(() => {
    if (!user) return undefined;
    void loadDerivedSources();
    const refresh = () => void loadDerivedSources();
    const onActivityUpdated = (event: Event) => {
      const activity = (event as CustomEvent<ActivityRecord>).detail;
      if (!activity?.id) return;
      setActivities((current) => current.map((item) => item.id === activity.id ? activity : item));
    };
    const refreshOnVisibility = () => {
      if (document.visibilityState === 'visible') refresh();
    };
    window.addEventListener('evolyn:nutrition-weight-updated', refresh);
    window.addEventListener('evolyn:nutrition-reminders-updated', refresh);
    window.addEventListener('evolyn:nutrition-meal-states-updated', refresh);
    window.addEventListener('evolyn:myplant-reminders-updated', refresh);
    window.addEventListener('evolyn:activities-updated', onActivityUpdated);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refreshOnVisibility);
    return () => {
      loadEpochRef.current += 1;
      window.removeEventListener('evolyn:nutrition-weight-updated', refresh);
      window.removeEventListener('evolyn:nutrition-reminders-updated', refresh);
      window.removeEventListener('evolyn:nutrition-meal-states-updated', refresh);
      window.removeEventListener('evolyn:myplant-reminders-updated', refresh);
      window.removeEventListener('evolyn:activities-updated', onActivityUpdated);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refreshOnVisibility);
    };
  }, [loadDerivedSources, user]);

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
  }, [reminders, optOut, unlockedSoundPacks]);
}
