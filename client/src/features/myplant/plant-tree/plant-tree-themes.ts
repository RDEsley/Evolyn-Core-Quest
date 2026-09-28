import type { EvolynPlantPalette, EvolynPlantStage, EvolynPlantTheme } from './plant-tree.types';

export const EVOLYN_PLANT_THEMES: Record<EvolynPlantTheme, EvolynPlantPalette> = {
  default: {
    leaf: { deep: '#28754b', mid: '#55ad6f', light: '#a8df92', vein: '#d8f4b1' },
    trunk: { deep: '#654433', mid: '#986b49', light: '#d0a16b' },
    ground: { grass: '#3e9860', grassLight: '#91d681', soil: '#9b7048', soilLight: '#d6b37a' },
    accent: '#e9c96e',
    aura: '#fff1b2',
  },
};

export const EVOLYN_PLANT_STAGE_CONFIG: Record<
  EvolynPlantStage,
  { scale: number; canopyCount: number }
> = {
  seedling: { scale: 0.48, canopyCount: 1 },
  young: { scale: 0.67, canopyCount: 4 },
  mature: { scale: 0.84, canopyCount: 7 },
  evolved: { scale: 1, canopyCount: 10 },
};
