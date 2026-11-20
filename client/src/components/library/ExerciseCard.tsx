import { memo, useState } from 'react';
import { ExerciseVideoModal } from '@/components/library/ExerciseVideoModal';
import {
  ExercisePlayButton,
  PreferenceToggleButtons,
} from '@/components/library/PreferenceToggleButtons';
import { ExerciseMediaThumbnail } from '@/components/exercises/ExerciseMediaThumbnail';
import type { IExerciseDocument } from '@/types';
import { PRIORIDADE_LABELS } from '@/types';
import { formatExerciseName } from '@/types';
import { MuscleZoneLabel } from '@/components/library/MuscleZoneLabel';

interface Props {
  exercise: IExerciseDocument;
  compact?: boolean;
  isPinned?: boolean;
  isBlocked?: boolean;
  onTogglePin?: (slug: string) => void;
  onToggleBlock?: (slug: string) => void;
  onAddToWorkout?: (slug: string) => void;
  isAddedToWorkout?: boolean;
}

export const ExerciseCard = memo(function ExerciseCard({
  exercise,
  compact,
  isPinned = false,
  isBlocked = false,
  onTogglePin,
  onToggleBlock,
  onAddToWorkout,
  isAddedToWorkout = false,
}: Props) {
  const displayName = formatExerciseName(exercise);
  const [showVideo, setShowVideo] = useState(false);

  const handlePlay = () => {
    setShowVideo(true);
  };

  return (
    <>
      <article className={`library-exercise-card ${compact ? 'p-2' : ''}`}>
        <div className="library-exercise-card__main">
          <div className="library-exercise-card__media">
            <ExerciseMediaThumbnail
              slug={exercise.slug}
              name={displayName}
              fallbackClassName="library-exercise-card__fallback"
            />
          </div>
          <div className="library-exercise-card__content">
            <h3 className="library-exercise-card__title">{displayName}</h3>
            <div className="library-exercise-card__details">
              <MuscleZoneLabel muscle={exercise.musculo_principal} showHint className="text-xs" />
              <p className="library-exercise-card__meta">
                Nv.{exercise.nivel} · {exercise.tempo_recomendado}s
              </p>
            </div>
            <span className="library-exercise-card__badge">
              {PRIORIDADE_LABELS[exercise.prioridade]}
            </span>
          </div>
        </div>
        {!compact && exercise.descricao && (
          <p className="library-exercise-card__description">{exercise.descricao}</p>
        )}
        <footer className="library-exercise-card__actions">
          <ExercisePlayButton onClick={handlePlay} className="library-exercise-card__play" />
          {onAddToWorkout ? (
            <button
              type="button"
              className={`library-exercise-card__add${isAddedToWorkout ? ' library-exercise-card__add--added' : ''}`}
              onClick={() => onAddToWorkout(exercise.slug)}
              aria-label={isAddedToWorkout ? `${displayName} já está na fila` : `Adicionar ${displayName} à fila`}
              aria-pressed={isAddedToWorkout}
              disabled={isAddedToWorkout}
            >
              {isAddedToWorkout ? 'Adicionado' : 'Adicionar'}
            </button>
          ) : null}
          {onTogglePin && onToggleBlock && (
            <PreferenceToggleButtons
              isPinned={isPinned}
              isBlocked={isBlocked}
              onTogglePin={() => onTogglePin(exercise.slug)}
              onToggleBlock={() => onToggleBlock(exercise.slug)}
            />
          )}
        </footer>
      </article>

      {showVideo && <ExerciseVideoModal exercise={exercise} onClose={() => setShowVideo(false)} />}
    </>
  );
});
