import type { IUserDocument } from '@/types';
import type {
  PlantCollectionSnapshot,
  PlantHomeSnapshot,
  PlantPassiveClaimResult,
  PlantRewardClaimResult,
  PlantSettings,
  PlantWaterResult,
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

export function waterMyPlant(idempotencyKey: string): Promise<PlantWaterResult> {
  return fetchJson('/plant/water', {
    method: 'POST',
    body: JSON.stringify({ amount_ml: PLANT_WATER_DOSE_ML, idempotency_key: idempotencyKey }),
  });
}

export function claimMyPlantPassive(idempotencyKey: string): Promise<
  PlantPassiveClaimResult & {
    user: IUserDocument;
    wallet_event: {
      currency: 'leaves';
      delta: number;
      balanceAfter: number;
      source: 'myplant_passive';
    } | null;
  }
> {
  return fetchJson('/plant/passive/claim', {
    method: 'POST',
    body: JSON.stringify({ idempotency_key: idempotencyKey }),
  });
}
