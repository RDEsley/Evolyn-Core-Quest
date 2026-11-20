import { useEffect, useMemo, useState } from 'react';
import { Bell, Clock, ListChecks, Minus, Plus, Trash2, X } from 'lucide-react';
import { AppSurface } from '@/components/ui/AppSurface';
import { Button } from '@/components/ui/Button';
import { GameSwitch } from '@/components/ui/GameSwitch';
import { useConfirmation } from '@/context/confirmation-dialog-context';
import {
  DEFAULT_ROUTINE_REMINDER,
  minutesToTime,
  normalizeRoutineBlock,
  ROUTINE_DURATION_MAX,
  ROUTINE_DURATION_MIN,
  ROUTINE_ICONS,
  ROUTINE_STEPS_MAX,
  ROUTINE_TITLE_MAX,
  ROUTINE_TONES,
  suggestForTitle,
  timeToMinutes,
  type RoutineBlock,
  type RoutineTone,
} from '@shared/routine';
import { getTodaySaoPaulo } from '@shared/utils/timezone';
import { BlockIcon } from './BlockIcon';
import { formatDuration } from './BlockCard';

const WEEKDAYS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
/** Semana começando na segunda, como a Agenda e a grade. */
const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];
const WEEKDAY_NAMES = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const DURATIONS = [15, 30, 45, 60, 90, 120];
const OFFSETS = [0, 5, 10, 15, 30];
const TONE_NAMES: Record<RoutineTone, string> = {
  rotina: 'Céu', brand: 'Verde', treino: 'Coral', alimentacao: 'Lima', xp: 'Sol', social: 'Rosa', dourada: 'Ouro', lilas: 'Lilás',
};

/** Nomes lidos pelo leitor de tela na escolha de ícone. */
const ICON_NAMES: Record<(typeof ROUTINE_ICONS)[number], string> = {
  'circle-check': 'Visto', footprints: 'Caminhada', dumbbell: 'Halter', bike: 'Bicicleta', briefcase: 'Trabalho',
  laptop: 'Computador', 'book-open': 'Livro', 'graduation-cap': 'Estudo', languages: 'Idiomas', brain: 'Mente',
  coffee: 'Café', utensils: 'Refeição', apple: 'Fruta', droplet: 'Água', pill: 'Remédio', 'bed-double': 'Cama',
  moon: 'Lua', sun: 'Sol', sparkles: 'Brilho', heart: 'Coração', 'hand-heart': 'Cuidado', music: 'Música',
  'gamepad-2': 'Jogo', tv: 'TV', 'shopping-cart': 'Compras', house: 'Casa', car: 'Carro', baby: 'Bebê',
  dog: 'Pet', phone: 'Telefone', users: 'Pessoas', 'pen-line': 'Escrita', 'flower-2': 'Flor', church: 'Igreja',
  'shower-head': 'Banho', wallet: 'Carteira', bell: 'Sino',
};

export function newBlockDraft(partial: Partial<RoutineBlock> = {}): RoutineBlock {
  return {
    id: crypto.randomUUID(),
    title: '',
    icon: 'circle-check',
    tone: 'rotina',
    kind: 'task',
    start_time: '08:00',
    duration_min: 30,
    weekdays: [1, 2, 3, 4, 5],
    once_date: null,
    reminder: { ...DEFAULT_ROUTINE_REMINDER },
    steps: [],
    sort_order: Date.now() % 1_000_000,
    ...partial,
  };
}

interface Props {
  block: RoutineBlock | null;
  isNew: boolean;
  onClose: () => void;
  onSave: (block: RoutineBlock) => void;
  onDelete?: (block: RoutineBlock) => void;
}

/** Folha de criação/edição de um bloco da rotina. */
export function BlockEditor({ block, isNew, onClose, onSave, onDelete }: Props) {
  const { confirmAction } = useConfirmation();
  const [draft, setDraft] = useState<RoutineBlock | null>(block);
  const [touchedLook, setTouchedLook] = useState(!isNew);
  const [error, setError] = useState('');
  const [mode, setMode] = useState<'weekly' | 'once'>(block?.once_date ? 'once' : 'weekly');

  useEffect(() => {
    setDraft(block);
    setTouchedLook(!isNew);
    setError('');
    setMode(block?.once_date ? 'once' : 'weekly');
  }, [block, isNew]);

  const baseline = useMemo(() => JSON.stringify(block), [block]);
  if (!draft) return null;

  const patch = (next: Partial<RoutineBlock>) => setDraft((current) => (current ? { ...current, ...next } : current));

  const onTitle = (title: string) => {
    const next: Partial<RoutineBlock> = { title };
    // Enquanto a pessoa não escolheu ícone/cor, o nome sugere tudo.
    const suggestion = touchedLook ? null : suggestForTitle(title);
    if (suggestion) {
      next.icon = suggestion.icon;
      next.tone = suggestion.tone;
      next.kind = suggestion.kind;
      if (isNew) next.duration_min = suggestion.duration_min;
    }
    patch(next);
  };

  const close = async () => {
    if (JSON.stringify(draft) !== baseline) {
      const discard = await confirmAction({
        title: 'Descartar alterações?',
        description: 'O bloco ainda não foi salvo.',
        confirmLabel: 'Descartar',
        variant: 'destructive',
      });
      if (!discard) return;
    }
    onClose();
  };

  const save = () => {
    const candidate = {
      ...draft,
      once_date: mode === 'once' ? draft.once_date : null,
      weekdays: mode === 'once' ? [] : draft.weekdays,
    };
    const parsed = normalizeRoutineBlock(candidate);
    if (!parsed.ok) {
      setError(parsed.error);
      return;
    }
    onSave({ ...draft, ...parsed.block });
  };

  const toggleDay = (day: number) =>
    patch({ weekdays: draft.weekdays.includes(day) ? draft.weekdays.filter((d) => d !== day) : [...draft.weekdays, day].sort() });

  const reminder = draft.reminder;

  return (
    <AppSurface open onClose={() => void close()} labelledBy="block-editor-title" className="ev block-editor" coverBottomNav showCloseButton>
      <div className="block-editor__body" data-tone={draft.tone}>
        <h2 id="block-editor-title" className="ev-title-lg">{isNew ? 'Novo bloco' : 'Editar bloco'}</h2>

        <label className="block-editor__name">
          <span className="ev-icon-badge" aria-hidden>
            <BlockIcon icon={draft.icon} size={22} />
          </span>
          <input
            className="ev-raw"
            value={draft.title}
            maxLength={ROUTINE_TITLE_MAX}
            placeholder="Ex.: Estudar japonês"
            aria-label="Nome do bloco"
            autoFocus={isNew}
            onChange={(event) => onTitle(event.target.value)}
          />
        </label>

        <fieldset className="block-editor__group">
          <legend>Tipo</legend>
          <div className="ev-seg" role="radiogroup">
            {(['task', 'notice'] as const).map((kind) => (
              <button
                key={kind}
                type="button"
                role="radio"
                aria-checked={draft.kind === kind}
                className="ev-seg__item"
                onClick={() => patch({ kind, reminder: { ...reminder, follow_up: kind === 'task' && reminder.follow_up } })}
              >
                {kind === 'task' ? 'Tarefa (com ✓)' : 'Só aviso'}
              </button>
            ))}
          </div>
          <p className="block-editor__hint">
            {draft.kind === 'task'
              ? 'Você marca quando fizer. Conta para o XP do dia.'
              : 'Só lembra na hora. Bom para "Trabalhar" ou "Acabou o expediente".'}
          </p>
        </fieldset>

        <fieldset className="block-editor__group">
          <legend>
            <Clock size={15} aria-hidden /> Horário e duração
          </legend>
          <div className="block-editor__row">
            <label className="block-editor__field">
              <span>Começa</span>
              <input
                type="time"
                value={draft.start_time ?? ''}
                disabled={draft.start_time === null}
                onChange={(event) => patch({ start_time: event.target.value || null })}
              />
            </label>
            <label className="block-editor__check">
              <input
                type="checkbox"
                checked={draft.start_time === null}
                onChange={(event) => patch({ start_time: event.target.checked ? null : '08:00' })}
              />
              Qualquer hora
            </label>
          </div>
          {draft.start_time !== null ? (
            <label className="block-editor__field">
              <span>Termina</span>
              <input
                type="time"
                value={minutesToTime(timeToMinutes(draft.start_time) + draft.duration_min)}
                onChange={(event) => {
                  if (!event.target.value || !draft.start_time) return;
                  // Atravessar a meia-noite conta como o dia seguinte (ex.: 23:00 → 01:00 = 2 h).
                  const span = (timeToMinutes(event.target.value) - timeToMinutes(draft.start_time) + 1440) % 1440;
                  patch({ duration_min: Math.min(ROUTINE_DURATION_MAX, Math.max(ROUTINE_DURATION_MIN, span || ROUTINE_DURATION_MIN)) });
                }}
              />
            </label>
          ) : null}
          <div className="block-editor__duration" role="group" aria-label="Duração">
            <button
              type="button"
              className="block-editor__step-btn"
              aria-label="Diminuir 15 minutos"
              disabled={draft.duration_min <= ROUTINE_DURATION_MIN}
              onClick={() => patch({ duration_min: Math.max(ROUTINE_DURATION_MIN, draft.duration_min - 15) })}
            >
              <Minus size={18} aria-hidden />
            </button>
            <output className="block-editor__duration-value" aria-live="polite">
              Dura <strong>{formatDuration(draft.duration_min)}</strong>
            </output>
            <button
              type="button"
              className="block-editor__step-btn"
              aria-label="Aumentar 15 minutos"
              disabled={draft.duration_min >= ROUTINE_DURATION_MAX}
              onClick={() => patch({ duration_min: Math.min(ROUTINE_DURATION_MAX, draft.duration_min + 15) })}
            >
              <Plus size={18} aria-hidden />
            </button>
          </div>
          <div className="block-editor__chips" role="group" aria-label="Durações comuns">
            {DURATIONS.map((minutes) => (
              <button
                key={minutes}
                type="button"
                className={`ev-chip ev-chip--plain block-editor__chip${draft.duration_min === minutes ? ' is-active' : ''}`}
                aria-pressed={draft.duration_min === minutes}
                onClick={() => patch({ duration_min: minutes })}
              >
                {formatDuration(minutes)}
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset className="block-editor__group">
          <legend>Quando</legend>
          <div className="ev-seg" role="radiogroup">
            <button type="button" role="radio" aria-checked={mode === 'weekly'} className="ev-seg__item" onClick={() => setMode('weekly')}>
              Toda semana
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={mode === 'once'}
              className="ev-seg__item"
              onClick={() => {
                setMode('once');
                if (!draft.once_date) patch({ once_date: getTodaySaoPaulo() });
              }}
            >
              Uma vez
            </button>
          </div>
          {mode === 'weekly' ? (
            <>
              <div className="block-editor__days" role="group" aria-label="Dias da semana">
                {WEEK_ORDER.map((day) => (
                  <button
                    key={day}
                    type="button"
                    className={draft.weekdays.includes(day) ? 'is-active' : ''}
                    aria-pressed={draft.weekdays.includes(day)}
                    aria-label={WEEKDAY_NAMES[day]}
                    onClick={() => toggleDay(day)}
                  >
                    {WEEKDAYS[day]}
                  </button>
                ))}
              </div>
              <div className="block-editor__chips">
                <button type="button" className="ev-link" onClick={() => patch({ weekdays: [1, 2, 3, 4, 5] })}>Dias úteis</button>
                <button type="button" className="ev-link" onClick={() => patch({ weekdays: [0, 6] })}>Fim de semana</button>
                <button type="button" className="ev-link" onClick={() => patch({ weekdays: [0, 1, 2, 3, 4, 5, 6] })}>Todos</button>
              </div>
            </>
          ) : (
            <label className="block-editor__field">
              <span>Data</span>
              <input type="date" value={draft.once_date ?? ''} onChange={(event) => patch({ once_date: event.target.value || null })} />
            </label>
          )}
        </fieldset>

        <fieldset className="block-editor__group" disabled={draft.start_time === null}>
          <legend>
            <Bell size={15} aria-hidden /> Aviso
          </legend>
          <div className="block-editor__toggle">
            <span>{draft.start_time === null ? 'Blocos sem horário não avisam' : 'Avisar este bloco'}</span>
            <GameSwitch
              checked={reminder.enabled && draft.start_time !== null}
              ariaLabel="Avisar este bloco"
              disabled={draft.start_time === null}
              onCheckedChange={(enabled) => patch({ reminder: { ...reminder, enabled } })}
            />
          </div>
          {reminder.enabled && draft.start_time !== null ? (
            <>
              <div className="block-editor__chips" role="group" aria-label="Antecedência">
                {OFFSETS.map((offset) => (
                  <button
                    key={offset}
                    type="button"
                    className={`ev-chip ev-chip--plain block-editor__chip${reminder.offset_min === offset ? ' is-active' : ''}`}
                    aria-pressed={reminder.offset_min === offset}
                    onClick={() => patch({ reminder: { ...reminder, offset_min: offset } })}
                  >
                    {offset === 0 ? 'Na hora' : `${offset} min antes`}
                  </button>
                ))}
              </div>
              <div className="block-editor__toggle">
                <span>Avisar quando terminar</span>
                <GameSwitch checked={reminder.at_end} ariaLabel="Avisar quando terminar" onCheckedChange={(at_end) => patch({ reminder: { ...reminder, at_end } })} />
              </div>
              {draft.kind === 'task' ? (
                <div className="block-editor__toggle">
                  <span>Lembrar de novo se não concluir</span>
                  <GameSwitch checked={reminder.follow_up} ariaLabel="Lembrar de novo se não concluir" onCheckedChange={(follow_up) => patch({ reminder: { ...reminder, follow_up } })} />
                </div>
              ) : null}
            </>
          ) : null}
        </fieldset>

        {draft.kind === 'task' ? (
          <fieldset className="block-editor__group">
            <legend>
              <ListChecks size={15} aria-hidden /> Passos (opcional)
            </legend>
            {draft.steps.map((step, index) => (
              <div key={step.id} className="block-editor__step">
                <input
                  value={step.title}
                  maxLength={ROUTINE_TITLE_MAX}
                  aria-label={`Passo ${index + 1}`}
                  onChange={(event) =>
                    patch({ steps: draft.steps.map((item) => (item.id === step.id ? { ...item, title: event.target.value } : item)) })
                  }
                />
                <button type="button" aria-label={`Remover passo ${index + 1}`} onClick={() => patch({ steps: draft.steps.filter((item) => item.id !== step.id) })}>
                  <X size={16} aria-hidden />
                </button>
              </div>
            ))}
            {draft.steps.length < ROUTINE_STEPS_MAX ? (
              <button
                type="button"
                className="ev-link"
                onClick={() => patch({ steps: [...draft.steps, { id: crypto.randomUUID().slice(0, 12), title: '' }] })}
              >
                <Plus size={14} aria-hidden /> Adicionar passo
              </button>
            ) : null}
          </fieldset>
        ) : null}

        <fieldset className="block-editor__group">
          <legend>Aparência</legend>
          <div className="block-editor__tones" role="group" aria-label="Cor">
            {ROUTINE_TONES.map((tone) => (
              <button
                key={tone}
                type="button"
                data-tone={tone}
                className={draft.tone === tone ? 'is-active' : ''}
                aria-pressed={draft.tone === tone}
                aria-label={TONE_NAMES[tone]}
                onClick={() => {
                  setTouchedLook(true);
                  patch({ tone });
                }}
              />
            ))}
          </div>
          <div className="block-editor__icons" role="group" aria-label="Ícone">
            {ROUTINE_ICONS.map((icon) => (
              <button
                key={icon}
                type="button"
                className={draft.icon === icon ? 'is-active' : ''}
                aria-pressed={draft.icon === icon}
                aria-label={ICON_NAMES[icon] ?? icon}
                onClick={() => {
                  setTouchedLook(true);
                  patch({ icon });
                }}
              >
                <BlockIcon icon={icon} size={18} />
              </button>
            ))}
          </div>
        </fieldset>

        {error ? (
          <p role="alert" className="block-editor__error">
            {error}
          </p>
        ) : null}

        <div className="block-editor__actions">
          {!isNew && onDelete ? (
            <Button variant="ghost" tone="perigo" icon aria-label="Excluir bloco" onClick={() => onDelete(draft)}>
              <Trash2 size={18} aria-hidden />
            </Button>
          ) : null}
          <Button block size="lg" tone="brand" onClick={save}>
            {isNew ? 'Criar bloco' : 'Salvar'}
          </Button>
        </div>
      </div>
    </AppSurface>
  );
}
