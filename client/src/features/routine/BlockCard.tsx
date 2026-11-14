import { Bell, Check, SkipForward, Timer } from 'lucide-react';
import { Chip } from '@/components/ui/Chip';
import { captureXpOrigin, type XpEarnedOriginRect } from '@/lib/xp-orbs';
import { minutesToTime, timeToMinutes, type BlockState, type RoutineBlock } from '@shared/routine';
import { BlockIcon } from './BlockIcon';

const STATE_LABEL: Partial<Record<BlockState, string>> = {
  now: 'Agora',
  late: 'Atrasado',
  done: 'Feito',
  skipped: 'Pulado',
};

export function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h} h ${m}` : `${h} h`;
}

interface Props {
  block: RoutineBlock;
  state: BlockState;
  compact?: boolean;
  onOpen: () => void;
  onToggle?: (origin: XpEarnedOriginRect | null) => void;
  onSkip?: () => void;
  onFocus?: () => void;
}

/** Cartão de um bloco no dia: ícone, nome, horário e o ✓. */
export function BlockCard({ block, state, compact = false, onOpen, onToggle, onSkip, onFocus }: Props) {
  const done = state === 'done';
  const label = STATE_LABEL[state];
  const end = block.start_time ? minutesToTime(timeToMinutes(block.start_time) + block.duration_min) : null;

  return (
    <article
      className={`block-card block-card--${state}${compact ? ' block-card--compact' : ''}${block.kind === 'notice' ? ' block-card--notice' : ''}`}
      data-tone={block.tone}
      data-block-id={block.id}
    >
      <button type="button" className="block-card__main" onClick={onOpen} aria-label={`Editar ${block.title}`}>
        <span className={`ev-icon-badge ev-icon-badge--sm${done || state === 'skipped' ? ' ev-icon-badge--soft' : ''}`}>
          <BlockIcon icon={block.icon} size={18} />
        </span>
        <span className="block-card__text">
          <strong>{block.title}</strong>
          <span className="block-card__meta">
            {label ? (
              <Chip tone={state === 'late' ? 'perigo' : block.tone} variant={state === 'now' ? 'solid' : 'soft'}>
                {label}
              </Chip>
            ) : null}
            {block.kind === 'notice' ? <Chip variant="plain">Só aviso</Chip> : null}
            {!compact ? (
              <span className="ev-text-3 block-card__when">
                {block.start_time ? `${block.start_time}–${end} · ` : ''}
                {formatDuration(block.duration_min)}
              </span>
            ) : null}
            {block.steps.length > 0 && !compact ? <span className="ev-text-3">· {block.steps.length} passos</span> : null}
          </span>
        </span>
      </button>
      {block.kind === 'task' && onToggle ? (
        <span className="block-card__actions">
          {onFocus && state === 'now' && !compact ? (
            <button type="button" className="block-card__focus" aria-label={`Modo foco: ${block.title}`} onClick={onFocus}>
              <Timer size={16} aria-hidden />
            </button>
          ) : null}
          {onSkip && !done && state !== 'skipped' && !compact ? (
            <button type="button" className="block-card__skip" aria-label={`Pular ${block.title} hoje`} onClick={onSkip}>
              <SkipForward size={16} aria-hidden />
            </button>
          ) : null}
          <button
            type="button"
            className="ev-check"
            aria-pressed={done}
            aria-label={done ? `Desfazer ${block.title}` : `Concluir ${block.title}`}
            onClick={(event) => onToggle(captureXpOrigin(event.currentTarget))}
          >
            <Check size={20} strokeWidth={3.2} />
          </button>
        </span>
      ) : block.kind === 'notice' ? (
        <Bell size={18} strokeWidth={2.4} className="block-card__bell ev-text-3" aria-hidden />
      ) : null}
    </article>
  );
}
