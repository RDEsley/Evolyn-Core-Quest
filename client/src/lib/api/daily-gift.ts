import { fetchJson } from './client';
import type { IUserDocument } from '@/types';
import type { LevelUpCelebration } from '@/types';
import type { DailyGiftRewardPayload } from '@shared/economy/daily-gift';

export interface DailyGiftStatus {
  day_key: string;
  activity_points_today: number;
  activity_points_target: number;
  activity_xp_today: number;
  activity_xp_cap: number;
  unlocked: boolean;
  claimed: boolean;
  unlocked_at: string | null;
  claimed_at: string | null;
  reward: DailyGiftRewardPayload | null;
}

export interface DailyGiftClaimResult {
  already_claimed: boolean;
  reward: DailyGiftRewardPayload;
  user: IUserDocument;
  status: DailyGiftStatus;
  level_up: LevelUpCelebration | null;
}

/** Status do Presente Diário pela Meta de Atividade. */
export function getDailyGiftStatus(): Promise<DailyGiftStatus> {
  return fetchJson('/daily-gift/status');
}

export function claimDailyGift(): Promise<DailyGiftClaimResult> {
  return fetchJson('/daily-gift/claim', { method: 'POST', body: '{}' });
}
