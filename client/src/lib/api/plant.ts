import type { IUserDocument } from '@/types';
import type { PlantHomeSnapshot, PlantPassiveClaimResult, PlantWaterResult } from '@shared/myplant';
import { PLANT_WATER_DOSE_ML } from '@shared/myplant';
import { fetchJson } from './client';

export function getMyPlantHome(): Promise<PlantHomeSnapshot> {
  return fetchJson('/plant/home');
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
