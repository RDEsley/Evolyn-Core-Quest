import { Bookmark, Dumbbell, Play, Timer } from 'lucide-react';
import { playClick } from '@/lib/sounds';

interface Props {
  exerciseCount: number;
  estimatedMinutes: number | null;
  disabled: boolean;
  onStart: () => void;
  mode?: 'start' | 'save';
  onSave?: () => void;
  saveLabel?: string;
  resumeAvailable?: boolean;
  onResume?: () => void;
}

export function BuilderStickyBar({
  exerciseCount,
  estimatedMinutes,
  disabled,
  onStart,
  mode = 'start',
  onSave,
  saveLabel = 'Salvar treino',
  resumeAvailable = false,
  onResume,
}: Props) {
  const hasTime = estimatedMinutes !== null && exerciseCount > 0;
  const savingMode = mode === 'save';
  const actionLabel = savingMode ? saveLabel : resumeAvailable ? 'Retomar treino' : 'Treinar';

  return (
    <div
      className="builder-action-shelf"
      role="region"
      aria-label={savingMode ? 'Salvar treino personalizado' : 'Iniciar treino'}
    >
      <div className="builder-action-shelf__inner">
        <div className="flex items-center gap-2 sm:gap-3">
          <div className="builder-start-pills flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto">
            <span className="builder-start-pill builder-start-pill--time">
              <Timer size={13} aria-hidden />
              {hasTime ? `~${estimatedMinutes} min` : '-- min'}
            </span>
            <span className="builder-start-pill builder-start-pill--count">
              <Dumbbell size={13} aria-hidden />
              {exerciseCount} exercício{exerciseCount !== 1 ? 's' : ''}
            </span>
          </div>
          <button
            type="button"
            className={`builder-start-btn${savingMode ? ' builder-start-btn--save' : ''}`}
            onClick={() => {
              playClick();
              (savingMode ? onSave : resumeAvailable && onResume ? onResume : onStart)?.();
            }}
            disabled={savingMode ? disabled || !onSave : resumeAvailable ? !onResume : disabled}
          >
            <span className="builder-start-btn__icon" aria-hidden>
              {savingMode ? <Bookmark size={17} /> : <Play size={18} fill="currentColor" />}
            </span>
            <span className="builder-start-btn__label">{actionLabel}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
