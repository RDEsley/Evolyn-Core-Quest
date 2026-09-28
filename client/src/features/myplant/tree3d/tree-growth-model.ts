import type { PlantStage } from '@shared/myplant';
import type { PlantTreeGrowth } from './tree3d.types';

const FALLBACK_DAY: Record<PlantStage, number> = {
  d0: 0,
  d1: 4,
  d2: 8,
  d3: 12,
  d4: 16,
  d5: 20,
  d6: 25,
  d7: 30,
};

export const MAX_PLANT_GROWTH_DAY = 30;
export const MAX_TREE_HEIGHT = 4.55;

export function resolvePlantTreeGrowth(growthDay: number | undefined, stage: PlantStage): PlantTreeGrowth {
  const sourceDay = Number.isFinite(growthDay) ? Math.floor(growthDay as number) : FALLBACK_DAY[stage];
  const day = Math.max(0, Math.min(MAX_PLANT_GROWTH_DAY, sourceDay));
  const progress = day / MAX_PLANT_GROWTH_DAY;
  const height = 1.15 + Math.pow(progress, 0.88) * 3.4;
  const canopyCount = [0, 3, 6, 9, 12, 15, 18, 21, 24, 27, 29]
    .filter((unlockDay) => day >= unlockDay).length;
  const leavesPerCluster = Math.round(5 + progress * 5);

  return {
    day,
    phase: Math.round(progress * 7),
    progress,
    height,
    scale: 0.96 + progress * 0.04,
    branchCount: Math.max(0, (canopyCount - 1) * 2),
    canopyCount,
    leafCount: canopyCount * leavesPerCluster,
  };
}
