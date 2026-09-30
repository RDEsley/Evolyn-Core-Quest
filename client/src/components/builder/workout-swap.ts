import type { WorkoutQueueItem } from '@/types';

interface SwapConstraints {
  pinnedSlugs: string[];
  blockedSlugs: string[];
  eligibleSlugs: Set<string>;
  maxExercises?: number;
}

export function isValidWorkoutVariation(
  current: WorkoutQueueItem[],
  candidate: WorkoutQueueItem[],
  { pinnedSlugs, blockedSlugs, eligibleSlugs, maxExercises = 10 }: SwapConstraints,
): boolean {
  if (candidate.length === 0 || candidate.length > maxExercises) return false;

  const candidateSlugs = candidate.map((item) => item.slug);
  const candidateSet = new Set(candidateSlugs);
  const currentSet = new Set(current.map((item) => item.slug));
  const pinned = new Set(pinnedSlugs);

  if (candidateSlugs.some((slug) => blockedSlugs.includes(slug) || !eligibleSlugs.has(slug))) return false;
  if (current.some((item) => pinned.has(item.slug) && !candidateSet.has(item.slug))) return false;

  const currentMovable = [...currentSet].filter((slug) => !pinned.has(slug));
  const candidateMovable = [...new Set(candidateSlugs)].filter((slug) => !pinned.has(slug));
  const removed = currentMovable.filter((slug) => !candidateMovable.includes(slug)).length;
  const added = candidateMovable.filter((slug) => !currentMovable.includes(slug)).length;
  const requiredChanges = Math.max(1, Math.ceil(currentMovable.length * 0.25));
  return removed >= requiredChanges && added >= requiredChanges;
}
