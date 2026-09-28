import type { EvolynPlantStage } from './plant-tree.types';
const FALLBACK_DAY: Record<EvolynPlantStage, number> = {
  seedling: 0,
  young: 9,
  mature: 20,
  evolved: 30,
};

export interface PlantTreeGrowth {
  day: number;
  phase: number;
  scale: number;
  canopyCount: number;
  branchCount: number;
}

export function resolvePlantTreeGrowth(
  growthDay: number | undefined,
  stage: EvolynPlantStage,
): PlantTreeGrowth {
  const sourceDay = Number.isFinite(growthDay) ? Math.floor(growthDay as number) : FALLBACK_DAY[stage];
  const day = Math.max(0, Math.min(30, sourceDay));
  const progress = day / 30;

  return {
    day,
    phase: Math.round(progress * 7),
    scale: 0.48 + 0.52 * progress,
    canopyCount: Math.max(1, Math.min(10, 1 + Math.floor(day / 3.2))),
    branchCount: Math.min(6, Math.floor(day / 4.5)),
  };
}

export function seededTreeOffset(seed: string, index: number): number {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  hash = Math.imul(hash ^ index, 16777619);
  return ((hash >>> 0) % 2001) / 1000 - 1;
}
