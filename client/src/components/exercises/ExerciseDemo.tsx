import { useEffect, useState } from 'react';
import { useReducedMotion } from 'framer-motion';
import { Activity, Pause, Play } from 'lucide-react';
import { exerciseMediaUrl } from '@/lib/media';
import {
  getExerciseMediaDefinition,
  isExerciseMediaProcedural,
  isExerciseMediaStaticHold,
} from '@shared/exercise-media';
import { ExerciseMotionDemo } from './ExerciseMotionDemo';

interface Props {
  name: string;
  slug: string;
  className?: string;
  imageClassName?: string;
  decorative?: boolean;
  loading?: 'eager' | 'lazy';
  controls?: boolean;
  onAvailabilityChange?: (available: boolean) => void;
}

export function ExerciseDemo({
  name,
  slug,
  className = '',
  imageClassName = '',
  decorative = false,
  loading = 'lazy',
  controls = false,
  onAvailabilityChange,
}: Props) {
  const definition = getExerciseMediaDefinition(slug);
  const source = exerciseMediaUrl(slug);
  const procedural = isExerciseMediaProcedural(definition);
  const staticHold = isExerciseMediaStaticHold(definition);
  const reducedMotion = Boolean(useReducedMotion());
  const [failedSource, setFailedSource] = useState<string | null>(null);
  const [pausedSource, setPausedSource] = useState<string | null>(null);
  const failed = source === failedSource;
  const pauseKey = procedural ? `procedural:${slug}` : source;
  const paused = pauseKey === pausedSource;

  useEffect(() => {
    onAvailabilityChange?.(Boolean(source || procedural || staticHold));
  }, [source, procedural, staticHold, onAvailabilityChange]);

  const markFailed = () => {
    setFailedSource(source);
    onAvailabilityChange?.(Boolean(procedural || staticHold));
  };

  const holdPose = staticHold;
  const showAnimation = Boolean(
    (source && !failed && (!reducedMotion || holdPose) && !paused) ||
      (procedural && holdPose),
  );
  const unavailable = (!source && !procedural) || (failed && !procedural);
  const fallbackMessage = unavailable
    ? 'Demonstração indisponível. Use os passos do guia para executar o movimento.'
    : holdPose
      ? 'Posição de referência (hold).'
      : reducedMotion
        ? 'Animação desativada pela preferência de movimento reduzido.'
        : 'Demonstração pausada.';

  return (
    <div
      className={`exercise-demo ${unavailable ? 'exercise-demo--fallback' : ''} ${holdPose ? 'exercise-demo--static-hold' : ''} ${className}`.trim()}
    >
      {procedural ? (
        <ExerciseMotionDemo
          slug={slug}
          name={name}
          paused={holdPose ? true : paused || reducedMotion}
          className={`${imageClassName}${holdPose ? ' is-hold-static' : ''}`.trim()}
        />
      ) : showAnimation && source ? (
        <img
          src={source}
          alt={decorative ? '' : `Demonstração de ${name}`}
          aria-hidden={decorative || undefined}
          className={`exercise-demo__image ${imageClassName}`.trim()}
          loading={loading}
          decoding="async"
          fetchPriority={loading === 'eager' ? 'high' : 'auto'}
          onError={markFailed}
        />
      ) : (
        <div
          className="exercise-demo__fallback"
          role={decorative ? undefined : 'img'}
          aria-hidden={decorative || undefined}
          aria-label={decorative ? undefined : `${fallbackMessage} ${name}`}
        >
          <Activity size={34} aria-hidden />
          <strong>{name}</strong>
          <span>{fallbackMessage}</span>
        </div>
      )}
      {controls && !holdPose && (source || procedural) && !failed && !reducedMotion && (
        <button
          type="button"
          className="exercise-demo__control"
          aria-pressed={paused}
          aria-label={paused ? 'Reiniciar demonstração' : 'Pausar demonstração'}
          onClick={() => setPausedSource(paused ? null : pauseKey)}
        >
          {paused ? (
            <Play size={15} fill="currentColor" aria-hidden />
          ) : (
            <Pause size={15} aria-hidden />
          )}
          {paused ? 'Reiniciar' : 'Pausar'}
        </button>
      )}
    </div>
  );
}
