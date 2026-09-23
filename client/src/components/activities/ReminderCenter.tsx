import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { BellRing, ChevronDown, Filter, LoaderCircle, Pencil, Plus, Trash2, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { useUserPreferences } from '@/hooks/useUserPreferences';
import { useEnsureReminderPermission } from '@/hooks/useEnsureReminderPermission';
import { notificationScheduler } from '@/lib/platform/notification-scheduler';
import { selectionHaptic } from '@/lib/platform/native-runtime';
import { showGameToast } from '@/lib/game-toast';
import { Modal } from '@/components/ui/Modal';
import { GameButton } from '@/components/ui/GameButton';
import {
  PERSONAL_NOTIFICATION_COLORS,
  PERSONAL_NOTIFICATION_ICONS,
  PERSONAL_NOTIFICATION_VERSION,
  generateReminderIntervalTimes,
  summarizePersonalNotificationSchedule,
  normalizePersonalizedReminders,
  normalizeReminderTimes,
  normalizeReminderWeekdays,
  deriveActivityReminders,
  deriveNutritionReminders,
  deriveTrainingReminder,
  deriveMyPlantReminder,
  derivedReminderSource,
  deriveWeightReminder,
  reminderDeepLinkUrl,
  buildOnceScheduleAt,
  localTimeKey,
  minOnceDateKeyForTime,
  rescheduleOnceReminderIfSpent,
  type PersonalNotificationColor,
  type PersonalNotificationIcon,
  type PersonalizedReminder,
} from '@shared/reminders';
import { DEFAULT_REMINDER_SOUND, listUnlockedReminderPacks, type ReminderSoundId } from '@shared/reminder-sounds';
import { listActivities, listRoutines } from '@/lib/api/activities';
import { getNutritionDay, getNutritionProfile, getWeightLogs } from '@/lib/api/nutrition';
import { getMyPlantHome } from '@/lib/api/plant';
import type { ActivityRecord, RoutineRecord } from '@shared/activities';
import type { MealType, NutritionMealReminder, NutritionWeightReminder } from '@shared/nutrition';
import type { PlantHomeSnapshot } from '@shared/myplant';
import { getTodaySaoPaulo } from '@shared/utils/timezone';
import { ReminderIcon } from './reminder-icons';
import { ReminderNotificationPreview } from './ReminderNotificationPreview';
import { ReminderPersonalizePanel } from './ReminderPersonalizePanel';
import type { RecurrenceDraft, ReminderDraftSlice } from './reminder-form-types';

const SOURCE_BADGE = {
  activity: { label: 'Atividade', className: 'reminder-source-badge reminder-source-badge--activity' },
  routine: { label: 'Rotina', className: 'reminder-source-badge reminder-source-badge--routine' },
  nutrition: { label: 'Alimentação', className: 'reminder-source-badge reminder-source-badge--nutrition' },
  system: { label: 'Treino', className: 'reminder-source-badge reminder-source-badge--training' },
  myplant: { label: 'MyPlant', className: 'reminder-source-badge reminder-source-badge--myplant' },
} as const;

type DerivedFilterKind = 'all' | 'activity' | 'routine' | 'nutrition' | 'training' | 'myplant';

const DERIVED_FILTER_LABELS: Record<Exclude<DerivedFilterKind, 'all'>, string> = {
  activity: 'Atividade',
  routine: 'Rotina',
  nutrition: 'Alimentação',
  training: 'Treino',
  myplant: 'MyPlant',
};

function derivedFilterKind(reminderId: string): Exclude<DerivedFilterKind, 'all'> {
  if (reminderId.startsWith('nutrition:')) return 'nutrition';
  if (reminderId.startsWith('system:myplant:')) return 'myplant';
  if (reminderId.startsWith('system:training:') || reminderId.startsWith('system:')) return 'training';
  if (reminderId.startsWith('routine:') || reminderId.startsWith('routine-item:')) return 'routine';
  return 'activity';
}

function derivedSourceBadge(reminderId: string): { label: string; className: string } | null {
  const kind = derivedFilterKind(reminderId);
  if (kind === 'training') return SOURCE_BADGE.system;
  if (kind === 'myplant') return SOURCE_BADGE.myplant;
  if (kind === 'nutrition') return SOURCE_BADGE.nutrition;
  if (kind === 'routine') return SOURCE_BADGE.routine;
  return SOURCE_BADGE.activity;
}

type DerivedReminderEditTarget = {
  to: string;
  state?: Record<string, unknown>;
  label: string;
  ariaLabel: string;
};

/** Navegação para o editor da origem (atividade, rotina, refeição ou plano). */
function derivedReminderEditTarget(reminderId: string): DerivedReminderEditTarget {
  if (reminderId.startsWith('system:myplant:')) {
    return {
      to: '/myplant',
      label: 'Abrir',
      ariaLabel: 'Abrir lembretes do MyPlant',
    };
  }

  if (reminderId.startsWith('system:training:')) {
    return {
      to: '/treino?ajustar=plano',
      label: 'Ajustar',
      ariaLabel: 'Ajustar lembrete no plano de treino',
    };
  }

  if (reminderId === 'nutrition:weight') {
    return {
      to: '/alimentacao?tab=progresso&acao=registrar-peso',
      label: 'Editar',
      ariaLabel: 'Editar lembrete de pesagem na Alimentação',
    };
  }

  if (reminderId.startsWith('nutrition:meal:')) {
    const meal = reminderId.split(':')[2];
    const search =
      meal && meal !== 'custom'
        ? `?tab=progresso&acao=ajustar-lembrete&refeicao=${encodeURIComponent(meal)}`
        : '?tab=progresso&acao=ajustar-lembrete';
    return {
      to: `/alimentacao${search}`,
      state: { focusMealReminder: meal ?? true },
      label: 'Editar',
      ariaLabel: 'Editar lembrete de refeição na Alimentação',
    };
  }

  if (reminderId.startsWith('routine-item:')) {
    const routineId = reminderId.split(':')[1];
    return {
      to: '/atividades?tab=rotinas',
      state: { editRoutineId: routineId, focusReminder: true },
      label: 'Editar',
      ariaLabel: 'Editar lembrete na rotina',
    };
  }

  const source = derivedReminderSource(reminderId);
  if (source?.kind === 'routine') {
    return {
      to: '/atividades?tab=rotinas',
      state: { editRoutineId: source.id, focusReminder: true },
      label: 'Editar',
      ariaLabel: 'Editar lembrete na rotina',
    };
  }
  if (source?.kind === 'activity') {
    return {
      to: '/atividades?tab=hoje',
      state: { editActivityId: source.id, focusReminder: true },
      label: 'Editar',
      ariaLabel: 'Editar lembrete na atividade',
    };
  }

  const fallback = reminderDeepLinkUrl(reminderId) ?? '/atividades';
  return {
    to: fallback,
    label: 'Abrir',
    ariaLabel: 'Abrir origem do lembrete',
  };
}

const REMINDER_DELETE_SKIP_KEY = 'evolyn:reminder-delete-skip-confirm';

function readSkipDeleteConfirm(): boolean {
  try {
    return localStorage.getItem(REMINDER_DELETE_SKIP_KEY) === '1';
  } catch {
    return false;
  }
}

function writeSkipDeleteConfirm(): void {
  try {
    localStorage.setItem(REMINDER_DELETE_SKIP_KEY, '1');
  } catch {
    /* ignore quota / private mode */
  }
}

const DAYS = [
  { value: 0, label: 'Dom' },
  { value: 1, label: 'Seg' },
  { value: 2, label: 'Ter' },
  { value: 3, label: 'Qua' },
  { value: 4, label: 'Qui' },
  { value: 5, label: 'Sex' },
  { value: 6, label: 'Sáb' },
] as const;

function emptyDraft(): Draft {
  return {
    id: null,
    title: '',
    message: '',
    recurrence: 'daily',
    onceDate: '',
    times: [localTimeKey()],
    weekdays: [],
    intervalMinutes: 60,
    intervalStart: '08:00',
    intervalEnd: '20:00',
    icon: 'neutral',
    color: 'neutral',
    sound: DEFAULT_REMINDER_SOUND,
    enabled: true,
    createdAt: '',
  };
}

interface Draft {
  id: string | null;
  title: string;
  message: string;
  recurrence: RecurrenceDraft;
  onceDate: string;
  times: string[];
  weekdays: number[];
  intervalMinutes: number;
  intervalStart: string;
  intervalEnd: string;
  icon: PersonalNotificationIcon;
  color: PersonalNotificationColor;
  sound: ReminderSoundId;
  enabled: boolean;
  createdAt: string;
}

function reminderToDraft(reminder: PersonalizedReminder): Draft {
  if (reminder.schedule.kind === 'once') {
    const date = new Date(reminder.schedule.at);
    const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
      .toISOString()
      .slice(0, 16);
    return {
      id: reminder.id,
      title: reminder.title,
      message: reminder.message,
      recurrence: 'once',
      onceDate: local.slice(0, 10),
      times: [local.slice(11, 16)],
      weekdays: [],
      intervalMinutes: 60,
      intervalStart: '08:00',
      intervalEnd: '20:00',
      icon: reminder.icon,
      color: reminder.color,
      sound: reminder.sound,
      enabled: reminder.enabled,
      createdAt: reminder.createdAt,
    };
  }
  const interval = reminder.schedule.interval;
  return {
    id: reminder.id,
    title: reminder.title,
    message: reminder.message,
    recurrence: interval
      ? 'interval'
      : reminder.schedule.weekdays.length === 7 ? 'daily' : 'weekdays',
    onceDate: '',
    times: reminder.schedule.times,
    weekdays: reminder.schedule.weekdays,
    intervalMinutes: interval?.minutes ?? 60,
    intervalStart: interval?.start ?? '08:00',
    intervalEnd: interval?.end ?? '20:00',
    icon: reminder.icon,
    color: reminder.color,
    sound: reminder.sound,
    enabled: reminder.enabled,
    createdAt: reminder.createdAt,
  };
}

export function ReminderCenter() {
  const { user } = useAuth();
  const { patchPreferences } = useUserPreferences();
  const { ensureCanEnableReminder, canDeliverReminders } = useEnsureReminderPermission();
  const unlockedPacks = listUnlockedReminderPacks(user?.cosmeticos?.desbloqueados);
  const syncOptions = {
    optOut: user?.preferencias?.notificacoes_opt_out ?? false,
    unlockedSoundPacks: unlockedPacks,
  };
  const reminders = useMemo(
    () => normalizePersonalizedReminders(user?.preferencias?.lembretes_personalizados),
    [user?.preferencias?.lembretes_personalizados],
  );
  const [activities, setActivities] = useState<ActivityRecord[]>([]);
  const [routines, setRoutines] = useState<RoutineRecord[]>([]);
  const [mealReminders, setMealReminders] = useState<NutritionMealReminder[]>([]);
  const [weightReminder, setWeightReminder] = useState<NutritionWeightReminder>();
  const [latestWeightDay, setLatestWeightDay] = useState<string | null>(null);
  const [skippedMealsToday, setSkippedMealsToday] = useState<MealType[]>([]);
  const [plant, setPlant] = useState<PlantHomeSnapshot | null>(null);
  const [derivedHydrated, setDerivedHydrated] = useState(() => !user);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<PersonalizedReminder | null>(null);
  const [skipConfirmChecked, setSkipConfirmChecked] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [colorFilter, setColorFilter] = useState<PersonalNotificationColor | 'all'>('all');
  const [iconFilter, setIconFilter] = useState<PersonalNotificationIcon | 'all'>('all');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [derivedFilter, setDerivedFilter] = useState<DerivedFilterKind>('all');
  const filtersPanelRef = useRef<HTMLDivElement | null>(null);

  const activeFilterCount =
    (colorFilter !== 'all' ? 1 : 0) + (iconFilter !== 'all' ? 1 : 0);

  useEffect(() => {
    if (!filtersOpen) return undefined;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (filtersPanelRef.current && target && !filtersPanelRef.current.contains(target)) {
        setFiltersOpen(false);
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [filtersOpen]);

  useEffect(() => {
    if (!user) {
      setDerivedHydrated(true);
      setPlant(null);
      setActivities([]);
      setRoutines([]);
      setMealReminders([]);
      setWeightReminder(undefined);
      setLatestWeightDay(null);
      setSkippedMealsToday([]);
      return undefined;
    }
    let cancelled = false;
    setDerivedHydrated(false);

    const loadDerived = () => {
      void Promise.all([
        listActivities().catch(() => [] as ActivityRecord[]),
        listRoutines().catch(() => [] as RoutineRecord[]),
        getNutritionProfile().catch(() => null),
        getWeightLogs(7).catch(() => null),
        getNutritionDay(getTodaySaoPaulo()).catch(() => null),
        getMyPlantHome().catch(() => null),
      ])
        .then(([nextActivities, nextRoutines, profile, weights, day, plantSnapshot]) => {
          if (cancelled) return;
          setActivities(nextActivities);
          setRoutines(nextRoutines);
          setMealReminders(profile?.preferences?.meal_reminders ?? []);
          setWeightReminder(profile?.preferences?.weight_reminder);
          setLatestWeightDay(weights?.latest?.day_key ?? null);
          setSkippedMealsToday(day?.skipped_meals ?? []);
          setPlant(plantSnapshot);
        })
        .finally(() => {
          if (!cancelled) setDerivedHydrated(true);
        });
    };

    loadDerived();
    const refresh = () => loadDerived();
    const refreshOnVisibility = () => {
      if (document.visibilityState === 'visible') refresh();
    };
    window.addEventListener('evolyn:nutrition-weight-updated', refresh);
    window.addEventListener('evolyn:nutrition-reminders-updated', refresh);
    window.addEventListener('evolyn:nutrition-meal-states-updated', refresh);
    window.addEventListener('evolyn:myplant-reminders-updated', refresh);
    document.addEventListener('visibilitychange', refreshOnVisibility);
    return () => {
      cancelled = true;
      window.removeEventListener('evolyn:nutrition-weight-updated', refresh);
      window.removeEventListener('evolyn:nutrition-reminders-updated', refresh);
      window.removeEventListener('evolyn:nutrition-meal-states-updated', refresh);
      window.removeEventListener('evolyn:myplant-reminders-updated', refresh);
      document.removeEventListener('visibilitychange', refreshOnVisibility);
    };
  }, [user]);

  const derivedReminders = useMemo(
    () => [
      ...deriveActivityReminders(activities, routines),
      ...deriveNutritionReminders(mealReminders, undefined, skippedMealsToday),
      ...deriveWeightReminder(weightReminder, latestWeightDay, getTodaySaoPaulo()),
      ...deriveTrainingReminder(user?.ab_training_profile_v2),
      ...deriveMyPlantReminder(plant?.settings, plant?.today),
    ],
    [
      activities,
      routines,
      mealReminders,
      weightReminder,
      latestWeightDay,
      skippedMealsToday,
      user?.ab_training_profile_v2,
      plant,
    ],
  );

  const derivedFilterOptions = useMemo(() => {
    const present = new Set<Exclude<DerivedFilterKind, 'all'>>();
    for (const reminder of derivedReminders) {
      present.add(derivedFilterKind(reminder.id));
    }
    const order: Array<Exclude<DerivedFilterKind, 'all'>> = [
      'activity',
      'routine',
      'nutrition',
      'training',
      'myplant',
    ];
    return order.filter((kind) => present.has(kind));
  }, [derivedReminders]);

  useEffect(() => {
    if (derivedFilter === 'all') return;
    if (!derivedFilterOptions.includes(derivedFilter)) {
      setDerivedFilter('all');
    }
  }, [derivedFilter, derivedFilterOptions]);

  const filteredDerivedReminders = useMemo(() => {
    if (derivedFilter === 'all') return derivedReminders;
    return derivedReminders.filter((reminder) => derivedFilterKind(reminder.id) === derivedFilter);
  }, [derivedReminders, derivedFilter]);

  const filteredReminders = useMemo(
    () =>
      reminders.filter((reminder) => {
        if (colorFilter !== 'all' && reminder.color !== colorFilter) return false;
        if (iconFilter !== 'all' && reminder.icon !== iconFilter) return false;
        return true;
      }),
    [reminders, colorFilter, iconFilter],
  );

  const usedColors = useMemo(() => {
    const ids = new Set(reminders.map((item) => item.color));
    return PERSONAL_NOTIFICATION_COLORS.filter((entry) => ids.has(entry.id));
  }, [reminders]);

  const usedIcons = useMemo(() => {
    const ids = new Set(reminders.map((item) => item.icon));
    return PERSONAL_NOTIFICATION_ICONS.filter((entry) => ids.has(entry.id));
  }, [reminders]);

  const closeForm = () => {
    setEditing(false);
    setDraft(emptyDraft());
    setError('');
  };

  const openCreate = () => {
    setDraft(emptyDraft());
    setError('');
    setEditing(true);
  };

  const openEdit = (reminder: PersonalizedReminder) => {
    setDraft(reminderToDraft(reminder));
    setError('');
    setEditing(true);
  };

  const buildReminder = (): PersonalizedReminder | null => {
    const title = draft.title.trim();
    const intervalTimes = draft.recurrence === 'interval'
      ? generateReminderIntervalTimes(
          draft.intervalStart,
          draft.intervalEnd,
          draft.intervalMinutes,
        )
      : [];
    const times = draft.recurrence === 'interval'
      ? intervalTimes
      : normalizeReminderTimes(draft.times);
    if (!title) {
      setError('Informe um título.');
      return null;
    }
    if (times.length === 0) {
      setError(draft.recurrence === 'interval'
        ? 'Confira o intervalo e a janela diária (o fim é exclusivo).'
        : 'Adicione pelo menos um horário.');
      return null;
    }

    let schedule: PersonalizedReminder['schedule'];
    if (draft.recurrence === 'once') {
      const at = buildOnceScheduleAt(draft.onceDate, times[0]);
      if (!at) {
        setError(
          draft.onceDate
            ? 'Escolha uma data e horário futuros.'
            : 'Escolha um horário válido para o aviso único.',
        );
        return null;
      }
      schedule = { kind: 'once', at: at.toISOString() };
    } else {
      const weekdays =
        draft.recurrence === 'daily'
          ? DAYS.map(({ value }) => value)
          : normalizeReminderWeekdays(draft.weekdays);
      if (weekdays.length === 0) {
        setError('Escolha pelo menos um dia da semana.');
        return null;
      }
      schedule = {
        kind: 'recurring',
        times,
        weekdays,
        ...(draft.recurrence === 'interval'
          ? {
              interval: {
                minutes: draft.intervalMinutes,
                start: draft.intervalStart,
                end: draft.intervalEnd,
              },
            }
          : {}),
      };
    }

    const now = new Date().toISOString();
    return {
      version: PERSONAL_NOTIFICATION_VERSION,
      id: draft.id ?? crypto.randomUUID(),
      title,
      message: draft.message.trim(),
      icon: draft.icon,
      color: draft.color,
      sound: draft.sound,
      schedule,
      enabled: draft.enabled,
      createdAt: draft.createdAt || now,
      updatedAt: now,
    };
  };

  const save = async () => {
    const reminder = buildReminder();
    if (!reminder) return;
    if (reminder.enabled) {
      const ok = await ensureCanEnableReminder();
      if (!ok) {
        setError('Ative as notificações para receber este aviso.');
        return;
      }
    }
    setSaving(true);
    setError('');
    try {
      const next = draft.id
        ? reminders.map((item) => (item.id === draft.id ? reminder : item))
        : [...reminders, reminder];
      await patchPreferences({ lembretes_personalizados: next });

      const optOut = syncOptions.optOut;
      let finalPermission = await notificationScheduler.permissionState();
      if (!optOut && finalPermission === 'prompt') {
        finalPermission = await notificationScheduler.requestPermission();
      }
      if (!optOut && finalPermission === 'granted') {
        await notificationScheduler.sync(next, syncOptions);
      } else if (!optOut) {
        await notificationScheduler.sync(next, { ...syncOptions, optOut: true });
      }

      showGameToast(draft.id ? 'Notificação atualizada.' : 'Notificação programada.', {
        variant: 'success',
      });
      if (!optOut && (finalPermission === 'denied' || finalPermission === 'unsupported')) {
        showGameToast('Alerta salvo. Ative as notificações do dispositivo para recebê-lo.', {
          variant: 'info',
        });
      }
      closeForm();
    } catch {
      setError('Não foi possível salvar ou programar o alerta. Tente novamente.');
    } finally {
      setSaving(false);
    }
  };

  const replace = async (next: PersonalizedReminder[]) => {
    await patchPreferences({ lembretes_personalizados: next });
    const optOut = syncOptions.optOut;
    await notificationScheduler.sync(next, { ...syncOptions, optOut });
  };

  const toggleEnabled = async (reminder: PersonalizedReminder) => {
    const turningOn = !reminder.enabled;
    if (turningOn) {
      const ok = await ensureCanEnableReminder();
      if (!ok) return;
    }
    const next = reminders.map((item) => {
      if (item.id !== reminder.id) return item;
      if (turningOn && item.schedule.kind === 'once') {
        return rescheduleOnceReminderIfSpent(item);
      }
      return { ...item, enabled: !item.enabled, updatedAt: new Date().toISOString() };
    });
    await selectionHaptic();
    await replace(next);
  };

  const applyDraftPatch = (patch: Partial<ReminderDraftSlice>) => {
    setDraft((current) => {
      const next = { ...current, ...patch };
      if (next.recurrence === 'once') {
        const time = next.times[0] ?? '';
        if (time) {
          const minDate = minOnceDateKeyForTime(time);
          if (next.onceDate && next.onceDate < minDate) {
            next.onceDate = minDate;
          }
        } else {
          next.onceDate = '';
        }
      }
      return next;
    });
  };

  const remove = async (
    reminder: PersonalizedReminder,
    options?: { rememberSkip?: boolean },
  ) => {
    if (deletingId) return;
    setDeletingId(reminder.id);
    const index = reminders.findIndex((item) => item.id === reminder.id);
    const next = reminders.filter((item) => item.id !== reminder.id);
    try {
      // replace → patchPreferences + sync(next). No nativo, sync já cancela
      // todos os personalizados pendentes e reagenda só os restantes.
      await replace(next);
    } catch {
      showGameToast('Não foi possível excluir o lembrete.', { variant: 'error' });
      setDeletingId(null);
      return;
    }

    // Limpeza residual (ex.: chaves web). Falha aqui ≠ falha da exclusão.
    try {
      await notificationScheduler.cancel(reminder.id);
    } catch {
      /* sync já refletiu a lista; cancel é best-effort */
    }

    if (options?.rememberSkip) writeSkipDeleteConfirm();
    showGameToast('Lembrete excluído', {
      variant: 'info',
      duration: 5000,
      actionLabel: 'Desfazer',
      onAction: () => {
        void (async () => {
          try {
            const restored = [...next];
            const insertAt = index >= 0 ? index : restored.length;
            restored.splice(insertAt, 0, reminder);
            await replace(restored);
          } catch {
            showGameToast('Não foi possível restaurar o lembrete.', { variant: 'error' });
          }
        })();
      },
    });
    setPendingDelete(null);
    setSkipConfirmChecked(false);
    setDeletingId(null);
  };

  const requestRemove = (reminder: PersonalizedReminder) => {
    if (readSkipDeleteConfirm()) {
      void remove(reminder);
      return;
    }
    setSkipConfirmChecked(false);
    setPendingDelete(reminder);
  };

  return (
    <section className="personal-notifications">
      <header className="personal-notifications__header">
        <div>
          <h2 className="game-section-title flex items-center gap-2">
            <BellRing size={17} aria-hidden /> Lembretes personalizados
          </h2>
          {!editing ? (
            <p>
              Crie avisos para lembrar do que fizer sentido. Eles só notificam; não criam atividade,
              conclusão ou recompensa. Para receber lembrete de uma atividade, configure a agenda
              dela em Hoje.
            </p>
          ) : null}
          {!canDeliverReminders ? (
            <p className="mt-1 text-xs font-semibold text-amber-700">
              Ative as notificações para receber estes avisos.
            </p>
          ) : null}
        </div>
      </header>

      <div className="personal-notifications__composer">
        {!editing && (
          <button type="button" onClick={openCreate} className="personal-notifications__create">
            <Plus size={18} aria-hidden />
            Novo lembrete
          </button>
        )}

        {editing && (
          <div
            className="personal-notification-form personal-notification-form--flat"
            aria-label="Configurar notificação"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-extrabold text-stone-800">
                {draft.id ? 'Editar lembrete' : 'Novo lembrete'}
              </p>
              <button
                type="button"
                onClick={closeForm}
                className="personal-notifications__add"
                aria-label="Fechar formulário"
              >
                <X size={19} aria-hidden />
              </button>
            </div>
            <ReminderNotificationPreview
              draft={draft}
              unlockedPacks={unlockedPacks}
              onChange={applyDraftPatch}
              titleInvalid={Boolean(error) && !draft.title.trim()}
              errorId={error ? 'personal-notification-error' : undefined}
            />

            <ReminderPersonalizePanel
              draft={draft}
              onChange={applyDraftPatch}
            />

            {error && (
              <p
                id="personal-notification-error"
                role="alert"
                className="personal-notification-form__error"
              >
                {error}
              </p>
            )}
            <div className="personal-notification-form__actions">
              <button type="button" onClick={closeForm}>
                Cancelar
              </button>
              <button type="button" disabled={saving} onClick={() => void save()}>
                {saving ? 'Salvando…' : draft.id ? 'Salvar alterações' : 'Programar'}
              </button>
            </div>
          </div>
        )}
      </div>

      <div
        className={`personal-notifications__list${editing && reminders.length > 0 ? ' personal-notifications__list--separated' : ''}`}
      >
        {editing && reminders.length > 0 ? (
          <p className="personal-notifications__list-label">Seus lembretes</p>
        ) : null}
        {reminders.length > 0 && (usedColors.length > 1 || usedIcons.length > 1) ? (
          <div className="reminder-list-filters" ref={filtersPanelRef}>
            <button
              type="button"
              className={`reminder-list-filters__toggle${filtersOpen ? ' is-open' : ''}${activeFilterCount > 0 ? ' has-active' : ''}`}
              aria-expanded={filtersOpen}
              aria-controls="reminder-filters-panel"
              onClick={() => setFiltersOpen((open) => !open)}
            >
              <Filter size={15} aria-hidden />
              Filtros
              {activeFilterCount > 0 ? (
                <span className="reminder-list-filters__badge" aria-label={`${activeFilterCount} ativos`}>
                  {activeFilterCount}
                </span>
              ) : null}
              <ChevronDown size={16} className="reminder-list-filters__chevron" aria-hidden />
            </button>
            {filtersOpen ? (
              <div id="reminder-filters-panel" className="reminder-list-filters__panel" aria-label="Filtrar lembretes">
                {usedColors.length > 1 ? (
                  <div className="reminder-list-filters__row" role="group" aria-label="Filtrar por cor">
                    <span className="reminder-list-filters__label">Cor</span>
                    <div className="reminder-list-filters__chips">
                      <button
                        type="button"
                        className={`reminder-list-filters__chip${colorFilter === 'all' ? ' is-on' : ''}`}
                        aria-pressed={colorFilter === 'all'}
                        onClick={() => setColorFilter('all')}
                      >
                        Todas
                      </button>
                      {usedColors.map((entry) => (
                        <button
                          key={entry.id}
                          type="button"
                          className={`reminder-list-filters__swatch${colorFilter === entry.id ? ' is-on' : ''}`}
                          style={{ '--reminder-filter-color': entry.hex } as CSSProperties}
                          title={entry.label}
                          aria-label={entry.label}
                          aria-pressed={colorFilter === entry.id}
                          onClick={() =>
                            setColorFilter((current) => (current === entry.id ? 'all' : entry.id))
                          }
                        />
                      ))}
                    </div>
                  </div>
                ) : null}
                {usedIcons.length > 1 ? (
                  <div className="reminder-list-filters__row" role="group" aria-label="Filtrar por ícone">
                    <span className="reminder-list-filters__label">Ícone</span>
                    <div className="reminder-list-filters__chips">
                      <button
                        type="button"
                        className={`reminder-list-filters__chip${iconFilter === 'all' ? ' is-on' : ''}`}
                        aria-pressed={iconFilter === 'all'}
                        onClick={() => setIconFilter('all')}
                      >
                        Todos
                      </button>
                      {usedIcons.map((entry) => (
                        <button
                          key={entry.id}
                          type="button"
                          className={`reminder-list-filters__icon${iconFilter === entry.id ? ' is-on' : ''}`}
                          title={entry.label}
                          aria-label={entry.label}
                          aria-pressed={iconFilter === entry.id}
                          onClick={() =>
                            setIconFilter((current) => (current === entry.id ? 'all' : entry.id))
                          }
                        >
                          <ReminderIcon icon={entry.id} size={14} />
                        </button>
                      ))}
                    </div>
                  </div>
                ) : null}
                {activeFilterCount > 0 ? (
                  <button
                    type="button"
                    className="reminder-list-filters__clear"
                    onClick={() => {
                      setColorFilter('all');
                      setIconFilter('all');
                    }}
                  >
                    Limpar filtros
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}
        {reminders.length === 0 && !editing && (
          <div className="personal-notifications__empty">
            <BellRing size={24} aria-hidden />
            <p>Nenhum alerta pessoal programado.</p>
            <small>Crie quando quiser receber um toque do Evolyn.</small>
          </div>
        )}
        {filteredReminders.length === 0 && reminders.length > 0 ? (
          <p className="reminder-list-filters__empty">Nenhum lembrete com este filtro.</p>
        ) : null}
        {filteredReminders.map((reminder) => (
          <article
            key={reminder.id}
            className={`personal-notification-card personal-notification-card--${reminder.color}`}
          >
            <button
              type="button"
              className="personal-notification-card__hit"
              onClick={() => openEdit(reminder)}
              aria-label={`Abrir ${reminder.title}`}
            >
              <span className="personal-notification-card__icon" aria-hidden>
                <ReminderIcon icon={reminder.icon} />
              </span>
              <span className="personal-notification-card__content">
                <strong>{reminder.title}</strong>
                <small>{summarizePersonalNotificationSchedule(reminder)}</small>
              </span>
            </button>
            <button
              type="button"
              role="switch"
              aria-label={`${reminder.enabled ? 'Desativar' : 'Ativar'} ${reminder.title}`}
              aria-checked={reminder.enabled}
              onClick={() => void toggleEnabled(reminder)}
              className="personal-notification-card__switch"
            >
              <span />
            </button>
            <button
              type="button"
              onClick={() => openEdit(reminder)}
              className="personal-notification-card__action"
              aria-label={`Editar ${reminder.title}`}
            >
              <Pencil size={15} aria-hidden />
            </button>
            <button
              type="button"
              onClick={() => requestRemove(reminder)}
              disabled={deletingId === reminder.id}
              className="personal-notification-card__action personal-notification-card__action--danger"
              aria-label={`Excluir ${reminder.title}`}
            >
              <Trash2 size={15} aria-hidden />
            </button>
          </article>
        ))}
      </div>

      {!derivedHydrated || derivedReminders.length > 0 ? (
        <div className="personal-notifications__list personal-notifications__list--derived">
          <p className="personal-notifications__list-label">Lembretes derivados</p>
          {!derivedHydrated ? (
            <div
              className="derived-reminders-loading"
              role="status"
              aria-live="polite"
              aria-busy="true"
            >
              <p className="derived-reminders-loading__status">
                <LoaderCircle className="is-spinning" aria-hidden size={16} strokeWidth={2.6} />
                Carregando lembretes derivados…
              </p>
              <span className="derived-reminders-loading__card" aria-hidden />
              <span className="derived-reminders-loading__card" aria-hidden />
              <span className="derived-reminders-loading__card" aria-hidden />
            </div>
          ) : (
            <>
              {derivedFilterOptions.length > 1 ? (
                <div
                  className="derived-reminder-filters"
                  role="tablist"
                  aria-label="Filtrar lembretes derivados"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={derivedFilter === 'all'}
                    className={`derived-reminder-filters__chip${derivedFilter === 'all' ? ' is-on' : ''}`}
                    onClick={() => setDerivedFilter('all')}
                  >
                    Todos
                  </button>
                  {derivedFilterOptions.map((kind) => (
                    <button
                      key={kind}
                      type="button"
                      role="tab"
                      aria-selected={derivedFilter === kind}
                      className={`derived-reminder-filters__chip${derivedFilter === kind ? ' is-on' : ''}`}
                      onClick={() => setDerivedFilter(kind)}
                    >
                      {DERIVED_FILTER_LABELS[kind]}
                    </button>
                  ))}
                </div>
              ) : null}
              {filteredDerivedReminders.length === 0 ? (
                <p className="derived-reminder-filters__empty">Nenhum lembrete neste filtro.</p>
              ) : null}
              {filteredDerivedReminders.map((reminder) => {
                const badge = derivedSourceBadge(reminder.id);
                const editTarget = derivedReminderEditTarget(reminder.id);
                return (
                  <article
                    key={reminder.id}
                    className={`personal-notification-card personal-notification-card--derived personal-notification-card--${reminder.color}`}
                  >
                    <div className="personal-notification-card__hit personal-notification-card__hit--static">
                      <span className="personal-notification-card__content personal-notification-card__content--derived">
                        <span className="personal-notification-card__derived-head">
                          <strong className="personal-notification-card__derived-title">{reminder.title}</strong>
                          {badge ? <span className={badge.className}>{badge.label}</span> : null}
                        </span>
                        <small>{summarizePersonalNotificationSchedule(reminder)}</small>
                      </span>
                    </div>
                    <Link
                      to={editTarget.to}
                      state={editTarget.state}
                      className="personal-notification-card__cta"
                      aria-label={editTarget.ariaLabel}
                    >
                      {editTarget.label}
                    </Link>
                  </article>
                );
              })}
            </>
          )}
        </div>
      ) : null}

      <Modal
        open={Boolean(pendingDelete)}
        onClose={() => {
          if (deletingId) return;
          setPendingDelete(null);
          setSkipConfirmChecked(false);
        }}
        labelledBy="reminder-delete-title"
        describedBy="reminder-delete-desc"
        role="alertdialog"
        autoFocus={false}
        disableDismiss={Boolean(deletingId)}
      >
        <div className="reminder-delete-confirm p-4">
          <h2 id="reminder-delete-title" className="text-base font-extrabold text-stone-800">
            Excluir lembrete?
          </h2>
          <p id="reminder-delete-desc" className="mt-1 text-sm font-semibold text-stone-600">
            Você deixará de receber este aviso.
            {pendingDelete?.title ? (
              <>
                {' '}
                <span className="font-extrabold text-stone-800">“{pendingDelete.title}”</span>
              </>
            ) : null}
          </p>
          <label className="reminder-delete-confirm__skip mt-3 flex items-start gap-2 text-sm font-semibold text-stone-700">
            <input
              type="checkbox"
              className="mt-0.5"
              checked={skipConfirmChecked}
              onChange={(event) => setSkipConfirmChecked(event.target.checked)}
              disabled={Boolean(deletingId)}
            />
            <span>Não perguntar novamente neste dispositivo</span>
          </label>
          <div className="mt-4 flex justify-end gap-2">
            <GameButton
              variant="ghost"
              size="sm"
              disabled={Boolean(deletingId)}
              onClick={() => {
                setPendingDelete(null);
                setSkipConfirmChecked(false);
              }}
            >
              Cancelar
            </GameButton>
            <GameButton
              variant="danger"
              size="sm"
              disabled={!pendingDelete || Boolean(deletingId)}
              onClick={() => {
                if (!pendingDelete) return;
                void remove(pendingDelete, { rememberSkip: skipConfirmChecked });
              }}
            >
              Excluir
            </GameButton>
          </div>
        </div>
      </Modal>
    </section>
  );
}
