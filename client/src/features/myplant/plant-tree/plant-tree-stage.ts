import type { PlantStage } from '@shared/myplant';
import type { EvolynPlantStage } from './plant-tree.types';

export function plantTreeStageFromMyPlant(stage: PlantStage): EvolynPlantStage {
  if (stage === 'd0' || stage === 'd1') return 'seedling';
  if (stage === 'd2' || stage === 'd3') return 'young';
  if (stage === 'd4' || stage === 'd5') return 'mature';
  return 'evolved';
}
