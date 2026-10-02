import { useId, useState, type CSSProperties } from 'react';
import { Check, ChevronLeft, Pencil, Volume2 } from 'lucide-react';
import {
  PERSONAL_NOTIFICATION_COLORS,
  PERSONAL_NOTIFICATION_ICONS,
  minOnceDateKeyForTime,
} from '@shared/reminders';
import { Capacitor } from '@capacitor/core';
import { reminderSoundLabel, type ReminderSoundId } from '@shared/reminder-sounds';
import { selectionHaptic } from '@/lib/platform/native-runtime';
import { PickerField } from '@/components/ui/PickerField';
import { REMINDER_ICON_COMPONENTS } from './reminder-icon-map';
import { ReminderSoundPicker } from './ReminderSoundPicker';
import type { RecurrenceDraft, ReminderDraftSlice } from './reminder-form-types';

type PreviewDraft = Pick<
  ReminderDraftSlice,
  | 'title'
  | 'message'
  | 'icon'
  | 'color'
  | 'recurrence'
  | 'times'
  | 'onceDate'
  | 'weekdays'
  | 'intervalMinutes'
  | 'intervalStart'
  | 'intervalEnd'
  | 'sound'
>;

interface ReminderNotificationPreviewProps {
  draft: PreviewDraft;
  onChange: (patch: Partial<ReminderDraftSlice>) => void;
  unlockedPacks: string[];
  titleInvalid?: boolean;
  errorId?: string;
}

type EditorView = 'main' | 'appearance' | 'repeat' | 'sound';

const DAYS = [
  { value: 0, label: 'D' },
  { value: 1, label: 'S' },
  { value: 2, label: 'T' },
  { value: 3, label: 'Q' },
  { value: 4, label: 'Q' },
  { value: 5, label: 'S' },
  { value: 6, label: 'S' },
] as const;

function compactSoundLabel(sound: ReminderSoundId): string {
  if (sound === 'app_default') return 'Padrão';
  if (sound === 'silent') return 'Silencioso';
  if (sound === 'random') return 'Aleatório';
  return reminderSoundLabel(sound);
}

/**
 * Prévia editável — superfície principal do editor.
 * Subtelas (ícone/cor, repetição, som) substituem a mesma área.
 */
export function ReminderNotificationPreview({
  draft,
  onChange,
  unlockedPacks,
  titleInvalid,
  errorId,
}: ReminderNotificationPreviewProps) {
  const {
    title,
    message,
    icon,
    color,
    recurrence,
    times,
    onceDate,
    weekdays,
    intervalMinutes,
    intervalStart,
    intervalEnd,
    sound,
  } = draft;
  const [view, setView] = useState<EditorView>('main');
  const appearanceId = useId();
  const accent = PERSONAL_NOTIFICATION_COLORS.find((entry) => entry.id === color)?.hex ?? '#64748b';
  const BadgeIcon = REMINDER_ICON_COMPONENTS[icon];
  const native = Capacitor.isNativePlatform();
  const soundLabel = compactSoundLabel(sound);

  const frequencyLabel =
    recurrence === 'once'
      ? 'Uma vez'
      : recurrence === 'daily'
        ? 'Todos os dias'
        : recurrence === 'interval'
          ? `A cada ${intervalMinutes} min`
        : weekdays.length > 0
          ? `${weekdays.length} dias`
          : 'Dias específicos';

  const openView = (next: EditorView) => {
    void selectionHaptic();
    setView(next);
  };

  const shellStyle = { '--reminder-accent': accent } as CSSProperties;

  if (view === 'appearance') {
    return (
      <div className="reminder-preview reminder-preview--surface" style={shellStyle}>
        <div className="reminder-editor-view">
          <header className="reminder-editor-view__header">
            <button
              type="button"
              className="game-icon-btn"
              aria-label="Voltar"
              onClick={() => setView('main')}
            >
              <ChevronLeft size={18} aria-hidden />
            </button>
            <h3>Ícone e cor</h3>
          </header>
          <p className="reminder-editor-view__hint">Só para organizar dentro do Evolyn.</p>
          <div className="reminder-preview__icon-grid" role="group" aria-label="Ícone" id={appearanceId}>
            {PERSONAL_NOTIFICATION_ICONS.map((option) => {
              const Icon = REMINDER_ICON_COMPONENTS[option.id];
              return (
                <button
                  key={option.id}
                  type="button"
                  title={option.label}
                  aria-label={option.label}
                  aria-pressed={icon === option.id}
                  onClick={() => {
                    void selectionHaptic();
                    onChange({ icon: option.id });
                  }}
                >
                  <Icon size={16} aria-hidden />
                </button>
              );
            })}
          </div>
          <div className="reminder-preview__color-row" role="group" aria-label="Cor de organização">
            {PERSONAL_NOTIFICATION_COLORS.map((option) => (
              <button
                key={option.id}
                type="button"
                title={option.label}
                aria-label={option.label}
                aria-pressed={color === option.id}
                style={{ '--notification-color': option.hex } as CSSProperties}
                onClick={() => {
                  void selectionHaptic();
                  onChange({ color: option.id });
                }}
              >
                {color === option.id && <Check size={11} aria-hidden />}
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (view === 'repeat') {
    return (
      <div className="reminder-preview reminder-preview--surface" style={shellStyle}>
        <div className="reminder-editor-view">
          <header className="reminder-editor-view__header">
            <button
              type="button"
              className="game-icon-btn"
              aria-label="Voltar"
              onClick={() => setView('main')}
            >
              <ChevronLeft size={18} aria-hidden />
            </button>
            <h3>Repetição</h3>
          </header>
          <div className="reminder-preview__repeat reminder-preview__repeat--panel">
            {(
              [
                ['daily', 'Todos os dias'],
                ['weekdays', 'Dias específicos'],
                ['interval', 'A cada intervalo'],
                ['once', 'Uma vez'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                aria-pressed={recurrence === id}
                onClick={() => {
                  void selectionHaptic();
                  onChange({
                    recurrence: id as RecurrenceDraft,
                    ...(id === 'interval' && weekdays.length === 0
                      ? { weekdays: DAYS.map(({ value }) => value) }
                      : {}),
                  });
                }}
              >
                {label}
              </button>
            ))}
          </div>
          {recurrence === 'weekdays' && (
            <div className="personal-notification-form__days">
              {DAYS.map(({ value, label }) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={weekdays.includes(value)}
                  onClick={() => {
                    void selectionHaptic();
                    onChange({
                      weekdays: weekdays.includes(value)
                        ? weekdays.filter((day) => day !== value)
                        : [...weekdays, value].sort(),
                    });
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
          {recurrence === 'interval' && (
            <div className="mt-3 grid grid-cols-2 gap-3">
              <label className="flex flex-col gap-1 text-xs font-semibold text-stone-600">
                Intervalo
                <select
                  className="game-input"
                  value={intervalMinutes}
                  onChange={(event) => onChange({ intervalMinutes: Number(event.target.value) })}
                >
                  {[15, 30, 45, 60, 90, 120, 180, 240].map((value) => (
                    <option key={value} value={value}>A cada {value} min</option>
                  ))}
                </select>
              </label>
              <span className="col-span-2 text-xs text-stone-600">
                Dias da semana
              </span>
              <div className="personal-notification-form__days col-span-2">
                {DAYS.map(({ value, label }) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={weekdays.includes(value)}
                    onClick={() => onChange({
                      weekdays: weekdays.includes(value)
                        ? weekdays.filter((day) => day !== value)
                        : [...weekdays, value].sort(),
                    })}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <label className="flex flex-col gap-1 text-xs font-semibold text-stone-600">
                Começa às
                <input
                  type="time"
                  className="game-input"
                  value={intervalStart}
                  onChange={(event) => onChange({ intervalStart: event.target.value })}
                />
              </label>
              <label className="flex flex-col gap-1 text-xs font-semibold text-stone-600">
                Fim exclusivo
                <input
                  type="time"
                  className="game-input"
                  value={intervalEnd}
                  onChange={(event) => onChange({ intervalEnd: event.target.value })}
                />
              </label>
              <p className="col-span-2 text-xs text-stone-500">
                {intervalStart} e horários seguintes até antes de {intervalEnd}. Não há alertas fora dessa janela.
              </p>
            </div>
          )}
          {recurrence === 'once' && (
            <PickerField
              type="date"
              label={
                <>
                  Data <span className="picker-field__optional">Opcional</span>
                </>
              }
              emptyLabel="Próximo horário"
              value={onceDate}
              min={times[0] ? minOnceDateKeyForTime(times[0]) : undefined}
              disabled={!times[0]}
              hint={
                onceDate
                  ? undefined
                  : 'Sem data: avisa só uma vez no próximo horário marcado.'
              }
              onChange={(event) => onChange({ onceDate: event.target.value })}
            />
          )}
        </div>
      </div>
    );
  }

  if (view === 'sound') {
    return (
      <div className="reminder-preview reminder-preview--surface" style={shellStyle}>
        <div className="reminder-editor-view reminder-editor-view--sound">
          <header className="reminder-editor-view__header">
            <button
              type="button"
              className="game-icon-btn"
              aria-label="Voltar sem alterar o som"
              onClick={() => setView('main')}
            >
              <ChevronLeft size={18} aria-hidden />
            </button>
            <h3>Som</h3>
          </header>
          {!native && (
            <p className="reminder-editor-view__hint">
              No navegador, o som da notificação pode ser controlado pelo sistema. Sons
              personalizados ficam disponíveis no app instalado.
            </p>
          )}
          <ReminderSoundPicker
            value={sound}
            unlockedPacks={unlockedPacks}
            onChange={(next) => onChange({ sound: next })}
            onClose={() => setView('main')}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="reminder-preview reminder-preview--surface" style={shellStyle}>
      <div className="reminder-preview__label-row">
        <p className="reminder-preview__label">
          Prévia <span className="reminder-preview__label-hint">· toque para editar</span>
        </p>
        <button
          type="button"
          className="reminder-preview__sound-meta"
          onClick={() => openView('sound')}
          aria-label={`Som: ${soundLabel}. Alterar som`}
        >
          <Volume2 size={12} aria-hidden />
          <span>{soundLabel}</span>
        </button>
      </div>

      <div className="reminder-preview__body">
        <button
          type="button"
          className="reminder-preview__avatar reminder-preview__avatar--user"
          aria-label="Escolher ícone e cor de organização"
          onClick={() => openView('appearance')}
        >
          <BadgeIcon size={18} aria-hidden />
          <span className="reminder-preview__avatar-edit" aria-hidden>
            <Pencil size={9} strokeWidth={2.5} />
          </span>
        </button>

        <div className="reminder-preview__copy">
          <div className="reminder-preview__title-row">
            <input
              type="text"
              className="reminder-preview__title-input"
              value={title}
              maxLength={60}
              placeholder="Título do lembrete"
              aria-label="Título do lembrete"
              aria-invalid={titleInvalid || undefined}
              aria-describedby={errorId}
              onChange={(event) => onChange({ title: event.target.value })}
            />
            <button
              type="button"
              className={`reminder-preview__sound-btn${sound !== 'app_default' ? ' is-custom' : ''}`}
              aria-label={`Som atual: ${soundLabel}. Escolher som`}
              onClick={() => openView('sound')}
            >
              <Volume2 size={15} aria-hidden />
            </button>
          </div>
          <textarea
            className="reminder-preview__message-input"
            value={message}
            maxLength={160}
            rows={2}
            placeholder="Mensagem (opcional)"
            aria-label="Mensagem do lembrete (opcional)"
            onChange={(event) => onChange({ message: event.target.value })}
          />
        </div>
      </div>

      <div className="reminder-schedule-pair" role="group" aria-label="Repetição e horário">
        <button
          type="button"
          className="reminder-schedule-ctrl"
          onClick={() => openView('repeat')}
        >
          <span className="reminder-schedule-ctrl__label">Repetição</span>
          <strong className="reminder-schedule-ctrl__value">{frequencyLabel}</strong>
        </button>
        {recurrence === 'interval' ? (
          <button
            type="button"
            className="reminder-schedule-ctrl"
            aria-label={`Janela diária de ${intervalStart} até ${intervalEnd}. Alterar repetição`}
            onClick={() => openView('repeat')}
          >
            <span className="reminder-schedule-ctrl__label">Janela diária</span>
            <strong className="reminder-schedule-ctrl__value">{intervalStart}–{intervalEnd}</strong>
          </button>
        ) : (
          <label className="reminder-schedule-ctrl reminder-schedule-ctrl--time">
            <span className="reminder-schedule-ctrl__label">Horário</span>
            <strong className="reminder-schedule-ctrl__value">{times[0] || '—'}</strong>
            <input
              type="time"
              className="reminder-schedule-ctrl__native"
              value={times[0] ?? ''}
              aria-label="Horário principal"
              onChange={(event) => onChange({ times: [event.target.value, ...times.slice(1)] })}
            />
          </label>
        )}
      </div>
    </div>
  );
}
