import { GARDEN_ITEM_BY_ID, type GardenSpeciesKey } from '@shared/myplant-catalog';
import { DEFAULT_MYPLANT_APPEARANCE, type GardenTime, type PlantAppearance } from '@shared/myplant';
import type { EvolynTreeTheme, TreePalette } from './tree3d.types';

export const EVOLYN_TREE_PALETTES: Record<EvolynTreeTheme, TreePalette> = {
  default: {
    leaves: ['#286e4d', '#3d9561', '#69b979', '#a2d98d'],
    bark: ['#674935', '#916549', '#b4865b'],
    grass: ['#5ca65f', '#78bc6c', '#9bd47c'],
    soil: ['#79543b', '#93694a', '#ad8059'],
    stone: '#b5c9a0',
    accent: '#f5d778',
    treeAccent: '#b4865b',
    treeVariant: 'classic',
    canopyVariant: 'balanced',
  },
  summer: {
    leaves: ['#276d48', '#438f52', '#6aaf5f', '#a6cf6c'],
    bark: ['#684632', '#956144', '#bd8253'],
    grass: ['#5b9c50', '#75b65d', '#a5cd72'],
    soil: ['#76503a', '#916448', '#ae7953'],
    stone: '#c6c89b',
    accent: '#f5d778',
    treeAccent: '#bd8253',
    treeVariant: 'classic',
    canopyVariant: 'balanced',
  },
};

export function resolvePlantPalette(
  theme: EvolynTreeTheme = 'default',
  appearance: PlantAppearance = DEFAULT_MYPLANT_APPEARANCE,
  species: GardenSpeciesKey = 'sprout_01',
): TreePalette {
  const base = EVOLYN_TREE_PALETTES[theme] ?? EVOLYN_TREE_PALETTES.default;
  const barkItem = GARDEN_ITEM_BY_ID[appearance.tree_skin_id];
  const leafItem = GARDEN_ITEM_BY_ID[appearance.leaf_skin_id];
  const groundItem = GARDEN_ITEM_BY_ID[appearance.ground_skin_id];
  const themeItem = GARDEN_ITEM_BY_ID[appearance.theme_id ?? 'default'];
  const naturalLeaves = GARDEN_ITEM_BY_ID[species]?.colors as unknown as TreePalette['leaves'] | undefined;
  const bark = appearance.tree_skin_id === 'myplant_tree_ancient'
    ? ['#503a2d', '#75543b', '#9d7652'] as const
    : base.bark;
  const leaves = appearance.leaf_skin_id === 'myplant_leaves_autumn'
    ? ['#8f4b2d', '#bc6338', '#df8d42', '#f0c86a'] as const
    : base.leaves;
  const bloomGround = appearance.ground_skin_id === 'myplant_ground_bloom';

  return {
    ...base,
    bark: barkItem?.category === 'tree' ? barkItem.colors as unknown as TreePalette['bark'] : bark,
    treeAccent: appearance.tree_skin_id === 'myplant_tree_ancient' ? '#c1a178' : base.treeAccent,
    treeVariant: appearance.tree_skin_id === 'myplant_tree_ancient' ? 'ancient' : 'classic',
    canopyVariant: appearance.tree_skin_id === 'myplant_tree_ancient' ? 'broad' : 'balanced',
    leaves: leafItem?.category === 'leaves' ? leafItem.colors as unknown as TreePalette['leaves'] : appearance.leaf_skin_id === 'myplant_leaves_autumn' ? leaves : naturalLeaves ?? leaves,
    grass: groundItem?.category === 'ground' ? groundItem.colors as unknown as TreePalette['grass'] : bloomGround ? ['#519963', '#73b77a', '#a6d58d'] as const : base.grass,
    soil: bloomGround ? ['#725343', '#94715a', '#b79170'] as const : base.soil,
    stone: bloomGround ? '#d2dabc' : base.stone,
    accent: appearance.leaf_skin_id === 'myplant_leaves_autumn' ? '#f0bd63' : base.accent,
    flowers: bloomGround || themeItem?.id === 'myplant_theme_spring' ? ['#f2d170', '#e89ca0', '#f7f1d8'] : undefined,
    environment: themeItem?.id,
    groundDecoration: groundItem?.category === 'ground' ? groundItem.id : undefined,
    groundVariant: bloomGround || themeItem?.id === 'myplant_theme_spring' ? 'bloom' : 'meadow',
  };
}

export const EVOLYN_GARDEN_SKIES: Record<GardenTime, { sky: string; haze: string; distant: string }> = {
  morning: { sky: '#cfede7', haze: '#f4e9c9', distant: '#bbd2a5' },
  day: { sky: '#bce8e6', haze: '#deedcc', distant: '#a8cb9b' },
  sunset: { sky: '#ecc7bc', haze: '#efdabf', distant: '#b7c7a1' },
  night: { sky: '#244958', haze: '#526f68', distant: '#829c76' },
};
