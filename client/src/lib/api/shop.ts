import type {
  CosmeticKind,
  EquipCosmeticResponse,
  IUserDocument,
  ShopResponse,
} from '@/types';
import { fetchJson } from './client';

export function getShop(): Promise<ShopResponse> {
  return fetchJson('/shop');
}

export function purchaseShopItem(
  id: string,
): Promise<{
  user: IUserDocument;
  abdoria_gasta?: number;
  wallet_event?: {
    currency: 'leaves';
    delta: number;
    balanceAfter: number;
    source: 'shop';
  };
}> {
  return fetchJson('/shop/purchase', { method: 'POST', body: JSON.stringify({ id }) });
}

export function equipShopItem(kind: CosmeticKind, id: string): Promise<EquipCosmeticResponse> {
  return fetchJson('/shop/equip', { method: 'PATCH', body: JSON.stringify({ kind, id }) });
}

/** Limpa a fila de celebrações de cosmético desbloqueado (depois do reveal). */
export function ackCosmeticCelebration(): Promise<{ user: IUserDocument }> {
  return fetchJson('/shop/celebracao/ack', { method: 'POST' });
}
