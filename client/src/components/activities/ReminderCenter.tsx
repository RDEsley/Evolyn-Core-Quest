import { useMemo, useRef, useState } from 'react';
import { BellRing, Pencil, Plus, Trash2 } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { useConfirmation } from '@/context/confirmation-dialog-context';
import { useUserPreferences } from '@/hooks/useUserPreferences';
import { useEnsureReminderPermission } from '@/hooks/useEnsureReminderPermission';
import { notificationScheduler } from '@/lib/platform/notification-scheduler';
import { selectionHaptic } from '@/lib/platform/native-runtime';
import { showGameToast } from '@/lib/game-toast';
import { AppSurface } from '@/components/ui/AppSurface';
import { Modal } from '@/components/ui/Modal';
import { GameButton } from '@/components/ui/GameButton';
import { GameSwitch } from '@/components/ui/GameSwitch';
import {
  PERSONAL_NOTIFICATION_VERSION,
  generateReminderIntervalTimes,
  summarizePersonalNotificationSchedule,
  normalizePersonalizedReminders,
  normalizeReminderTimes,
  normalizeReminderWeekdays,
  sortRemindersByPriority,
  buildOnceScheduleAt,
  localTimeKey,
  minOnceDateKeyForTime,
  rescheduleOnceReminderIfSpent,
  type PersonalNotificationColor,
  type PersonalNotificationIcon,
  type PersonalizedReminder,
} from '@shared/reminders';
import { DEFAULT_REMINDER_SOUND, listUnlockedReminderPacks, type ReminderSoundId } from '@shared/reminder-sounds';
import type { ActivityRecord } from '@shared/activities';
import { DerivedNotificationCenter } from './DerivedNotificationCenter';
import { ReminderIcon } from './reminder-icons';
import { ReminderNotificationPreview } from './ReminderNotificationPreview';
import { ReminderPersonalizePanel } from './ReminderPersonalizePanel';
import type { RecurrenceDraft, ReminderDraftSlice } from './reminder-form-types';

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

export function ReminderCenter({
  activities,
  updateActivity,
}: {
  activities: ActivityRecord[];
  updateActivity: (id: string, body: Record<string, unknown>) => Promise<ActivityRecord>;
}) {
  const { user } = useAuth();
  const { persistPreferencesStrict } = useUserPreferences();
  const { ensureCanEnableReminder } = useEnsureReminderPermission();
  const { confirmAction } = useConfirmation();
  const unlockedPacks = listUnlockedReminderPacks(user?.cosmeticos?.desbloqueados);
  const reminders = useMemo(
    () => normalizePersonalizedReminders(user?.preferencias?.lembretes_personalizados),
    [user?.preferencias?.lembretes_personalizados],
  );
  const sortedReminders = useMemo(() => sortRemindersByPriority(reminders), [reminders]);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<PersonalizedReminder | null>(null);
  const [skipConfirmChecked, setSkipConfirmChecked] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const baselineDraft = useRef<Draft>(emptyDraft());

  const closeForm = async (force = false) => {
    if (saving && !force) return;
    if (!force && JSON.stringify(draft) !== JSON.stringify(baselineDraft.current)
      && !(await confirmAction({
        title: 'Descartar notificação?',
        description: 'As alterações deste aviso ainda não foram salvas.',
        confirmLabel: 'Descartar',
        variant: 'destructive',
      }))) return;
    setEditing(false);
    setDraft(emptyDraft());
    baselineDraft.current = emptyDraft();
    setError('');
  };

  const openCreate = () => {
    const next = emptyDraft();
    baselineDraft.current = next;
    setDraft(next);
    setError('');
    setEditing(true);
  };

  const openEdit = (reminder: PersonalizedReminder) => {
    const next = reminderToDraft(reminder);
    baselineDraft.current = next;
    setDraft(next);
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
      await persistPreferencesStrict({ lembretes_personalizados: next });

      showGameToast(draft.id ? 'Notificação atualizada.' : 'Notificação criada.', {
        variant: 'success',
      });
      closeForm(true);
    } catch {
      setError('Não foi possível salvar ou programar o alerta. Tente novamente.');
    } finally {
      setSaving(false);
    }
  };

  const replace = async (next: PersonalizedReminder[]) => {
    await persistPreferencesStrict({ lembretes_personalizados: next });
  };

  const toggleEnabled = async (reminder: PersonalizedReminder) => {
    if (togglingId) return;
    setTogglingId(reminder.id);
    const turningOn = !reminder.enabled;
    try {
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
      await replace(next);
      void selectionHaptic();
    } catch {
      showGameToast('Não foi possível atualizar a notificação.', { variant: 'error' });
    } finally {
      setTogglingId(null);
    }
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
      // A fila global sincroniza personalizados e notificações derivadas em conjunto.
      await replace(next);
    } catch {
      showGameToast('Não foi possível excluir a notificação.', { variant: 'error' });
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
    showGameToast('Notificação removida', {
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
            showGameToast('Não foi possível restaurar a notificação.', { variant: 'error' });
          }
        })();
      },
    });
    setPendingDelete(null);
    setSkipConfirmChecked(false);
    setDeletingId(null);
    if (draft.id === reminder.id) closeForm(true);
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
    <>
    <div className="notification-centers">
    <section className="personal-notifications">
      <header className="personal-notifications__header">
        <div>
          <h2 className="game-section-title flex items-center gap-2">
            <BellRing size={17} aria-hidden /> Minhas notificações
          </h2>
          {!editing ? (
            <p>
              Crie avisos para lembrar do que fizer sentido. Eles apenas notificam e te ajudam a lembrar.
            </p>
          ) : null}

        </div>
      </header>

      <div className="personal-notifications__composer">
        {!editing && (
          <button type="button" onClick={openCreate} className="personal-notifications__create">
            <Plus size={18} aria-hidden />
            Nova notificação
          </button>
        )}

        {editing && (
          <AppSurface
            open={editing}
            onClose={closeForm}
            labelledBy="personal-notification-editor-title"
            className="personal-notification-workspace"
            coverBottomNav
            showCloseButton
          >
          <div
            className="personal-notification-form personal-notification-form--flat"
            aria-label="Configurar notificação"
          >
            <div className="personal-notification-editor__heading">
              <h2 id="personal-notification-editor-title" className="text-sm font-extrabold text-stone-800">
                {draft.id ? 'Editar notificação' : 'Nova notificação'}
              </h2>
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
              <button type="button" onClick={() => closeForm()}>
                Cancelar
              </button>
              <button type="button" disabled={saving} onClick={() => void save()}>
              {saving ? 'Salvando…' : draft.id ? 'Salvar alterações' : 'Criar notificação'}
              </button>
            </div>
            {draft.id ? (
              <button
                type="button"
                className="personal-notification-editor__delete"
                disabled={Boolean(deletingId)}
                onClick={() => {
                  const reminder = reminders.find((item) => item.id === draft.id);
                  if (reminder) requestRemove(reminder);
                }}
              >
                <Trash2 size={15} aria-hidden /> Excluir notificação
              </button>
            ) : null}
          </div>
          </AppSurface>
        )}
      </div>

      <div
        className={`personal-notifications__list${editing && reminders.length > 0 ? ' personal-notifications__list--separated' : ''}`}
      >
        {editing && reminders.length > 0 ? (
          <p className="personal-notifications__list-label">Suas notificações</p>
        ) : null}
        {reminders.length === 0 && !editing && (
          <div className="personal-notifications__empty">
            <BellRing size={24} aria-hidden />
            <p>Nenhuma notificação pessoal programada.</p>
            <small>Crie um aviso para algo importante na sua rotina.</small>
          </div>
        )}
        {sortedReminders.map((reminder) => (
          <article
            key={reminder.id}
            className={`personal-notification-card personal-notification-card--${reminder.color}${reminder.enabled ? '' : ' is-disabled'}`}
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
                <small>{reminder.enabled ? summarizePersonalNotificationSchedule(reminder) : `Desativada · ${summarizePersonalNotificationSchedule(reminder)}`}</small>
              </span>
            </button>
            <GameSwitch checked={reminder.enabled} disabled={Boolean(togglingId)} ariaLabel={`${reminder.enabled ? 'Desativar' : 'Ativar'} ${reminder.title}`} onCheckedChange={() => void toggleEnabled(reminder)} />
            <button
              type="button"
              onClick={() => openEdit(reminder)}
              className="personal-notification-card__action"
              aria-label={`Editar ${reminder.title}`}
              title={`Editar ${reminder.title}`}
            >
              <Pencil size={18} aria-hidden />
            </button>
          </article>
        ))}
      </div>
    </section>
      <DerivedNotificationCenter activities={activities} updateActivity={updateActivity} />
    </div>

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
            Excluir notificação?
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
          <div className="reminder-delete-confirm__skip mt-3 flex items-center justify-between gap-3 text-sm font-semibold text-stone-700">
            <span>Não perguntar novamente neste dispositivo</span>
            <GameSwitch
              checked={skipConfirmChecked}
              onCheckedChange={setSkipConfirmChecked}
              ariaLabel="Não perguntar novamente neste dispositivo"
              disabled={Boolean(deletingId)}
            />
          </div>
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
    </>
  );
}
