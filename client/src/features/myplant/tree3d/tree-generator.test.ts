import { describe, expect, it } from 'vitest';
import { generatePlantTree } from './tree-generator';
import { resolvePlantTreeGrowth } from './tree-growth-model';
import { EVOLYN_TREE_PALETTES } from './tree-palette';

describe('procedural MyPlant tree', () => {
  it('generates stable geometry for the same plant and growth day', () => {
    const first = generatePlantTree('plant-qa-seed', 17, 'd4');
    const second = generatePlantTree('plant-qa-seed', 17, 'd4');

    expect(second).toEqual(first);
    expect(first.canopy).toHaveLength(first.growth.canopyCount);
    expect(first.branches).toHaveLength(first.growth.branchCount);
    expect(first.leaves).toHaveLength(first.growth.leafCount);
  });

  it('grows through staged canopy unlocks and reaches a full day-30 crown', () => {
    const seedling = generatePlantTree('plant-qa-seed', 0, 'd0');
    const earlyTree = generatePlantTree('plant-qa-seed', 6, 'd1');
    const middle = generatePlantTree('plant-qa-seed', 15, 'd0');
    const mature = generatePlantTree('plant-qa-seed', 30, 'd0');

    expect(seedling.canopy).toHaveLength(1);
    expect(seedling.branches).toHaveLength(0);
    expect(seedling.growth.height).toBeCloseTo(1.15);
    expect(earlyTree.canopy).toHaveLength(3);
    expect(earlyTree.growth.height / mature.growth.height).toBeGreaterThan(0.35);
    expect(earlyTree.growth.height / mature.growth.height).toBeLessThan(0.45);
    expect(middle.canopy).toHaveLength(6);
    expect(middle.branches).toHaveLength(10);
    expect(middle.growth.height / mature.growth.height).toBeGreaterThan(0.6);
    expect(middle.growth.height / mature.growth.height).toBeLessThan(0.7);
    expect(mature.canopy).toHaveLength(11);
    expect(mature.branches).toHaveLength(20);
    expect(mature.growth.height).toBeCloseTo(4.55);
  });

  it('clamps explicit growth days and uses stage only when the day is unavailable', () => {
    expect(resolvePlantTreeGrowth(-5, 'd7').day).toBe(0);
    expect(resolvePlantTreeGrowth(45, 'd0').day).toBe(30);
    expect(resolvePlantTreeGrowth(undefined, 'd5').day).toBe(20);
  });

  it('changes deterministic layout when the plant seed changes', () => {
    const first = generatePlantTree('plant-a', 12, 'd0');
    const second = generatePlantTree('plant-b', 12, 'd0');

    expect(second.canopy).not.toEqual(first.canopy);
    expect(second.branches).not.toEqual(first.branches);
  });

  it('provides usable default and summer theme palettes', () => {
    expect(EVOLYN_TREE_PALETTES.default.leaves).toHaveLength(4);
    expect(EVOLYN_TREE_PALETTES.default.bark).toHaveLength(3);
    expect(EVOLYN_TREE_PALETTES.summer.grass).toHaveLength(3);
  });
});
