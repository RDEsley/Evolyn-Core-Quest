import { useState } from 'react';
import { useReducedMotion } from 'framer-motion';
import { exerciseMediaUrl } from '@/lib/media';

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
  const reducedMotion = Boolean(useReducedMotion());
  const [failedSource, setFailedSource] = useState<string | null>(null);
  const failed = source === failedSource;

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
