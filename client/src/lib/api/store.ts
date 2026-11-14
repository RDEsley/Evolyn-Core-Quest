import { fetchJson } from './client';
import type { GoldenExchangeOffer, PaidPack } from '@shared/economy/store';
import type { PetDefinition, PetId } from '@shared/pets';
import type { IUserDocument } from '@/types';

export interface StorePet extends PetDefinition {
  owned: boolean;
  unlock_label: string;
}

export interface PetsState {
  equipped: PetId;
  /** A pessoa já escolheu um pet alguma vez. */
  chosen: boolean;
  leaves: number;
  golden: number;
  items: StorePet[];
}

export interface StoreState {
  pets: PetsState;
  exchange: GoldenExchangeOffer[];
  packs: PaidPack[];
  payments_enabled: boolean;
}

export function getStore(): Promise<StoreState> {
  return fetchJson('/store');
}

export function equipPet(id: PetId): Promise<PetsState & { user: IUserDocument }> {
  return fetchJson(`/store/pets/${id}/equip`, { method: 'POST' });
}

export function buyPet(id: PetId): Promise<PetsState & { user: IUserDocument }> {
  return fetchJson(`/store/pets/${id}/buy`, { method: 'POST' });
}

export function exchangeGolden(offerId: string): Promise<{ offer: GoldenExchangeOffer; user: IUserDocument }> {
  return fetchJson('/store/exchange', { method: 'POST', body: JSON.stringify({ offer_id: offerId }) });
}

export function startCheckout(packId: string): Promise<never> {
  return fetchJson('/store/checkout', { method: 'POST', body: JSON.stringify({ pack_id: packId }) });
}

/** Abre a loja de qualquer tela (carteira da barra superior, Perfil, convite do Início). */
export const OPEN_STORE_EVENT = 'evolyn:open-store';
export type StoreTab = 'pets' | 'douradas' | 'pacotes';

export function openStore(tab: StoreTab = 'pets'): void {
  window.dispatchEvent(new CustomEvent<StoreTab>(OPEN_STORE_EVENT, { detail: tab }));
}
