import type { PlantPendingGift } from '@shared/myplant';
import type { TreePoint } from './tree3d/tree3d.types';

export const GIFT_GROUND_LAYOUT_VERSION = 1;
export const GIFT_GROUND_POSITIONS: readonly TreePoint[] = [
  [-1.18, .24, -.56], [0, .24, -.84], [1.18, .24, -.56],
  [-1.18, .24, .56], [0, .24, .84], [1.18, .24, .56],
];
export function visibleGardenGifts(gifts: PlantPendingGift[]) {
  const slots = new Set<number>();
  return gifts.flatMap((gift, index) => {
    const slot = gift.ground_slot === undefined ? index : gift.ground_slot;
    if (slot === null || !Number.isInteger(slot) || slot < 0 || slot >= 6 || slots.has(slot)) return [];
    slots.add(slot);
    return [{ gift, position: GIFT_GROUND_POSITIONS[slot]! }];
  });
}
