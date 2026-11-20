import type { DailyGiftRewardPayload } from '@shared/economy/daily-gift';
import { getTodaySaoPaulo } from '@shared/utils/timezone';
import type { MissionGiftTier } from '@shared/economy/mission-gift';

/** Abre a tela do presente de missão (MissionGiftHost, montado no AppLayout). */
export const MISSION_GIFT_OPEN_EVENT = 'evolyn:mission-gift-open';
/** Disparado depois que um presente de missão foi aberto (o Início recarrega as missões). */
export const QUESTS_CHANGED_EVENT = 'evolyn:quests-changed';

/** Presente já coletado (o servidor confirmou), antes de o Início recarregar as missões. */
export const MISSION_GIFT_COLLECTED_EVENT = 'evolyn:mission-gift-collected';

const collectedToday = new Set<string>();
const collectedKey = (questId: string) => `${getTodaySaoPaulo()}:${questId}`;

/** Marca na hora, para o botão "Coletar" sumir sem esperar a lista de missões atualizar. */
export function markMissionGiftCollected(questId: string): void {
  collectedToday.add(collectedKey(questId));
  window.dispatchEvent(new Event(MISSION_GIFT_COLLECTED_EVENT));
}

export function isMissionGiftCollected(questId: string): boolean {
  return collectedToday.has(collectedKey(questId));
}

export interface MissionGiftRequest {
  tier: MissionGiftTier;
  title: string;
  /** Missão de onde o presente vem; sem ela (prévia do admin) nada é creditado. */
  questId?: string;
  /** Recompensas de prévia (painel de testes). */
  preview?: DailyGiftRewardPayload[];
}

export function openMissionGift(request: MissionGiftRequest): void {
  window.dispatchEvent(new CustomEvent<MissionGiftRequest>(MISSION_GIFT_OPEN_EVENT, { detail: request }));
}

export type MissionGiftItem =
  | { kind: 'leaves'; amount: number }
  | { kind: 'border'; cosmeticId: string; rarity: NonNullable<DailyGiftRewardPayload['rarity']> }
  | { kind: 'pet'; cosmeticId: string };

/**
 * Ordem da revelação: todas as Folhas juntas primeiro e, depois, uma por uma, as
 * recompensas diferentes (bordas e pet). Se só vierem Folhas, é uma revelação só.
 */
export function missionGiftItems(rewards: readonly DailyGiftRewardPayload[]): MissionGiftItem[] {
  const leaves = rewards.reduce((sum, reward) => sum + Math.max(0, reward.leaves ?? 0), 0);
  const items: MissionGiftItem[] = leaves > 0 ? [{ kind: 'leaves', amount: leaves }] : [];
  for (const reward of rewards) {
    if (reward.type === 'border' && reward.cosmetic_id) {
      items.push({ kind: 'border', cosmeticId: reward.cosmetic_id, rarity: reward.rarity ?? 'comum' });
    } else if (reward.type === 'pet' && reward.cosmetic_id) {
      items.push({ kind: 'pet', cosmeticId: reward.cosmetic_id });
    }
  }
  return items;
}
