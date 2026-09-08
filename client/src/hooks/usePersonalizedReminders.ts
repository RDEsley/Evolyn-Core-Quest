import { useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { useUserPreferences } from '@/hooks/useUserPreferences';
import { notificationScheduler } from '@/lib/platform/notification-scheduler';
import {
  deriveActivityReminders,
  deriveNutritionReminders,
  deriveTrainingReminder,
  normalizePersonalizedReminders,
  withSpentOnceRemindersDisabled,
} from '@shared/reminders';
import { listUnlockedReminderPacks } from '@shared/reminder-sounds';
import { Capacitor } from '@capacitor/core';
import { listActivities, listRoutines } from '@/lib/api/activities';
import { getNutritionProfile } from '@/lib/api/nutrition';
import type { ActivityRecord, RoutineRecord } from '@shared/activities';
import type { NutritionMealReminder } from '@shared/nutrition';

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
  const [routines, setRoutines] = useState<RoutineRecord[]>([]);
  const [mealReminders, setMealReminders] = useState<NutritionMealReminder[]>([]);
  const disablingSpentRef = useRef(false);

  useEffect(() => {
    if (!user) return undefined;
    let cancelled = false;
    Promise.all([listActivities(), listRoutines(), getNutritionProfile().catch(() => null)])
      .then(([nextActivities, nextRoutines, profile]) => {
        if (cancelled) return;
        setActivities(nextActivities);
        setRoutines(nextRoutines);
        setMealReminders(profile?.preferences?.meal_reminders ?? []);
      })
      .catch(() => {
        /* dispatcher ainda funciona com lembretes livres */
      });
    return () => {
      cancelled = true;
    };
  }, [user]);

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
      ...deriveActivityReminders(activities, routines),
      ...deriveNutritionReminders(mealReminders),
      ...deriveTrainingReminder(user?.ab_training_profile_v2),
    ],
    [personal, activities, routines, mealReminders, user?.ab_training_profile_v2],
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
