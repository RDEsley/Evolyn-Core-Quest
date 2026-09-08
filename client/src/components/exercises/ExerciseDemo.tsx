import { useEffect, useState } from 'react';
import { useReducedMotion } from 'framer-motion';
import { Activity, Pause, Play } from 'lucide-react';
import { exerciseMediaUrl } from '@/lib/media';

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
  const source = exerciseMediaUrl(slug);
  const reducedMotion = Boolean(useReducedMotion());
  const [failedSource, setFailedSource] = useState<string | null>(null);
  const [pausedSource, setPausedSource] = useState<string | null>(null);
  const failed = source === failedSource;
  const paused = source === pausedSource;

  useEffect(() => {
    onAvailabilityChange?.(Boolean(source));
  }, [source, onAvailabilityChange]);

  const markFailed = () => {
    setFailedSource(source);
    onAvailabilityChange?.(false);
  };

  const showAnimation = Boolean(source && !failed && !reducedMotion && !paused);
  const unavailable = !source || failed;
  const fallbackMessage = unavailable
    ? 'Demonstração indisponível. Use os passos do guia para executar o movimento.'
    : reducedMotion
      ? 'Animação desativada pela preferência de movimento reduzido.'
      : 'Demonstração pausada.';

  return (
    <div
      className={`exercise-demo ${unavailable ? 'exercise-demo--fallback' : ''} ${className}`.trim()}
    >
      {showAnimation && source ? (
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
      {controls && source && !failed && !reducedMotion && (
        <button
          type="button"
          className="exercise-demo__control"
          aria-pressed={paused}
          aria-label={paused ? 'Reiniciar demonstração' : 'Pausar demonstração'}
          onClick={() => setPausedSource(paused ? null : source)}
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
