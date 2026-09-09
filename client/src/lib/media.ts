import {
  EXERCISE_MEDIA_MANIFEST,
  getExerciseMediaDefinition,
  isExerciseMediaRenderable,
} from '@shared/exercise-media';

export function exerciseMediaAssetUrl(fileName: string): string {
  return `${EXERCISE_MEDIA_MANIFEST.basePath}/${fileName}`;
}

/** Retorna null para mídia ausente e evita uma requisição 404 conhecida. */
export function exerciseMediaUrl(slug: string): string | null {
  const definition = getExerciseMediaDefinition(slug);
  return isExerciseMediaRenderable(definition) && definition.format !== 'procedural'
    ? exerciseMediaAssetUrl(definition.fileName)
    : null;
}

export function hasExerciseMedia(slug: string): boolean {
  return isExerciseMediaRenderable(getExerciseMediaDefinition(slug));
}
