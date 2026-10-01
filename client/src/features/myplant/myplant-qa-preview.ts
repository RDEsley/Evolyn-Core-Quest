import type { GardenTime, PlantAppearance, PlantPendingGift, PlantPendingLeaf, PlantGiftKind } from '@shared/myplant';

export interface MyPlantQaPreview {
  gardenTime: GardenTime | null;
  theme: 'default' | 'summer' | null;
  appearance: Partial<PlantAppearance>;
  hydrationProgress: number | null;
  beeBoostActive: boolean | null;
  beeBoostUntil: string | null;
  butterflyAvailable: boolean | null;
  butterflyPreviewCollected: boolean;
  pendingLeaves: PlantPendingLeaf[] | null;
  pendingGifts: PlantPendingGift[] | null;
  phraseBubble: boolean | null;
  pendingEvolution: boolean;
}

export const EMPTY_MYPLANT_QA_PREVIEW: MyPlantQaPreview = {
  gardenTime: null,
  theme: null,
  appearance: {},
  hydrationProgress: null,
  beeBoostActive: null,
  beeBoostUntil: null,
  butterflyAvailable: null,
  butterflyPreviewCollected: false,
  pendingLeaves: null,
  pendingGifts: null,
  phraseBubble: null,
  pendingEvolution: false,
};

export function createPreviewLeaves(count: number, tone: PlantPendingLeaf['tone'] = 'common'): PlantPendingLeaf[] {
  const createdAt = new Date().toISOString();
  return Array.from({ length: Math.max(0, Math.min(100, Math.trunc(count))) }, (_, index) => ({
    id: `qa-preview-leaf-${tone}-${index + 1}`,
    tone,
    created_at: createdAt,
  }));
}

export function createPreviewGift(kind: PlantGiftKind): PlantPendingGift {
  return {
    id: `qa-preview-gift:${kind}`,
    kind,
    source: kind === 'watering' ? 'watering' : 'growth',
    reward_day: kind === 'mega' ? 30 : kind === 'evolution' ? 10 : null,
    created_at: new Date().toISOString(),
  };
}
