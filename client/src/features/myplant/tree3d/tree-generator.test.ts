import { describe, expect, it } from 'vitest';
import { generatePlantTree, TRUNK_SEGMENT_TAPER } from './tree-generator';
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
    expect(seedling.growth.height).toBeCloseTo(0.78);
    expect(seedling.growth.height / mature.growth.height).toBeLessThan(0.2);
    expect(seedling.trunk[0]!.radius).toBeLessThan(mature.trunk[0]!.radius);
    expect(earlyTree.canopy).toHaveLength(3);
    expect(earlyTree.growth.height / mature.growth.height).toBeGreaterThan(0.3);
    expect(earlyTree.growth.height / mature.growth.height).toBeLessThan(0.35);
    expect(middle.canopy).toHaveLength(6);
    expect(middle.branches).toHaveLength(10);
    expect(middle.growth.height / mature.growth.height).toBeGreaterThan(0.5);
    expect(middle.growth.height / mature.growth.height).toBeLessThan(0.55);
    expect(mature.canopy).toHaveLength(11);
    expect(mature.branches).toHaveLength(20);
    expect(mature.growth.height).toBeCloseTo(4.55);
    expect(earlyTree.trunk.at(-1)!.to).toEqual(earlyTree.canopy[0]!.center);
    expect(mature.trunk.at(-1)!.to).toEqual(mature.canopy[0]!.center);
  });

  it('keeps a finite, non-empty tree model at every supported growth day', () => {
    for (let day = 0; day <= 30; day += 1) {
      const tree = generatePlantTree('plant-qa-seed', day, 'd0');
      expect(tree.growth.height).toBeGreaterThan(0);
      expect(Number.isFinite(tree.growth.height)).toBe(true);
      expect(tree.canopy.length).toBeGreaterThan(0);
      expect(tree.canopy).toHaveLength(tree.growth.canopyCount);
      expect(tree.branches).toHaveLength(tree.growth.branchCount);
      expect(tree.leaves).toHaveLength(tree.growth.leafCount);
      expect(tree.trunk.every((segment) => segment.radius > 0 && segment.from.every(Number.isFinite) && segment.to.every(Number.isFinite))).toBe(true);
    }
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

  it('tapers the trunk continuously instead of restarting thicker at each section', () => {
    for (let day = 0; day <= 30; day += 1) {
      const tree = generatePlantTree('continuous-trunk', day, 'd0');
      tree.trunk.slice(1).forEach((segment, index) => {
        const previous = tree.trunk[index]!;
        expect(segment.from).toEqual(previous.to);
        expect(segment.radius).toBeCloseTo(previous.radius * TRUNK_SEGMENT_TAPER);
      });
    }
  });

  it('connects every seedling stem to its crown even when the plant seed changes', () => {
    for (let index = 0; index < 100; index += 1) {
      for (let day = 0; day < 3; day += 1) {
        const tree = generatePlantTree(`seedling-${index}`, day, 'd0');
        const crown = tree.canopy[0]!;
        const tip = tree.trunk.at(-1)!.to;
        const coreDistance = ((tip[0] - crown.center[0]) / (crown.radius * 0.62)) ** 2
          + ((tip[1] - crown.center[1]) / (crown.radius * 0.92)) ** 2
          + ((tip[2] - crown.center[2]) / (crown.radius * 0.62)) ** 2;
        expect(coreDistance).toBeLessThan(1);
      }
    }
  });

  it('provides usable default and summer theme palettes', () => {
    expect(EVOLYN_TREE_PALETTES.default.leaves).toHaveLength(4);
    expect(EVOLYN_TREE_PALETTES.default.bark).toHaveLength(3);
    expect(EVOLYN_TREE_PALETTES.summer.grass).toHaveLength(3);
  });

  it('keeps every branch thinner than its parent trunk and ends it inside foliage', () => {
    for (let day = 3; day <= 30; day += 1) {
      const tree = generatePlantTree('branch-proportion', day, 'd0');
      tree.canopy.slice(1).forEach((crown, index) => {
        const root = tree.branches[index * 2]!;
        const tip = tree.branches[index * 2 + 1]!;
        const parent = tree.trunk.find((segment) => root.from[1] <= segment.to[1])!;
        expect(root.radius).toBeLessThanOrEqual(parent.radius * 0.4);
        expect(tip.radius).toBeCloseTo(root.radius * 0.72);
        expect(tip.from).toEqual(root.to);
        expect(Math.hypot(...tip.to.map((value, axis) => value - crown.center[axis]))).toBeLessThan(crown.radius * 0.2);
        expect(root.from[1]).toBeLessThan(tree.trunk.at(-1)!.to[1]);
        expect(Math.hypot(...tip.to.map((value, axis) => value - root.from[axis]))).toBeLessThan(tree.growth.height * 0.36);
      });
    }
  });

  it('keeps the mature apex overlapping the main crown without an isolated upper pole', () => {
    for (let index = 0; index < 30; index += 1) {
      const tree = generatePlantTree(`mature-apex-${index}`, 30, 'd7');
      const apex = tree.canopy.find((cluster) => cluster.unlockDay === 27)!;
      const center = tree.canopy[0]!;
      expect(Math.hypot(...apex.center.map((value, axis) => value - center.center[axis]))).toBeLessThan((apex.radius + center.radius) * 0.82);
      expect(apex.center[1]).toBeLessThan(tree.growth.height);
    }
  });

  it('makes a short seedling stem below broad true leaves', () => {
    for (let day = 0; day < 3; day += 1) {
      const tree = generatePlantTree('seedling-proportion', day, 'd0');
      expect(tree.trunk.at(-1)!.to[1]).toBeCloseTo(tree.growth.height * 0.54);
      expect(tree.canopy[0]!.radius / tree.growth.height).toBeCloseTo(0.23);
      expect(tree.branches).toHaveLength(0);
    }
  });
});
