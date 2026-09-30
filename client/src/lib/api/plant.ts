import type { IUserDocument } from '@/types';
import type {
  PlantCollectionSnapshot,
  PlantHomeSnapshot,
  PlantPhraseSlotCatalog,
  PlantPassiveClaimResult,
  PlantPassiveHarvestResult,
  PlantRewardClaimResult,
  PlantGiftClaimResult,
  PlantSettings,
  PlantWaterResult,
  PlantBoostState,
} from '@shared/myplant';
import { PLANT_WATER_DOSE_ML } from '@shared/myplant';
import { fetchJson } from './client';
import {
  normalizeOptionalPlantSnapshotResult,
  normalizePlantHomeSnapshot,
  normalizePlantSnapshotResult,
} from './plant-snapshot';

export async function getMyPlantHome(): Promise<PlantHomeSnapshot> {
  return normalizePlantHomeSnapshot(await fetchJson<unknown>('/plant/home'));
}

export function getMyPlantCollection(): Promise<PlantCollectionSnapshot> {
  return fetchJson('/plant/collection');
}

export function renameMyPlant(plantId: string, name: string): Promise<{ name: string }> {
  return fetchJson(`/plant/${plantId}/name`, { method: 'PATCH', body: JSON.stringify({ name }) });
}

export function getMyPlantSettings(): Promise<PlantSettings> {
  return fetchJson('/plant/settings');
}

export function getMyPlantPhraseSlotCatalog(): Promise<PlantPhraseSlotCatalog> {
  return fetchJson('/plant/phrase-slots');
}

export function purchaseMyPlantPhraseSlot(idempotencyKey: string): Promise<{
  status: 'purchased' | 'already_applied' | 'insufficient_balance' | 'max_capacity';
  slot?: number;
  currency?: 'leaves' | 'golden_leaves';
  amount?: number;
  balance_after?: number;
  phrase_capacity: number;
  settings: PlantSettings;
  user?: IUserDocument;
  wallet_event?: {
    currency: 'leaves' | 'golden_leaves';
    delta: number;
    balanceAfter: number;
    source: 'myplant_phrase_slot';
  };
}> {
  return fetchJson('/plant/phrase-slots/purchase', {
    method: 'POST',
    body: JSON.stringify({ idempotency_key: idempotencyKey }),
  });
}

export function updateMyPlantSettings(patch: Partial<Omit<PlantSettings, 'custom_phrase_capacity'>>): Promise<PlantSettings> {
  return fetchJson('/plant/settings', { method: 'PATCH', body: JSON.stringify(patch) });
}

export function claimMyPlantGrowthReward(day: number, idempotencyKey: string): Promise<
  PlantRewardClaimResult & {
    user: IUserDocument;
    wallet_events: Array<{
      currency: 'leaves' | 'golden_leaves';
      delta: number;
      balanceAfter: number;
      source: 'reward';
    }>;
  }
> {
  return fetchJson<PlantRewardClaimResult & {
    user: IUserDocument;
    wallet_events: Array<{
      currency: 'leaves' | 'golden_leaves';
      delta: number;
      balanceAfter: number;
      source: 'reward';
    }>;
  }>('/plant/reward/claim', {
    method: 'POST',
    body: JSON.stringify({ day, idempotency_key: idempotencyKey }),
  }).then(normalizePlantSnapshotResult);
}

export function claimMyPlantGift(giftId: string, idempotencyKey: string): Promise<
  PlantGiftClaimResult & {
    user: IUserDocument;
    wallet_events: Array<{
      currency: 'leaves' | 'golden_leaves';
      delta: number;
      balanceAfter: number;
      source: 'myplant_gift';
    }>;
  }
> {
  return fetchJson<PlantGiftClaimResult & {
    user: IUserDocument;
    wallet_events: Array<{
      currency: 'leaves' | 'golden_leaves';
      delta: number;
      balanceAfter: number;
      source: 'myplant_gift';
    }>;
  }>(`/plant/gifts/${encodeURIComponent(giftId)}/claim`, {
    method: 'POST',
    body: JSON.stringify({ idempotency_key: idempotencyKey }),
  }).then(normalizePlantSnapshotResult);
}

export function waterMyPlant(
  idempotencyKey: string,
  amountMl = PLANT_WATER_DOSE_ML,
): Promise<PlantWaterResult> {
  return fetchJson<PlantWaterResult>('/plant/water', {
    method: 'POST',
    body: JSON.stringify({ amount_ml: amountMl, idempotency_key: idempotencyKey }),
  }).then(normalizeOptionalPlantSnapshotResult);
}

export function claimMyPlantPassive(idempotencyKey: string): Promise<
  PlantPassiveClaimResult & {
    user: IUserDocument;
    golden_leaves: number;
    wallet_event: Array<{
      currency: 'leaves' | 'golden_leaves';
      delta: number;
      balanceAfter: number;
      source: 'myplant_passive';
    }>;
  }
> {
  return fetchJson<PlantPassiveClaimResult & {
    user: IUserDocument;
    golden_leaves: number;
    wallet_event: Array<{
      currency: 'leaves' | 'golden_leaves';
      delta: number;
      balanceAfter: number;
      source: 'myplant_passive';
    }>;
  }>('/plant/passive/claim', {
    method: 'POST',
    body: JSON.stringify({ idempotency_key: idempotencyKey }),
  }).then(normalizePlantSnapshotResult);
}

export function harvestMyPlantLeaves(leafIds: string[], idempotencyKey: string): Promise<
  PlantPassiveHarvestResult & {
    user: IUserDocument;
    wallet_event: Array<{
      currency: 'leaves' | 'golden_leaves';
      delta: number;
      balanceAfter: number;
      source: 'myplant_passive';
    }>;
  }
> {
  return fetchJson<PlantPassiveHarvestResult & {
    user: IUserDocument;
    wallet_event: Array<{
      currency: 'leaves' | 'golden_leaves';
      delta: number;
      balanceAfter: number;
      source: 'myplant_passive';
    }>;
  }>('/plant/passive/harvest', {
    method: 'POST',
    body: JSON.stringify({ leaf_ids: leafIds, idempotency_key: idempotencyKey }),
  }).then(normalizePlantSnapshotResult);
}

export function activateMyPlantBoost(action: 'free' | 'butterfly', idempotencyKey: string): Promise<Pick<PlantBoostState, 'active' | 'boost_until' | 'multiplier' | 'free_used_today' | 'rewarded_ads_used' | 'rewarded_ads_remaining' | 'butterfly_available' | 'butterfly_next_check_at'> & {
  status: 'activated' | 'already_active' | 'free_already_used' | 'butterfly_unavailable' | 'already_applied';
}> {
  return fetchJson(`/plant/boost/${action}`, {
    method: 'POST',
    body: JSON.stringify({ idempotency_key: idempotencyKey }),
  });
}
