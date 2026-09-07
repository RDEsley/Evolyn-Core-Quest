import { getSupabase } from '../db.js';
import { User } from '../domain/User.js';
import { LEVEL_REWARD_TRACK_V1, resolveLevelReward } from '../data/level-reward-track.js';
import {
  LEVEL_REWARD_TRACK_VERSION,
  lastVisibleLevelFor,
  type ClaimedLevelReward,
  type LevelRewardClaimResponse,
  type LevelRewardGrantSummary,
  type LevelRewardTrackResponse,
} from '../../../shared/progression/level-reward-types.js';
import { xpLevelFromTotal } from '../../../shared/types/xp-level.js';

interface LevelRewardClaimRow {
  level: number;
  claimed_at: string;
  reward_snapshot: ClaimedLevelReward;
}

interface ClaimRpcResponse {
  status: 'awarded' | 'already_claimed';
  claimed_levels: number[];
  already_claimed_levels: number[];
  rewards: ClaimedLevelReward[];
  summary: LevelRewardGrantSummary;
}

const EMPTY_SUMMARY: LevelRewardGrantSummary = {
  leaves: 0,
  goldenLeaves: 0,
  frozenStreak: 0,
  fallbackLeaves: 0,
  cosmeticIds: [],
};

function serviceError(message: string, status: number): Error & { status: number } {
  return Object.assign(new Error(message), { status });
}

async function loadLevel(userId: string): Promise<number> {
  const user = await User.findById(userId, { lean: true });
  if (!user) throw serviceError('Usuário não encontrado.', 404);
  return xpLevelFromTotal(user.gamificacao.nivel_xp);
}

async function listClaimRows(userId: string, maxLevel: number): Promise<LevelRewardClaimRow[]> {
  const { data, error } = await getSupabase()
    .from('level_reward_claims')
    .select('level,claimed_at,reward_snapshot')
    .eq('user_id', userId)
    .eq('track_version', LEVEL_REWARD_TRACK_VERSION)
    .lte('level', maxLevel)
    .order('level', { ascending: true });

  if (error) throw error;
  return (data ?? []) as LevelRewardClaimRow[];
}

export async function countUnclaimedLevelRewards(
  userId: string,
  currentLevel?: number,
): Promise<number> {
  const level = currentLevel ?? (await loadLevel(userId));
  const { count, error } = await getSupabase()
    .from('level_reward_claims')
    .select('level', { count: 'exact', head: true })
    .eq('user_id', userId)
    .eq('track_version', LEVEL_REWARD_TRACK_VERSION)
    .lte('level', level);

  if (error) throw error;
  return Math.max(0, level - (count ?? 0));
}

export async function getLevelRewardTrack(userId: string): Promise<LevelRewardTrackResponse> {
  const currentLevel = await loadLevel(userId);
  const lastRevealedLevel = lastVisibleLevelFor(currentLevel);
  const claims = await listClaimRows(userId, currentLevel);
  const claimByLevel = new Map(claims.map((claim) => [claim.level, claim]));

  return {
    trackVersion: LEVEL_REWARD_TRACK_VERSION,
    currentLevel,
    isMaxLevel: currentLevel === LEVEL_REWARD_TRACK_V1.length,
    unclaimedCount: Math.max(0, currentLevel - claims.length),
    lastRevealedLevel,
    hiddenFromLevel:
      lastRevealedLevel < LEVEL_REWARD_TRACK_V1.length ? lastRevealedLevel + 1 : null,
    nodes: LEVEL_REWARD_TRACK_V1.slice(0, lastRevealedLevel).map((reward) => {
      const claim = claimByLevel.get(reward.level);
      const claimed = Boolean(claim);
      const canClaim = reward.level <= currentLevel && !claimed;
      return {
        level: reward.level,
        status: claimed
          ? ('claimed' as const)
          : reward.level === currentLevel
            ? ('current' as const)
            : canClaim
              ? ('claimable' as const)
              : ('upcoming' as const),
        isCurrent: reward.level === currentLevel,
        claimed,
        canClaim,
        claimedAt: claim?.claimed_at ?? null,
        reward,
      };
    }),
  };
}

function normalizeRpcResult(value: unknown): LevelRewardClaimResponse {
  const result = (value ?? {}) as Partial<ClaimRpcResponse>;
  const claimedLevels = Array.isArray(result.claimed_levels) ? result.claimed_levels : [];
  const alreadyClaimedLevels = Array.isArray(result.already_claimed_levels)
    ? result.already_claimed_levels
    : [];

  return {
    status: claimedLevels.length > 0 ? 'awarded' : 'already_claimed',
    alreadyClaimed: claimedLevels.length === 0,
    claimedLevels,
    alreadyClaimedLevels,
    rewards: Array.isArray(result.rewards) ? result.rewards : [],
    summary: { ...EMPTY_SUMMARY, ...(result.summary ?? {}) },
  };
}

async function claimResolvedRewards(
  userId: string,
  levels: readonly number[],
): Promise<LevelRewardClaimResponse> {
  const rewards = levels.map((level) => resolveLevelReward(level));
  if (rewards.some((reward) => !reward)) {
    throw serviceError('Recompensa de nível inválida.', 400);
  }

  const { data, error } = await getSupabase().rpc('claim_level_rewards', {
    p_user_id: userId,
    p_track_version: LEVEL_REWARD_TRACK_VERSION,
    p_rewards: rewards,
  });

  if (error) {
    const message = String(error.message ?? '');
    if (message.includes('level_reward_locked')) {
      throw serviceError('Essa recompensa ainda está bloqueada.', 409);
    }
    if (message.includes('invalid_level_reward')) {
      throw serviceError('Recompensa de nível inválida.', 400);
    }
    throw error;
  }

  return normalizeRpcResult(data);
}

export async function claimLevelReward(
  userId: string,
  requestedLevel: number,
): Promise<LevelRewardClaimResponse> {
  if (!Number.isInteger(requestedLevel) || !resolveLevelReward(requestedLevel)) {
    throw serviceError('Nível inválido.', 400);
  }
  const currentLevel = await loadLevel(userId);
  if (requestedLevel > currentLevel) {
    throw serviceError('Essa recompensa ainda está bloqueada.', 409);
  }
  return claimResolvedRewards(userId, [requestedLevel]);
}

export async function claimAllLevelRewards(userId: string): Promise<LevelRewardClaimResponse> {
  const currentLevel = await loadLevel(userId);
  const claims = await listClaimRows(userId, currentLevel);
  const claimed = new Set(claims.map((row) => row.level));
  const levels = Array.from({ length: currentLevel }, (_, index) => index + 1).filter(
    (level) => !claimed.has(level),
  );

  if (levels.length === 0) {
    return {
      status: 'already_claimed',
      alreadyClaimed: true,
      claimedLevels: [],
      alreadyClaimedLevels: [],
      rewards: [],
      summary: EMPTY_SUMMARY,
    };
  }
  return claimResolvedRewards(userId, levels);
}
