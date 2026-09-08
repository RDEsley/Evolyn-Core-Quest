import { useEffect, useMemo, useState } from 'react';
import { Modal } from '@/components/ui/Modal';
import { GameButton } from '@/components/ui/GameButton';
import { PickerField } from '@/components/ui/PickerField';
import {
  reminderPermissionHint,
  useEnsureReminderPermission,
} from '@/hooks/useEnsureReminderPermission';
import {
  ACTIVITY_CATEGORIES,
  activityCreateTemplates,
  suggestActivityTemplates,
  templatesByCategoryForCreate,
  type ActivityCategory,
  type ActivitySchedule,
} from '@shared/activities';

const STEPS = ['Nome', 'Modelo', 'Quando', 'Confirmar'] as const;
const WEEKDAY_LABELS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'] as const;
const WEEKDAYS = [
  { value: 0, label: 'D' },
  { value: 1, label: 'S' },
  { value: 2, label: 'T' },
  { value: 3, label: 'Q' },
  { value: 4, label: 'Q' },
  { value: 5, label: 'S' },
  { value: 6, label: 'S' },
] as const;

export function ActivityCreatorSheet({
  open,
  onClose,
  onCreate,
}: {
  open: boolean;
  onClose: () => void;
  onCreate: (body: Record<string, unknown>) => Promise<unknown>;
}) {
  const [step, setStep] = useState(0);
  const [name, setName] = useState('');
  const [templateId, setTemplateId] = useState<string | null>(null);
  const [suggestedIds, setSuggestedIds] = useState<string[]>([]);
  /** Nome → Quando direto quando o tema já foi escolhido nas sugestões. */
  const [skippedModelStep, setSkippedModelStep] = useState(false);
  const [category, setCategory] = useState<ActivityCategory>('mente');
  const [days, setDays] = useState<number[]>([]);
  const [flexible, setFlexible] = useState(false);
  const [time, setTime] = useState('');
  const [remind, setRemind] = useState(false);
  const [busy, setBusy] = useState(false);
  const { permission, capability, canDeliverReminders, ensureCanEnableReminder } =
    useEnsureReminderPermission();
  const reminderHint = reminderPermissionHint(
    capability === 'opt_out' ? 'opt_out' : permission,
    canDeliverReminders,
  );

  const liveStrongSuggestions = useMemo(
    () =>
      step === 0
        ? suggestActivityTemplates(name, 3).filter((entry) => entry.confidence === 'strong')
        : [],
    [name, step],
  );

  const template = useMemo(
    () => activityCreateTemplates().find((item) => item.id === templateId) ?? null,
    [templateId],
  );
  const displayName = name.trim() || 'Nova atividade';
  const catalogForCategory = templatesByCategoryForCreate(category);

  const scheduleSummary = (() => {
    if (flexible || days.length === 0) return 'Quando eu quiser';
    if (days.length === 7) return 'Todos os dias';
    return days.map((day) => WEEKDAY_LABELS[day] ?? '?').join(', ');
  })();

  const canEnableReminder = !flexible && days.length > 0;
  const createBlocked = busy || !name.trim() || (remind && !time);

  useEffect(() => {
    if (!canEnableReminder && (remind || time)) {
      setRemind(false);
      setTime('');
    }
  }, [canEnableReminder, remind, time]);

  const reset = () => {
    setStep(0);
    setName('');
    setTemplateId(null);
    setSuggestedIds([]);
    setSkippedModelStep(false);
    setCategory('mente');
    setDays([]);
    setFlexible(false);
    setTime('');
    setRemind(false);
    setBusy(false);
  };

  // Fecha sem criar → próximo open começa limpo (não sobe ao trocar step).
  useEffect(() => {
    if (!open) reset();
  }, [open]);

  const goToTemplateStep = () => {
    const suggestions = suggestActivityTemplates(name, 3);
    const strong = suggestions.filter((entry) => entry.confidence === 'strong');
    setSuggestedIds(suggestions.map((entry) => entry.template.id));

    if (!templateId) {
      if (strong.length === 0) {
        // Sem sugestão forte → Livre/outro já selecionado; só tema, sem mudar o nome.
        setCategory('outro');
        setTemplateId(null);
      } else {
        setCategory(strong[0]?.template.category ?? 'outro');
      }
    }
    setSkippedModelStep(false);
    setStep(1);
  };

  const advanceFromNameStep = () => {
    if (templateId) {
      setSkippedModelStep(true);
      setStep(2);
      return;
    }
    goToTemplateStep();
  };

  const advanceFromModelStep = () => {
    setSkippedModelStep(false);
    setStep(2);
  };

  const goBack = () => {
    if (step === 2 && skippedModelStep) {
      setSkippedModelStep(false);
      setStep(0);
      return;
    }
    setStep((value) => value - 1);
  };

  /** Etapa Nome: sugestão forte preenche o título e o tema. */
  const applyNameSuggestion = (id: string) => {
    const found = activityCreateTemplates().find((entry) => entry.id === id);
    if (!found) return;
    if (templateId === id) {
      setTemplateId(null);
      return;
    }
    setTemplateId(id);
    setName(found.name);
    setCategory(found.category);
  };

  /** Etapa Modelo: só escolhe o tema — nunca altera o nome digitado. */
  const toggleTemplate = (id: string) => {
    if (templateId === id) {
      setTemplateId(null);
      return;
    }
    setTemplateId(id);
    const found = activityCreateTemplates().find((entry) => entry.id === id);
    if (found) setCategory(found.category);
  };

  const toggleDay = (value: number) => {
    setFlexible(false);
    setDays((current) =>
      current.includes(value)
        ? current.filter((day) => day !== value)
        : [...current, value].sort((a, b) => a - b),
    );
  };

  const chooseFlexible = () => {
    setFlexible(true);
    setDays([]);
    setRemind(false);
    setTime('');
  };

  const submit = async () => {
    if (!name.trim()) return;
    setBusy(true);
    try {
      const scheduled = !flexible && days.length > 0;
      const kind: ActivitySchedule['kind'] = !scheduled
        ? 'unscheduled'
        : days.length === 7
          ? 'daily'
          : 'weekdays';
      await onCreate({
        name: name.trim(),
        category: template?.category ?? category,
        template_id: template?.id ?? null,
        icon: template?.icon ?? 'star',
        color: template?.color ?? 'emerald',
        metric_kind: template?.metric_kind ?? 'none',
        metric_unit: template?.metric_unit ?? null,
        goal_value: template?.goal_value ?? null,
        schedule: {
          kind,
          times: time ? [time] : [],
          weekdays: kind === 'weekdays' ? days : [],
        },
        reminder: { enabled: remind && scheduled && Boolean(time), offset_min: 0, follow_up: false },
      });
      reset();
      onClose();
    } finally {
      setBusy(false);
    }
  };

  const renderTemplateButton = (
    item: { id: string; name: string; description: string },
    opts?: { suggested?: boolean; fillName?: boolean },
  ) => {
    const selected = templateId === item.id;
    return (
      <button
        key={item.id}
        type="button"
        aria-pressed={selected}
        className={`activity-template${selected ? ' activity-template--on' : ''}${opts?.suggested && !selected ? ' activity-template--suggested' : ''}`}
        onClick={() => (opts?.fillName ? applyNameSuggestion(item.id) : toggleTemplate(item.id))}
      >
        {opts?.suggested && (
          <small className="activity-template__hint">
            {selected
              ? opts.fillName
                ? 'Nome aplicado · toque para tirar o tema'
                : 'Selecionado · toque para tirar'
              : opts.fillName
                ? 'Usar este nome'
                : 'Sugestão de tema'}
          </small>
        )}
        <strong>{item.name}</strong>
        <small>{item.description}</small>
      </button>
    );
  };

  return (
    <Modal open={open} onClose={onClose} labelledBy="activity-creator-title" autoFocus={false}>
      <div className="p-4 activity-creator-sheet">
        <p className="text-[0.65rem] font-extrabold uppercase tracking-wide text-stone-400">
          {STEPS[step]}
        </p>
        <h2 id="activity-creator-title" className="game-section-title">
          {step >= 1 && name.trim() ? displayName : 'Nova atividade'}
        </h2>
        {step === 2 && (
          <p className="mt-1 text-sm font-semibold text-stone-500">Quando você quer fazer?</p>
        )}
        {step === 1 && suggestedIds.length > 0 && (
          <p className="mt-1 text-sm font-semibold text-stone-500">
            Escolha só o tema — o nome que você digitou permanece.
          </p>
        )}
        {step === 1 && suggestedIds.length === 0 && category === 'outro' && !templateId && (
          <p className="mt-1 text-sm font-semibold text-stone-500">
            Sem sugestão forte — Livre já está selecionado; o nome fica como você escreveu.
          </p>
        )}

        {step === 0 && (
          <>
            <input
              className="game-input mt-2 w-full"
              maxLength={40}
              placeholder="Ex.: estudar japonês"
              value={name}
              onChange={(event) => {
                const next = event.target.value;
                setName(next);
                if (templateId) {
                  const selected = activityCreateTemplates().find((entry) => entry.id === templateId);
                  if (!selected || next !== selected.name) setTemplateId(null);
                }
              }}
            />
            {liveStrongSuggestions.length > 0 && (
              <div className="activity-creator-suggestions mt-3">
                <p className="activity-creator-suggestions__label">
                  Sugestão · toque para aplicar o nome
                </p>
                {liveStrongSuggestions.map((entry) =>
                  renderTemplateButton(entry.template, { suggested: true, fillName: true }),
                )}
              </div>
            )}
          </>
        )}

        {step === 1 && (
          <div className="mt-2 flex flex-col gap-2">
            {suggestedIds.length > 0 && (
              <div className="activity-creator-suggestions">
                {activityCreateTemplates()
                  .filter((item) => suggestedIds.includes(item.id))
                  .sort(
                    (a, b) => suggestedIds.indexOf(a.id) - suggestedIds.indexOf(b.id),
                  )
                  .slice(0, 3)
                  .map((item) => renderTemplateButton(item, { suggested: true }))}
              </div>
            )}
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
            {catalogForCategory.map((item) =>
              suggestedIds.includes(item.id) ? null : renderTemplateButton(item),
            )}
            {category === 'outro' && (
              <button
                type="button"
                className={`activity-template${!templateId ? ' activity-template--on' : ''}`}
                onClick={() => setTemplateId(null)}
              >
                <strong>Livre</strong>
                <small>Mantém o nome digitado — ideal para práticas personalizadas.</small>
              </button>
            )}
          </div>
        )}

        {step === 2 && (
          <div className="mt-3 flex flex-col gap-3">
            <div className="flex justify-between gap-1" aria-label="Dias da semana">
              {WEEKDAYS.map((day, index) => (
                <button
                  key={`${day.value}-${index}`}
                  type="button"
                  className={`activity-day-chip${days.includes(day.value) && !flexible ? ' is-on' : ''}`}
                  aria-pressed={days.includes(day.value) && !flexible}
                  onClick={() => toggleDay(day.value)}
                >
                  {day.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              className={`activity-template${flexible ? ' activity-template--on' : ''}`}
              onClick={chooseFlexible}
            >
              Quando eu quiser
            </button>
          </div>
        )}

        {step === 3 && (
          <div className="activity-creator-summary mt-3">
            <p className="activity-creator-summary__title">{displayName}</p>
            <ul className="activity-creator-summary__list">
              <li>
                <span>Quando</span>
                <strong>{scheduleSummary}</strong>
              </li>
              {remind && time ? (
                <li>
                  <span>Horário</span>
                  <strong>{time}</strong>
                </li>
              ) : null}
              {template ? (
                <li>
                  <span>Modelo</span>
                  <strong>{template.name}</strong>
                </li>
              ) : null}
            </ul>
            <label className="mt-3 flex items-center gap-2 text-sm font-bold text-stone-700">
              <input
                type="checkbox"
                checked={remind}
                onChange={(event) => {
                  const next = event.target.checked;
                  if (!next) {
                    setRemind(false);
                    setTime('');
                    return;
                  }
                  void ensureCanEnableReminder().then((ok) => {
                    if (ok) setRemind(true);
                  });
                }}
                disabled={!canEnableReminder}
              />
              Notificar neste horário
            </label>
            {!canEnableReminder ? (
              <p className="mt-1 text-xs font-semibold text-stone-500">
                Escolha dias da semana na etapa anterior para ativar a notificação.
              </p>
            ) : remind ? (
              <div className="mt-2 flex flex-col gap-1.5">
                <PickerField
                  type="time"
                  label="Horário do aviso"
                  emptyLabel="Selecionar horário"
                  value={time}
                  onChange={(event) => setTime(event.target.value)}
                />
                {reminderHint ? (
                  <p className="text-xs font-semibold text-amber-700">{reminderHint}</p>
                ) : null}
              </div>
            ) : null}
          </div>
        )}

        <div className="mt-4 flex gap-2">
          {step > 0 && (
            <GameButton variant="secondary" onClick={goBack}>
              Voltar
            </GameButton>
          )}
          {step < STEPS.length - 1 ? (
            <GameButton
              className="flex-1"
              disabled={step === 0 && !name.trim()}
              onClick={() => {
                if (step === 0) {
                  advanceFromNameStep();
                  return;
                }
                if (step === 1) {
                  advanceFromModelStep();
                  return;
                }
                setStep((value) => value + 1);
              }}
            >
              Continuar
            </GameButton>
          ) : (
            <GameButton className="flex-1" disabled={createBlocked} onClick={() => void submit()}>
              {busy ? 'Salvando…' : 'Criar'}
            </GameButton>
          )}
        </div>
      </div>
    </Modal>
  );
}
