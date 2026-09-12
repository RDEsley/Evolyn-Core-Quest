import { useEffect, useState } from 'react';
import { useReducedMotion } from 'framer-motion';
import { Activity, ImageOff, Pause, Play } from 'lucide-react';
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

/** Hold isométrico sem arquivo real — placeholder limpo, sem boneco procedural. */
function HoldPendingPlaceholder({
  name,
  decorative,
  className,
}: {
  name: string;
  decorative?: boolean;
  className?: string;
}) {
  return (
    <div
      className={`exercise-demo__hold-pending ${className ?? ''}`.trim()}
      role={decorative ? undefined : 'img'}
      aria-hidden={decorative || undefined}
      aria-label={decorative ? undefined : `${name}. Imagem em preparação.`}
    >
      <ImageOff size={28} aria-hidden />
      <strong>{name}</strong>
      <span>Imagem em preparação</span>
    </div>
  );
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
  /** Hold isométrico ainda sem asset de arquivo — não usar stick-figure. */
  const holdPendingAsset = staticHold && procedural;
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
  const showFileMedia = Boolean(
    source && !failed && !procedural && (!reducedMotion || holdPose) && !paused,
  );
  const showDynamicProcedural = Boolean(procedural && !holdPendingAsset);
  const unavailable = (!source && !procedural && !staticHold) || (failed && !procedural && !staticHold);
  const fallbackMessage = unavailable
    ? 'Demonstração indisponível. Use os passos do guia para executar o movimento.'
    : holdPose
      ? 'Posição de referência (hold).'
      : reducedMotion
        ? 'Animação desativada pela preferência de movimento reduzido.'
        : 'Demonstração pausada.';

  return (
    <div
      className={`exercise-demo ${unavailable ? 'exercise-demo--fallback' : ''} ${holdPose ? 'exercise-demo--static-hold' : ''} ${holdPendingAsset ? 'exercise-demo--hold-pending' : ''} ${className}`.trim()}
    >
      {holdPendingAsset ? (
        <HoldPendingPlaceholder name={name} decorative={decorative} className={imageClassName} />
      ) : showDynamicProcedural ? (
        <ExerciseMotionDemo
          slug={slug}
          name={name}
          paused={paused || reducedMotion}
          className={imageClassName}
        />
      ) : showFileMedia && source ? (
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
      {controls && !holdPose && (source || showDynamicProcedural) && !failed && !reducedMotion && (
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
