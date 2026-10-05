import { describe, expect, it } from 'vitest';
import { GARDEN_CATALOG, GARDEN_SPECIES, gardenItemChances, PLANT_SPECIES_KEYS } from '@shared/myplant-catalog';
import { generatePlantTree } from './tree3d/tree-generator';
import { resolvePlantPalette } from './tree3d/tree-palette';
import { DEFAULT_MYPLANT_APPEARANCE } from '@shared/myplant';
import { GIFT_GROUND_POSITIONS, visibleGardenGifts } from './gift-ground-layout';

describe('garden collection models', () => {
  it('has seven unique species, bounded rates, and unique purchasable catalog IDs', () => {
    expect(GARDEN_SPECIES).toHaveLength(7);
    expect(new Set(GARDEN_CATALOG.map(item => item.id)).size).toBe(GARDEN_CATALOG.length);
    expect(GARDEN_SPECIES.map(item => item.leaves_per_day)).toEqual([100,140,200,260,330,400,200]);
    expect(GARDEN_CATALOG.filter(item => item.price === 0).map(item => item.id)).toEqual(['sprout_01']);
  });
  it.each(PLANT_SPECIES_KEYS)('keeps geometry attached and finite through all 31 days: %s', species => {
    for (let day = 0; day <= 30; day++) {
      const tree = generatePlantTree('qa',day,'d0',species);
      expect(tree.trunk.at(-1)?.to).toEqual(tree.canopy[0]?.center);
      for (const branch of [...tree.trunk,...tree.branches]) {
        expect(branch.from.every(Number.isFinite) && branch.to.every(Number.isFinite)).toBe(true);
        expect(branch.radius).toBeGreaterThan(0);
        expect(branch.radius).toBeLessThan(.2);
      }
      expect(tree.canopy.every(c => c.radius > 0 && c.center[1] > 0)).toBe(true);
    }
  });
  it('uses species natural colors, with independent cosmetic overrides', () => {
    const natural = resolvePlantPalette('default',DEFAULT_MYPLANT_APPEARANCE,'cherry_01');
    expect(natural.leaves).toEqual(GARDEN_SPECIES[2]?.colors);
    const skin = resolvePlantPalette('default',{...DEFAULT_MYPLANT_APPEARANCE,leaf_skin_id:'myplant_leaves_ocean',ground_skin_id:'myplant_ground_snow',tree_skin_id:'myplant_tree_ruby',theme_id:'myplant_theme_halloween'},'cherry_01');
    expect(skin.leaves).not.toEqual(natural.leaves); expect(skin.bark).not.toEqual(natural.bark);
    expect(skin.grass).not.toEqual(natural.grass); expect(skin.environment).toBe('myplant_theme_halloween');
  });
  it('renormalizes conditional chances without changing rarity/category weights', () => {
    const eligible = GARDEN_CATALOG.filter(item=>item.price>0);
    expect([...gardenItemChances(eligible).values()].reduce((a,b)=>a+b,0)).toBeCloseTo(1,12);
    const one=eligible.filter(item=>item.id==='aurora_01');
    expect(gardenItemChances(one).get('aurora_01')).toBe(1);
    expect(gardenItemChances([]).size).toBe(0);
  });
  it('keeps persisted gift slots stable and hides overflow, invalid or duplicated slots', () => {
    const gifts=Array.from({length:8},(_,i)=>({id:`gift-${i}`,kind:'evolution' as const,source:'growth' as const,reward_day:null,created_at:'2026-10-05',ground_slot:i<6?i:null}));
    const visible=visibleGardenGifts(gifts); expect(visible).toHaveLength(6);
    expect(visibleGardenGifts([...gifts].reverse()).find(item=>item.gift.id==='gift-2')?.position).toEqual(GIFT_GROUND_POSITIONS[2]);
    expect(visibleGardenGifts([...gifts,{...gifts[0]!,id:'duplicate'},{...gifts[0]!,id:'invalid',ground_slot:99}])).toHaveLength(6);
  });
});
