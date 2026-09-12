import manifestJson from './exercise-media.json' with { type: 'json' };
import type { AbdominalTrainingFocus } from './abdominal-training-catalog.js';
import type { ExerciseLaterality } from './types/index.js';

export type ExerciseMediaStatus = 'ready' | 'legacy' | 'missing' | 'needs_review';
export type ExerciseMovementType = 'dynamic' | 'isometric';
export type ExerciseCameraAngle = 'front' | 'side' | 'three_quarter' | 'rear_three_quarter';
export type ExerciseMediaFormat = 'gif' | 'webp' | 'mp4' | 'webm' | 'png' | 'svg' | 'procedural';

export interface ExerciseMediaDefinition {
  slug: string;
  namePt: string;
  fileName: string;
  format: ExerciseMediaFormat;
  status: ExerciseMediaStatus;
  origin?: string | null;
  license?: string | null;
  movementType: ExerciseMovementType;
  laterality: ExerciseLaterality;
  cameraAngle: ExerciseCameraAngle;
  primaryEmphasis: AbdominalTrainingFocus;
  secondaryEmphasis: AbdominalTrainingFocus[];
  targetLoopSeconds: [number, number];
}

export interface ExerciseMediaManifest {
  version: number;
  basePath: string;
  provenance?: { origin: string; license: string };
  output: {
    width: number;
    height: number;
    aspectRatio: string;
    background: string;
    targetFps: number;
    maxBytes: number;
  };
  items: ExerciseMediaDefinition[];
}

export const EXERCISE_MEDIA_MANIFEST = manifestJson as ExerciseMediaManifest;
export const EXERCISE_MEDIA_VERSION = EXERCISE_MEDIA_MANIFEST.version;

const MEDIA_BY_SLUG = new Map(
  EXERCISE_MEDIA_MANIFEST.items.map((definition) => [definition.slug, definition]),
);

export function getExerciseMediaDefinition(slug: string): ExerciseMediaDefinition | null {
  return MEDIA_BY_SLUG.get(slug) ?? null;
}

export function requireExerciseMediaDefinition(slug: string): ExerciseMediaDefinition {
  const definition = getExerciseMediaDefinition(slug);
  if (!definition) throw new Error(`Exercise media is not mapped: ${slug}`);
  return definition;
}

export function isExerciseMediaRenderable(
  definition: ExerciseMediaDefinition | null | undefined,
): definition is ExerciseMediaDefinition {
  return Boolean(definition && definition.status !== 'missing');
}

export function isExerciseMediaProcedural(
  definition: ExerciseMediaDefinition | null | undefined,
): definition is ExerciseMediaDefinition {
  return Boolean(definition?.status === 'ready' && definition.format === 'procedural');
}

/** Holds/isométricos — pose estática (arquivo ou procedural de primeira classe). */
export function isExerciseMediaStaticHold(
  definition: ExerciseMediaDefinition | null | undefined,
): boolean {
  if (!definition || definition.status === 'missing') return false;
  if (definition.movementType !== 'isometric') return false;
  if (definition.format === 'procedural') return true;
  return definition.format === 'png' || definition.format === 'svg' || definition.format === 'webp';
}

/** Só formatos com arquivo real entram no preload via `Image()`. Procedural não tem asset. */
export function needsExerciseMediaFilePreload(
  definition: ExerciseMediaDefinition | null | undefined,
  reducedMotion = false,
): boolean {
  if (!isExerciseMediaRenderable(definition)) return false;
  if (definition.format === 'procedural') return false;
  if (isExerciseMediaStaticHold(definition)) return true;
  return !reducedMotion;
}

export function exerciseMediaFileName(slug: string): string {
  return requireExerciseMediaDefinition(slug).fileName;
}

/** Resolve somente o exercício atual e o próximo; listas nunca entram no preload. */
export function resolveExerciseMediaPreload(
  currentSlug?: string | null,
  nextSlug?: string | null,
  reducedMotion = false,
): ExerciseMediaDefinition[] {
  const selected: ExerciseMediaDefinition[] = [];
  const seen = new Set<string>();
  for (const slug of [currentSlug, nextSlug]) {
    if (!slug || seen.has(slug)) continue;
    const definition = getExerciseMediaDefinition(slug);
    if (!definition || !needsExerciseMediaFilePreload(definition, reducedMotion)) continue;
    seen.add(slug);
    selected.push(definition);
  }
  return selected;
}
