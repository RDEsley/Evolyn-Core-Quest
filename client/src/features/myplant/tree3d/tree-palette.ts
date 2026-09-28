import type { GardenTime } from '@shared/myplant';
import type { EvolynTreeTheme, TreePalette } from './tree3d.types';

export const EVOLYN_TREE_PALETTES: Record<EvolynTreeTheme, TreePalette> = {
  default: {
    leaves: ['#286e4d', '#3d9561', '#69b979', '#a2d98d'],
    bark: ['#674935', '#916549', '#b4865b'],
    grass: ['#5ca65f', '#78bc6c', '#9bd47c'],
    soil: ['#79543b', '#93694a', '#ad8059'],
    stone: '#b5c9a0',
    accent: '#f5d778',
  },
  summer: {
    leaves: ['#276d48', '#438f52', '#6aaf5f', '#a6cf6c'],
    bark: ['#684632', '#956144', '#bd8253'],
    grass: ['#5b9c50', '#75b65d', '#a5cd72'],
    soil: ['#76503a', '#916448', '#ae7953'],
    stone: '#c6c89b',
    accent: '#f5d778',
  },
};

export const EVOLYN_GARDEN_SKIES: Record<GardenTime, { sky: string; haze: string; distant: string }> = {
  morning: { sky: '#d7f1ec', haze: '#f5f1d8', distant: '#c1dba9' },
  day: { sky: '#c8eeed', haze: '#f5f0d6', distant: '#b8d99e' },
  sunset: { sky: '#eed6c8', haze: '#f2e7cf', distant: '#c2d5a9' },
  night: { sky: '#244958', haze: '#526f68', distant: '#829c76' },
};
