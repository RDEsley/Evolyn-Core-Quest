import { useState } from 'react';
import { useReducedMotion } from 'framer-motion';
import { exerciseMediaUrl } from '@/lib/media';
import { getExerciseMediaDefinition, isExerciseMediaProcedural } from '@shared/exercise-media';
import { ExerciseMotionDemo } from './ExerciseMotionDemo';

interface Props {
  slug: string;
  name: string;
  className?: string;
  fallbackClassName?: string;
}

export function ExerciseMediaThumbnail({
  slug,
  name,
  className = '',
  fallbackClassName = '',
}: Props) {
  const source = exerciseMediaUrl(slug);
  const procedural = isExerciseMediaProcedural(getExerciseMediaDefinition(slug));
  const reducedMotion = Boolean(useReducedMotion());
  const [failedSource, setFailedSource] = useState<string | null>(null);
  const failed = source === failedSource;

  if (procedural) {
    return <ExerciseMotionDemo slug={slug} name={name} paused className={className} />;
  }

  if (!source || failed || reducedMotion) {
    return (
      <span className={fallbackClassName} aria-hidden>
        {name[0]?.toUpperCase() ?? '?'}
      </span>
    );
  }

  return (
    <img
      src={source}
      alt=""
      loading="lazy"
      decoding="async"
      className={className}
      onError={() => setFailedSource(source)}
    />
  );
}
