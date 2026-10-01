import { useEffect, useMemo, useRef, useState } from 'react';
import { CalendarDays, Clock3, Pencil, Tag, Trash2 } from 'lucide-react';
import { AppSurface } from '@/components/ui/AppSurface';
import { GameButton } from '@/components/ui/GameButton';
import { GameSwitch } from '@/components/ui/GameSwitch';
import { showGameToast } from '@/lib/game-toast';
import { PickerField } from '@/components/ui/PickerField';
import { useConfirmation } from '@/context/confirmation-dialog-context';
import type { ActivityLogRecord, ActivityOccurrence, ActivityRecord, ActivitySchedule } from '@shared/activities';
import { ACTIVITY_CATEGORIES, ACTIVITY_NAME_MAX } from '@shared/activities';
import { formatActivityMetaPointsLabel, formatActivityXpLabel } from '@shared/economy/activity-xp-label';

const WEEKDAYS = [
  { value: 0, label: 'D' },
  { value: 1, label: 'S' },
  { value: 2, label: 'T' },
  { value: 3, label: 'Q' },
  { value: 4, label: 'Q' },
  { value: 5, label: 'S' },
  { value: 6, label: 'S' },
] as const;

function scheduleLabel(activity: ActivityRecord): string {
  const schedule = activity.schedule;
  if (!schedule || schedule.kind === 'unscheduled') return 'Qualquer horário';
  if (schedule.kind === 'daily') return 'Todos os dias';
  if (schedule.weekdays?.length) {
    const labels = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
    return schedule.weekdays.map((d) => labels[d] ?? '?').join(', ');
  }
  return 'Agendada';
}

export function ActivityDetailsSheet({
  open,
  occurrence,
  activity,
  activityXpToday = 0,
  activityPointsToday = 0,
  todayLogs = [],
  onClose,
  onConfirm,
  onSave,
  onArchive,
}: {
  open: boolean;
  occurrence: ActivityOccurrence | null;
  activity: ActivityRecord | null;
  activityXpToday?: number;
  activityPointsToday?: number;
  todayLogs?: ActivityLogRecord[];
  onClose: () => void;
  onConfirm: (payload: { kind: 'full' | 'minimum'; note?: string; value?: number; unit?: string | null }) => void;
  onSave: (id: string, body: Record<string, unknown>) => Promise<unknown>;
  onArchive: (id: string) => void;
}) {
  const [mode, setMode] = useState<'view' | 'edit'>('view');
  const [note, setNote] = useState('');
  const [value, setValue] = useState('');
  const [minimum, setMinimum] = useState(false);
  const [name, setName] = useState('');
  const [category, setCategory] = useState(activity?.category ?? 'mente');
  const [days, setDays] = useState<number[]>([]);
  const [flexible, setFlexible] = useState(true);
  const [time, setTime] = useState('');
  const [timeChanged, setTimeChanged] = useState(false);
  const [scheduleChanged, setScheduleChanged] = useState(false);
  const [saving, setSaving] = useState(false);
  const { confirmAction } = useConfirmation();
  const activityRef = useRef(activity);

  useEffect(() => {
    activityRef.current = activity;
  }, [activity]);

  useEffect(() => {
    const currentActivity = activityRef.current;
    if (!open || !currentActivity) return;
    setMode('view');
    setNote('');
    setValue('');
    setMinimum(false);
    setName(currentActivity.name);
    setCategory(currentActivity.category);
    const schedule = currentActivity.schedule;
    const isFlex = !schedule || schedule.kind === 'unscheduled';
    setFlexible(isFlex);
    setDays(schedule?.weekdays?.length ? [...schedule.weekdays] : schedule?.kind === 'daily' ? [0, 1, 2, 3, 4, 5, 6] : []);
    setTime(schedule?.times?.[0] ?? '');
    setTimeChanged(false);
    setScheduleChanged(false);
  }, [open, activity?.id]);

  const categoryLabel = useMemo(
    () => ACTIVITY_CATEGORIES.find((entry) => entry.id === activity?.category)?.label ?? 'Outro',
    [activity?.category],
  );

  if (!occurrence || !activity) return null;

  const editHasChanges =
    name !== activity.name ||
    category !== activity.category ||
    scheduleChanged ||
    timeChanged;
  const hasUnsubmittedLog = Boolean(note.trim() || value.trim() || minimum);
  const requestClose = async () => {
    if (saving) return;
    if ((mode === 'edit' && editHasChanges) || (mode === 'view' && hasUnsubmittedLog)) {
      if (!(await confirmAction({
        title: 'Descartar alterações?',
        description: 'As alterações ainda não salvas nesta atividade serão perdidas.',
        confirmLabel: 'Descartar',
        variant: 'destructive',
      }))) return;
    }
    onClose();
  };
  const cancelEdit = async () => {
    if (editHasChanges && !(await confirmAction({
      title: 'Descartar alterações?',
      description: 'As mudanças desta atividade ainda não foram salvas.',
      confirmLabel: 'Descartar',
      variant: 'destructive',
    }))) return;
    setName(activity.name);
    setCategory(activity.category);
    const schedule = activity.schedule;
    setFlexible(!schedule || schedule.kind === 'unscheduled');
    setDays(schedule?.weekdays?.length ? [...schedule.weekdays] : schedule?.kind === 'daily' ? [0, 1, 2, 3, 4, 5, 6] : []);
    setTime(schedule?.times?.[0] ?? '');
    setTimeChanged(false);
    setScheduleChanged(false);
    setMode('view');
  };

  const submitEdit = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const scheduled = !flexible && days.length > 0;
      const kind: ActivitySchedule['kind'] = activity.schedule?.kind === 'once' && !flexible
        ? 'once'
        : scheduled
          ? days.length === 7
            ? 'daily'
            : 'weekdays'
          : 'unscheduled';
      const nextSchedule = scheduleChanged
        ? {
            ...activity.schedule,
            kind,
            times: timeChanged
              ? (time ? [time] : [])
              : [...(activity.schedule?.times ?? [])],
            weekdays: kind === 'weekdays' ? days : [],
            period: activity.schedule?.period ?? null,
            once_at: kind === 'once' ? activity.schedule?.once_at ?? null : null,
          }
        : activity.schedule;
      await onSave(activity.id, {
        name: name.trim().slice(0, ACTIVITY_NAME_MAX) || activity.name,
        category,
        schedule: nextSchedule,
      });
      setMode('view');
      onClose();
    } catch (error) {
      showGameToast(error instanceof Error ? error.message : 'Não foi possível salvar a atividade.', {
        variant: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  const timeLabel = activity.schedule?.times?.length ? activity.schedule.times.join(' · ') : 'Sem horário fixo';

  return (
    <AppSurface open={open} onClose={requestClose} labelledBy="activity-details-title" className="activity-details-workspace" coverBottomNav showCloseButton closeButtonLabel="Fechar detalhes">
      <div className="activity-details-workspace__content">
        <div className="activity-details-header">
          <h2 id="activity-details-title" className="game-section-title activity-details-header__title">
            {mode === 'edit' ? 'Editar atividade' : occurrence.name}
          </h2>
        </div>

        {mode === 'view' ? (
          <>
            <div className="activity-details-chips" role="list">
              <span className="activity-details-chip" role="listitem">
                <Tag size={15} aria-hidden />
                {categoryLabel}
              </span>
              <span className="activity-details-chip" role="listitem">
                <CalendarDays size={15} aria-hidden />
                {scheduleLabel(activity)}
              </span>
              <span className="activity-details-chip" role="listitem">
                <Clock3 size={15} aria-hidden />
                {timeLabel}
              </span>
              <span
                className={`activity-details-chip activity-details-chip--status is-${occurrence.status}`}
                role="listitem"
              >
                {occurrence.status === 'done'
                  ? 'Concluída'
                  : occurrence.not_planned_today
                    ? 'Fora de hoje'
                    : 'Pendente hoje'}
              </span>
            </div>

            <div className="activity-details-actions">
              <GameButton className="flex-1" onClick={() => setMode('edit')}>
                <Pencil size={16} aria-hidden />
                Editar
              </GameButton>
              <GameButton variant="danger" className="flex-1" onClick={() => onArchive(activity.id)}>
                <Trash2 size={16} aria-hidden />
                Remover
              </GameButton>
            </div>

            {occurrence.status !== 'done' && (
              <div className="activity-details-log">
                <p className="activity-details-log__hint">
                  Opcional — o check já registra o dia. Aqui você só acrescenta detalhes.
                </p>
                {activity.metric_kind !== 'none' && (
                  <label className="onb-field mb-3">
                    <input
                      type="text"
                      inputMode="decimal"
                      value={value}
                      onChange={(event) => setValue(event.target.value)}
                      placeholder={activity.metric_unit ?? 'valor'}
                    />
                    <span className="onb-field__suffix">{activity.metric_unit ?? ''}</span>
                  </label>
                )}
                <textarea
                  className="game-input mb-3 min-h-24 w-full"
                  maxLength={400}
                  placeholder="Uma nota rápida (opcional)"
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                />
                {activity.minimum_value != null && (
                  <div className="mb-4 flex items-center gap-2 text-sm font-bold text-stone-700">
                    <GameSwitch checked={minimum} onCheckedChange={setMinimum} ariaLabel="Versão mínima" />
                    <span>Versão mínima</span>
                  </div>
                )}
                {(() => {
                  const xpLabel = formatActivityXpLabel(
                    activity.id,
                    todayLogs,
                    activityXpToday,
                    occurrence.status,
                    minimum ? 'minimum' : 'full',
                  );
                  const pointsLabel = formatActivityMetaPointsLabel(
                    activity.id,
                    todayLogs,
                    activityPointsToday,
                    occurrence.status,
                  );
                  return xpLabel || pointsLabel ? (
                    <p className="mb-3 text-xs font-bold text-emerald-800" aria-label="Recompensa prevista">
                      {xpLabel ? `Recompensa: ${xpLabel}` : null}
                      {xpLabel && pointsLabel ? ' · ' : null}
                      {pointsLabel ? pointsLabel : null}
                    </p>
                  ) : null;
                })()}
                <GameButton
                  className="w-full"
                  variant="secondary"
                  onClick={() => {
                    const trimmed = value.trim();
                    const parsedValue = trimmed ? Number(trimmed.replace(',', '.')) : undefined;
                    if (
                      trimmed &&
                      (!/^\d+(?:[.,]\d+)?$/.test(trimmed) ||
                        !Number.isFinite(parsedValue) ||
                        parsedValue! <= 0)
                    ) {
                      showGameToast('Informe um valor maior que zero, usando vírgula ou ponto decimal.', {
                        variant: 'warn',
                      });
                      return;
                    }
                    onConfirm({
                      kind: minimum ? 'minimum' : 'full',
                      note: note.trim() || undefined,
                      value: parsedValue,
                      unit: activity.metric_unit,
                    });
                  }}
                >
                  Registrar
                </GameButton>
              </div>
            )}
          </>
        ) : (
          <div className="activity-details-edit-form mt-2 flex flex-col gap-3">
            <input
              className="game-input w-full"
              maxLength={ACTIVITY_NAME_MAX}
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Nome"
            />
            <div className="flex flex-wrap gap-2">
              {ACTIVITY_CATEGORIES.map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  className={`game-tab${category === entry.id ? ' game-tab--active' : ''}`}
                  onClick={() => setCategory(entry.id)}
                >
                  {entry.label}
                </button>
              ))}
            </div>
            <div className="flex justify-between gap-1" aria-label="Dias da semana">
              {WEEKDAYS.map((day, index) => (
                <button
                  key={`${day.value}-${index}`}
                  type="button"
                  className={`activity-day-chip${days.includes(day.value) && !flexible ? ' is-on' : ''}`}
                  aria-pressed={days.includes(day.value) && !flexible}
                  onClick={() => {
                    setFlexible(false);
                    setScheduleChanged(true);
                    setDays((current) =>
                      current.includes(day.value)
                        ? current.filter((item) => item !== day.value)
                        : [...current, day.value].sort((a, b) => a - b),
                    );
                  }}
                >
                  {day.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              className={`activity-template${flexible || days.length === 0 ? ' activity-template--on' : ''}`}
              onClick={() => {
                setFlexible(true);
                setDays([]);
                setScheduleChanged(true);
              }}
            >
              Qualquer horário
            </button>
            <PickerField
              type="time"
              label="Horário opcional"
              emptyLabel="Selecionar horário"
              value={time}
              onChange={(event) => {
                setTime(event.target.value);
                setTimeChanged(true);
                setScheduleChanged(true);
              }}
            />
            <div className="activity-details-edit-form__actions flex gap-2">
              <GameButton variant="secondary" onClick={cancelEdit}>
                Cancelar
              </GameButton>
              <GameButton className="flex-1" disabled={saving} onClick={() => void submitEdit()}>
                {saving ? 'Salvando…' : 'Salvar'}
              </GameButton>
            </div>
          </div>
        )}
      </div>
    </AppSurface>
  );
}
