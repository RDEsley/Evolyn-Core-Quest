import { describe, expect, it } from 'vitest';
import { normalizePlantGiftRewards } from '@shared/myplant';

describe('normalizePlantGiftRewards', () => {
  it('reads legacy leaf receipts without changing their reward values', () => {
    expect(normalizePlantGiftRewards(undefined, { leaves: 30, golden_leaves: 2 })).toEqual([
      { type: 'leaves', amount: 30 },
      { type: 'golden_leaves', amount: 2 },
    ]);
  });

  it('accepts server-returned XP and inventory item rewards in the typed receipt', () => {
    expect(normalizePlantGiftRewards([
      { type: 'leaves', amount: 100 },
      { type: 'xp', amount: 25 },
      { type: 'item', item_id: 'frozen_streak', amount: 1, label: 'Frozen Streak' },
    ])).toEqual([
      { type: 'leaves', amount: 100 },
      { type: 'xp', amount: 25 },
      { type: 'item', item_id: 'frozen_streak', amount: 1, label: 'Frozen Streak' },
    ]);
  });

  it('ignores malformed reward entries and never trusts non-positive amounts', () => {
    expect(normalizePlantGiftRewards([
      { type: 'xp', amount: -1 },
      { type: 'item', item_id: '', amount: 4 },
      { type: 'unknown', amount: 8 },
    ], { leaves: 5 })).toEqual([{ type: 'leaves', amount: 5 }]);
  });
  it('retains species rarity and saved duplicate compensation in receipts', () => {
    expect(normalizePlantGiftRewards([
      { type: 'plant_species', item_id: 'cherry_01', label: 'Cerejeira', rarity: 'epico', amount: 1, plant_id: 'tree' },
      { type: 'leaves', amount: 1125, label: 'Cerejeira', compensated: true },
    ])).toEqual([
      { type: 'plant_species', item_id: 'cherry_01', label: 'Cerejeira', rarity: 'epico', amount: 1, plant_id: 'tree' },
      { type: 'leaves', amount: 1125, label: 'Cerejeira', compensated: true },
    ]);
  });
});
