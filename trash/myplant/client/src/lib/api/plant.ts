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
import type { GardenCatalogSnapshot } from '@shared/myplant-catalog';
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

export type PlantActiveTarget = { plant_id: string; active_revision: number };
export const activePlantTarget = (snapshot: PlantHomeSnapshot): PlantActiveTarget | undefined =>
  snapshot.active_revision === undefined ? undefined : { plant_id: snapshot.plant_id, active_revision: snapshot.active_revision };
export const getMyPlantCatalog = () => fetchJson<GardenCatalogSnapshot>('/plant/catalog');
export const getMyPlantJourney = (id: string) => fetchJson<{ plant_id: string; display_name?: string; growth_day: number; rewards: PlantHomeSnapshot['rewards']; pending_gifts: PlantHomeSnapshot['pending_gifts'] }>(`/plant/${encodeURIComponent(id)}/journey`);
export const activateMyPlantSpecies = (id: string, revision: number, key: string) => fetchJson<{ snapshot: PlantHomeSnapshot }>(`/plant/${encodeURIComponent(id)}/activate`, { method: 'POST', body: JSON.stringify({ active_revision: revision, idempotency_key: key }) }).then(plantChanged);
export const purchaseMyPlantItem = (id: string, species: boolean, key: string) => fetchJson<{ user: IUserDocument }>(`/plant/${species ? 'species' : 'cosmetics'}/${encodeURIComponent(id)}/purchase`, { method: 'POST', body: JSON.stringify({ idempotency_key: key }) });

function plantChanged<T>(result: T): T {
  window.dispatchEvent(new Event('evolyn:myplant-reminders-updated'));
  return result;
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

export function claimMyPlantGrowthReward(day: number, idempotencyKey: string, plantId?: string): Promise<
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
    body: JSON.stringify({ day, plant_id: plantId, idempotency_key: idempotencyKey }),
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
  target?: PlantActiveTarget,
): Promise<PlantWaterResult> {
  return fetchJson<PlantWaterResult>('/plant/water', {
    method: 'POST',
    body: JSON.stringify({ amount_ml: amountMl, idempotency_key: idempotencyKey, ...target }),
  }).then(normalizeOptionalPlantSnapshotResult).then(plantChanged);
}

export function claimMyPlantPassive(idempotencyKey: string, target?: PlantActiveTarget): Promise<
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
    body: JSON.stringify({ idempotency_key: idempotencyKey, ...target }),
  }).then(normalizePlantSnapshotResult);
}

export function harvestMyPlantLeaves(leafIds: string[], idempotencyKey: string, target?: PlantActiveTarget): Promise<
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
    body: JSON.stringify({ leaf_ids: leafIds, idempotency_key: idempotencyKey, ...target }),
  }).then(normalizePlantSnapshotResult);
}

export function activateMyPlantBoost(action: 'free' | 'butterfly', idempotencyKey: string, target?: PlantActiveTarget): Promise<Pick<PlantBoostState, 'active' | 'boost_until' | 'multiplier' | 'free_used_today' | 'rewarded_ads_used' | 'rewarded_ads_remaining' | 'butterfly_available' | 'butterfly_next_check_at'> & {
  status: 'activated' | 'already_active' | 'free_already_used' | 'butterfly_unavailable' | 'already_applied';
}> {
  return fetchJson(`/plant/boost/${action}`, {
    method: 'POST',
    body: JSON.stringify({ idempotency_key: idempotencyKey, ...target }),
  });
}
