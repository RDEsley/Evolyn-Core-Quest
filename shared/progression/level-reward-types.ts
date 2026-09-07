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

export type LevelRewardItem =
  | { type: 'leaves'; amount: number }
  | { type: 'golden_leaves'; amount: number }
  | { type: 'frozen_streak'; amount: number; fallbackLeaves: number }
  | { type: 'cosmetic'; cosmeticId: string; fallbackLeaves: number };

export interface LevelRewardDefinition {
  level: number;
  trackVersion: typeof LEVEL_REWARD_TRACK_VERSION;
  checkpoint: LevelCheckpointTier;
  xpFloor: number;
  items: readonly LevelRewardItem[];
}

export interface LevelRewardGrantSummary {
  leaves: number;
  goldenLeaves: number;
  frozenStreak: number;
  fallbackLeaves: number;
  cosmeticIds: string[];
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
  claimedAt: string | null;
  reward: LevelRewardDefinition;
}

export interface LevelRewardTrackResponse {
  trackVersion: number;
  currentLevel: number;
  isMaxLevel: boolean;
  unclaimedCount: number;
  lastRevealedLevel: number;
  hiddenFromLevel: number | null;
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

export function lastVisibleLevelFor(currentLevel: number, maxLevel = MAX_ACCOUNT_LEVEL): number {
  return Math.min(maxLevel, Math.max(1, currentLevel) + LEVEL_REWARD_VISIBLE_AHEAD);
}
