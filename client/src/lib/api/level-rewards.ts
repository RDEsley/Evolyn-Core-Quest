import type {
  LevelRewardClaimResponse,
  LevelRewardTrackResponse,
} from '@shared/progression/level-reward-types';
import { fetchJson } from './client';

export function getLevelRewardTrack(): Promise<LevelRewardTrackResponse> {
  return fetchJson('/level-rewards');
}

export function claimLevelReward(level: number): Promise<LevelRewardClaimResponse> {
  return fetchJson(`/level-rewards/${level}/claim`, { method: 'POST' });
}

export function claimAllLevelRewards(): Promise<LevelRewardClaimResponse> {
  return fetchJson('/level-rewards/claim-all', { method: 'POST' });
}
