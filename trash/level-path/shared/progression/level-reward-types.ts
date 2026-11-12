import { MAX_ACCOUNT_LEVEL } from '../types/xp-level.js';

export const LEVEL_REWARD_TRACK_VERSION = 1;
export const LEVEL_REWARD_VISIBLE_AHEAD = 10;

export type LevelCheckpointTier =
  | 'standard'
  | 'minor'
  | 'checkpoint'
  | 'major'
  | 'prestige'
  | 'final';

/** `premium` é o identificador legado da lane que hoje requer anúncio. */
export type LevelRewardLane = 'free' | 'premium';

export type LevelRewardItem =
  | { type: 'leaves'; amount: number }
  | { type: 'golden_leaves'; amount: number }
  | { type: 'frozen_streak'; amount: number; fallbackLeaves: number }
  | { type: 'cosmetic'; cosmeticId: string; fallbackLeaves: number }
  | { type: 'xp'; amount: number };

export type LevelPathGiftRoll = {
  type: 'xp' | 'leaves' | 'frozen' | 'golden' | 'legendary_border' | 'mythic_title' | 'secret';
  xp?: number;
  leaves?: number;
  golden?: number;
  frozen?: number;
  cosmetic_id?: string;
  fallback?: boolean;
};

export type LevelPathGiftCandidate = {
  candidate: LevelPathGiftRoll;
  nonXp: LevelPathGiftRoll;
};

export type MegaPlantDropRarity = 'common' | 'uncommon' | 'rare' | 'very_rare';

export interface MegaPlantDrop {
  slot: number;
  poolId: string;
  rarity: MegaPlantDropRarity;
  item: Exclude<LevelRewardItem, { type: 'cosmetic' }>;
}

export interface MegaPlantPack {
  maxSlots: 5;
  resolved: boolean;
  drops: readonly MegaPlantDrop[];
}

export interface LevelRewardDefinition {
  bonus_rewards?: import('../myplant-catalog.js').GardenBonusReward[];
  level: number;
  trackVersion: typeof LEVEL_REWARD_TRACK_VERSION;
  /** Free nos ímpares, anúncio nos pares; identificadores e receipts V1 preservados. */
  lane: LevelRewardLane;
  checkpoint: LevelCheckpointTier;
  xpFloor: number;
  items: readonly LevelRewardItem[];
  /** Presente ponderado de marcos múltiplos de 5; drops só existem após resolução server-side. */
  megaPlant?: MegaPlantPack;
  /** Candidatos RNG (claim-time only) — RPC resolve pity e grava giftRolls. */
  giftCandidates?: readonly LevelPathGiftCandidate[];
  /** Presentes RNG finais persistidos no receipt. */
  giftRolls?: readonly LevelPathGiftRoll[];
}

export interface LevelRewardGrantSummary {
  leaves: number;
  goldenLeaves: number;
  frozenStreak: number;
  fallbackLeaves: number;
  cosmeticIds: string[];
  xp?: number;
}

export interface ClaimedLevelReward extends LevelRewardDefinition {
  grant?: LevelRewardGrantSummary;
}

export type LevelRewardNodeStatus = 'claimed' | 'claimable' | 'current' | 'upcoming' | 'hidden';

export interface LevelRewardTrackNode {
  level: number;
  status: LevelRewardNodeStatus;
  isCurrent: boolean;
  claimed: boolean;
  canClaim: boolean;
  /** Requer anúncio verificado; ausente apenas em respostas de versões anteriores. */
  lockedByAd?: boolean;
  /** @deprecated Alias de lockedByAd para clientes anteriores. */
  lockedByPass: boolean;
  claimedAt: string | null;
  reward: LevelRewardDefinition;
}

export interface LevelRewardTrackResponse {
  trackVersion: number;
  catalogRevision: 'v2-lanes';
  currentLevel: number;
  isMaxLevel: boolean;
  unclaimedCount: number;
  unclaimedFreeCount: number;
  unclaimedPremiumCount: number;
  /** @deprecated Sempre false. Acesso novo exige anúncio verificado. */
  hasLevelPass: boolean;
  /** Só true quando há um provedor com verificação server-side configurado. */
  rewardedAdsAvailable?: boolean;
  lastRevealedLevel: number;
  hiddenFromLevel: number | null;
  cloudFromLevel: number | null;
  nodes: LevelRewardTrackNode[];
}

export interface LevelRewardClaimResponse {
  status: 'awarded' | 'already_claimed';
  alreadyClaimed: boolean;
  claimedLevels: number[];
  alreadyClaimedLevels: number[];
  rewards: ClaimedLevelReward[];
  summary: LevelRewardGrantSummary;
}

export function resolveLevelCheckpointTier(level: number): LevelCheckpointTier {
  if (level === MAX_ACCOUNT_LEVEL) return 'final';
  if (level % 50 === 0) return 'prestige';
  if (level % 25 === 0) return 'major';
  if (level % 10 === 0) return 'checkpoint';
  if (level % 5 === 0) return 'minor';
  return 'standard';
}

/** Marcos a cada 5 níveis — presentes “Mega Plant” na UI do Caminho. */
export function isMegaPlantLevel(level: number): boolean {
  return Number.isInteger(level) && level > 0 && level % 5 === 0;
}

export function lastVisibleLevelFor(currentLevel: number, maxLevel = MAX_ACCOUNT_LEVEL): number {
  return Math.min(maxLevel, Math.max(1, currentLevel) + LEVEL_REWARD_VISIBLE_AHEAD);
}
