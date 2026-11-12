import { describe, expect, it } from 'vitest';
import { DEFAULT_MYPLANT_APPEARANCE } from '@shared/myplant';
import { EVOLYN_TREE_PALETTES, resolvePlantPalette } from './tree-palette';

describe('MyPlant skin palettes', () => {
  it('keeps the default appearance aligned with the classic Evolyn palette', () => {
    const palette = resolvePlantPalette('default', DEFAULT_MYPLANT_APPEARANCE);
    expect(palette.bark).toEqual(EVOLYN_TREE_PALETTES.default.bark);
    expect(palette.leaves).toEqual(EVOLYN_TREE_PALETTES.default.leaves);
    expect(palette.groundVariant).toBe('meadow');
    expect(palette.flowers).toBeUndefined();
  });

  it('changes each slot independently and produces a deterministic palette', () => {
    const appearance = {
      tree_skin_id: 'myplant_tree_ancient',
      ground_skin_id: 'myplant_ground_bloom',
      leaf_skin_id: 'myplant_leaves_autumn',
    };
    const first = resolvePlantPalette('default', appearance);
    const second = resolvePlantPalette('default', appearance);
    expect(first).toEqual(second);
    expect(first.bark).not.toEqual(EVOLYN_TREE_PALETTES.default.bark);
    expect(first.leaves[0]).toBe('#8f4b2d');
    expect(first.groundVariant).toBe('bloom');
    expect(first.flowers).toHaveLength(3);
  });

  it('gives the ancient tree its own trunk detail and broader canopy shape', () => {
    const ancient = resolvePlantPalette('default', {
      ...DEFAULT_MYPLANT_APPEARANCE,
      tree_skin_id: 'myplant_tree_ancient',
    });
    expect(ancient.treeVariant).toBe('ancient');
    expect(ancient.canopyVariant).toBe('broad');
    expect(ancient.treeAccent).not.toBe(resolvePlantPalette().treeAccent);
  });
});
