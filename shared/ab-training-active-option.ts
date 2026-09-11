import type { AbTrainingIntensity, AbTrainingProfileV2 } from './types/index.js';
import { isCustomAbTrainingProfile } from './ab-training-profile.js';

export type PlanIntensityOptionId = AbTrainingIntensity | 'custom';

/** Qual card de intensidade deve mostrar o check — plano persistido/ativo. */
export function resolveActivePlanIntensityOption(
  profile: AbTrainingProfileV2 | null | undefined,
): PlanIntensityOptionId | null {
  if (!profile) return null;
  if (isCustomAbTrainingProfile(profile)) return 'custom';
  if (profile.mode === 'custom') return 'custom';
  return profile.intensity;
}

export function isPlanIntensityOptionActive(
  profile: AbTrainingProfileV2 | null | undefined,
  optionId: PlanIntensityOptionId,
): boolean {
  return resolveActivePlanIntensityOption(profile) === optionId;
}
