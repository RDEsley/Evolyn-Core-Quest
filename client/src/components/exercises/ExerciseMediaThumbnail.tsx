import { useState } from 'react';
import { useReducedMotion } from 'framer-motion';
import { ImageOff } from 'lucide-react';
import { exerciseMediaUrl } from '@/lib/media';
import {
  getExerciseMediaDefinition,
  isExerciseMediaStaticHold,
} from '@shared/exercise-media';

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
  const definition = getExerciseMediaDefinition(slug);
  const source = exerciseMediaUrl(slug);
  const staticHold = isExerciseMediaStaticHold(definition);
  const holdPendingAsset = staticHold && definition?.format === 'procedural';
  const reducedMotion = Boolean(useReducedMotion());
  const [failedSource, setFailedSource] = useState<string | null>(null);
  const failed = source === failedSource;

  if (holdPendingAsset) {
    return (
      <span className={`exercise-media-thumb--hold-pending ${className}`.trim()} aria-hidden title="Imagem em preparação">
        <ImageOff size={16} aria-hidden />
      </span>
    );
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
