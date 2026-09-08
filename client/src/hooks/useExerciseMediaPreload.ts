import { useEffect } from 'react';
import { useReducedMotion } from 'framer-motion';
import { resolveExerciseMediaPreload } from '@shared/exercise-media';
import { exerciseMediaAssetUrl } from '@/lib/media';

/** Aquece apenas a mídia atual e a seguinte durante uma sessão de treino. */
export function useExerciseMediaPreload(
  currentSlug?: string | null,
  nextSlug?: string | null,
): void {
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    if (typeof Image === 'undefined') return;

    for (const media of resolveExerciseMediaPreload(currentSlug, nextSlug, Boolean(reducedMotion))) {
      const image = new Image();
      image.decoding = 'async';
      image.src = exerciseMediaAssetUrl(media.fileName);
    }
  }, [currentSlug, nextSlug, reducedMotion]);
}
