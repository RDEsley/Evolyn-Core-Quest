import type { IUserDocument, LevelUpCelebration } from '@/types';
import type { DailyGiftRewardPayload } from '@shared/economy/daily-gift';
import type { MissionGiftTier } from '@shared/economy/mission-gift';
import { fetchJson } from './client';

export interface HarvestStatus {
  pending_days: number;
  ready: boolean;
}

export interface HarvestResult {
  kind: 'leaves' | 'golden';
  leaves: number;
  golden: number;
  jackpot: boolean;
  user: IUserDocument;
}

export type DailyGoalId = 'rotina' | 'treino' | 'alimentacao';

export interface DailyGoal {
  id: DailyGoalId;
  label: string;
  progress: number;
  target: number;
  complete: boolean;
  claimed: boolean;
}

export interface QuestStatus {
  id: string;
  scope: 'daily' | 'weekly' | 'monthly';
  title: string;
  description: string;
  goal: number;
  xp: number;
  leaves: number;
  golden: number;
  progress: number;
  claimed: boolean;
  just_rewarded: boolean;
  /** Missões diárias rendem um presente para coletar. */
  gift: MissionGiftTier | null;
  gift_claimed: boolean;
}

export const getHarvestStatus = () => fetchJson<HarvestStatus>('/rewards/harvest');
export const claimHarvest = () => fetchJson<HarvestResult>('/rewards/harvest', { method: 'POST' });
export const getDailyGoals = () => fetchJson<{ day_key: string; goals: DailyGoal[] }>('/rewards/goals');
export const claimDailyGoal = (goal: DailyGoalId) =>
  fetchJson<{ status: string; reward: DailyGiftRewardPayload; level_up: LevelUpCelebration | null; user: IUserDocument }>(
    `/rewards/goals/${goal}/claim`,
    { method: 'POST' },
  );
export const getQuestList = () => fetchJson<QuestStatus[]>('/quests');

export interface MissionGiftResult {
  status: 'claimed' | 'already_claimed';
  tier: MissionGiftTier;
  rewards: DailyGiftRewardPayload[];
  user: IUserDocument;
}

export const claimMissionGift = (questId: string) =>
  fetchJson<MissionGiftResult>(`/quests/${encodeURIComponent(questId)}/gift`, { method: 'POST', body: '{}' });
export const redeemRewardCode = (code: string) =>
  fetchJson<{ reward: { leaves?: number; golden?: number; xp?: number; frozen?: number; cosmetic_id?: string | null }; user: IUserDocument }>(
    '/rewards/codes/redeem',
    { method: 'POST', body: JSON.stringify({ code }) },
  );

export interface FolgaPurchaseResult {
  folgas: number;
  user: IUserDocument;
  wallet_event: { currency: 'leaves'; delta: number; balanceAfter: number; source: 'shop' };
}

export const purchaseFolga = () => fetchJson<FolgaPurchaseResult>('/rewards/folga', { method: 'POST', body: '{}' });
