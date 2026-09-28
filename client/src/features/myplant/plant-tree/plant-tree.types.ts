export type EvolynPlantStage = 'seedling' | 'young' | 'mature' | 'evolved';

/** The shipped tree has one finished look. New palettes can be added as real art arrives. */
export type EvolynPlantTheme = 'default';

export type EvolynPlantQuality = 'auto' | 'low' | 'high';
export type EvolynGrassVariant = 'meadow';

export interface EvolynPlantPalette {
  leaf: { deep: string; mid: string; light: string; vein: string };
  trunk: { deep: string; mid: string; light: string };
  ground: { grass: string; grassLight: string; soil: string; soilLight: string };
  accent: string;
  aura: string;
}

export type EvolynPlantPaletteOverrides = {
  leaf?: Partial<EvolynPlantPalette['leaf']>;
  trunk?: Partial<EvolynPlantPalette['trunk']>;
  ground?: Partial<EvolynPlantPalette['ground']>;
  accent?: string;
  aura?: string;
};
