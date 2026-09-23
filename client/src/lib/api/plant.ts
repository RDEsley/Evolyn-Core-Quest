import type { IUserDocument } from '@/types';
import type {
  PlantCollectionSnapshot,
  PlantHomeSnapshot,
  PlantPassiveClaimResult,
  PlantRewardClaimResult,
  PlantSettings,
  PlantWaterResult,
  PlantBoostState,
} from '@shared/myplant';
import { PLANT_WATER_DOSE_ML } from '@shared/myplant';
import { fetchJson } from './client';

export function getMyPlantHome(): Promise<PlantHomeSnapshot> {
  return fetchJson('/plant/home');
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

export function updateMyPlantSettings(patch: Partial<PlantSettings>): Promise<PlantSettings> {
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
  return fetchJson('/plant/reward/claim', {
    method: 'POST',
    body: JSON.stringify({ day, idempotency_key: idempotencyKey }),
  });
}

export function waterMyPlant(
  idempotencyKey: string,
  amountMl = PLANT_WATER_DOSE_ML,
): Promise<PlantWaterResult> {
  return fetchJson('/plant/water', {
    method: 'POST',
    body: JSON.stringify({ amount_ml: amountMl, idempotency_key: idempotencyKey }),
  });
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
  return fetchJson('/plant/passive/claim', {
    method: 'POST',
    body: JSON.stringify({ idempotency_key: idempotencyKey }),
  });
}

export function activateMyPlantBoost(action: 'free' | 'butterfly', idempotencyKey: string): Promise<Pick<PlantBoostState, 'active' | 'boost_until' | 'multiplier' | 'free_used_today' | 'rewarded_ads_used' | 'rewarded_ads_remaining' | 'butterfly_available' | 'butterfly_next_check_at'> & {
  status: 'activated' | 'already_active' | 'free_already_used' | 'butterfly_unavailable' | 'already_applied';
}> {
  return fetchJson(`/plant/boost/${action}`, {
    method: 'POST',
    body: JSON.stringify({ idempotency_key: idempotencyKey }),
  });
}
