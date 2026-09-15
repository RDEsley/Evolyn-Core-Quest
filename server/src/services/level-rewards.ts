import { getSupabase } from '../db.js';
import { User } from '../domain/User.js';
import {
  LEVEL_REWARD_FROZEN_FALLBACK_LEAVES,
  LEVEL_REWARD_TRACK_V1,
  canClaimLevelReward,
  resolveMegaPlantReward,
  resolveClaimableReward,
  resolveLevelReward,
} from '../data/level-reward-track.js';
import {
  LEVEL_REWARD_TRACK_VERSION,
  lastVisibleLevelFor,
  type ClaimedLevelReward,
  type LevelPathGiftCandidate,
  type LevelPathGiftRoll,
  type LevelRewardClaimResponse,
  type LevelRewardDefinition,
  type LevelRewardGrantSummary,
  type LevelRewardItem,
  type LevelRewardTrackResponse,
} from '../../../shared/progression/level-reward-types.js';
import { levelPathNormalGiftRollCount } from '../../../shared/progression/level-path-gifts.js';
import { xpLevelFromTotal } from '../../../shared/types/xp-level.js';
import {
  claimAdminTestLevelRewards,
  getAdminTestState,
} from './admin-test-state.js';
import { rollDailyGiftRewardPair } from './daily-gift.js';
import { DAILY_GIFT_MYTHIC_FALLBACK_LEAVES } from '../../../shared/economy/daily-gift.js';
import type { UserRecord } from '../domain/User.js';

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

interface LevelPassEntitlement {
  hasLevelPass: boolean;
  /** Níveis ≤ este valor podem ser claimados sem pass (grandfather V1). */
  legacyThrough: number;
}

const EMPTY_SUMMARY: LevelRewardGrantSummary = {
  leaves: 0,
  goldenLeaves: 0,
  frozenStreak: 0,
  fallbackLeaves: 0,
  cosmeticIds: [],
};

function toGiftRoll(payload: {
  type: string;
  xp?: number;
  leaves?: number;
  golden?: number;
  frozen?: number;
  cosmetic_id?: string;
  fallback?: boolean;
}): LevelPathGiftRoll {
  return {
    type: payload.type as LevelPathGiftRoll['type'],
    ...(payload.xp != null ? { xp: payload.xp } : {}),
    ...(payload.leaves != null ? { leaves: payload.leaves } : {}),
    ...(payload.golden != null ? { golden: payload.golden } : {}),
    ...(payload.frozen != null ? { frozen: payload.frozen } : {}),
    ...(payload.cosmetic_id ? { cosmetic_id: payload.cosmetic_id } : {}),
    ...(payload.fallback ? { fallback: true } : {}),
  };
}

export function giftRollToLevelItem(roll: LevelPathGiftRoll): LevelRewardItem | null {
  if ((roll.xp ?? 0) > 0 || roll.type === 'xp') {
    return { type: 'xp', amount: Math.max(0, roll.xp ?? 0) };
  }
  if ((roll.leaves ?? 0) > 0 || roll.type === 'leaves') {
    return { type: 'leaves', amount: Math.max(0, roll.leaves ?? 0) };
  }
  if ((roll.golden ?? 0) > 0 || roll.type === 'golden') {
    return { type: 'golden_leaves', amount: Math.max(0, roll.golden ?? 0) };
  }
  if ((roll.frozen ?? 0) > 0 || roll.type === 'frozen') {
    return {
      type: 'frozen_streak',
      amount: Math.max(0, roll.frozen ?? 0),
      fallbackLeaves: LEVEL_REWARD_FROZEN_FALLBACK_LEAVES,
    };
  }
  if (roll.cosmetic_id) {
    return {
      type: 'cosmetic',
      cosmeticId: roll.cosmetic_id,
      fallbackLeaves: DAILY_GIFT_MYTHIC_FALLBACK_LEAVES,
    };
  }
  return null;
}

function attachLevelPathGiftCandidates(
  reward: LevelRewardDefinition,
  user: UserRecord,
): LevelRewardDefinition {
  const count = levelPathNormalGiftRollCount(reward.level, reward.lane);
  if (count <= 0) return reward;
  const giftCandidates: LevelPathGiftCandidate[] = [];
  const reservedCosmeticIds = new Set<string>();
  for (let i = 0; i < count; i += 1) {
    const pair = rollDailyGiftRewardPair(user, { excludedCosmeticIds: reservedCosmeticIds });
    if (pair.candidate.cosmetic_id) reservedCosmeticIds.add(pair.candidate.cosmetic_id);
    if (pair.nonXp.cosmetic_id) reservedCosmeticIds.add(pair.nonXp.cosmetic_id);
    giftCandidates.push({
      candidate: toGiftRoll(pair.candidate),
      nonXp: toGiftRoll(pair.nonXp),
    });
  }
  return Object.freeze({
    ...reward,
    giftCandidates: Object.freeze(giftCandidates),
  });
}

function serviceError(message: string, status: number): Error & { status: number } {
  return Object.assign(new Error(message), { status });
}

async function loadLevel(userId: string): Promise<number> {
  const user = await User.findById(userId, { lean: true });
  if (!user) throw serviceError('Usuário não encontrado.', 404);
  return xpLevelFromTotal(user.gamificacao.nivel_xp);
}

async function loadEntitlement(userId: string, _currentLevel: number): Promise<LevelPassEntitlement> {
  const { data, error } = await getSupabase()
    .from('profiles')
    .select('has_level_pass,level_pass_legacy_through')
    .eq('id', userId)
    .maybeSingle();

  if (error) throw error;

  const hasLevelPass = Boolean(data?.has_level_pass);
  const rawLegacy = data?.level_pass_legacy_through;
  if (typeof rawLegacy === 'number' && Number.isInteger(rawLegacy) && rawLegacy >= 0) {
    return { hasLevelPass, legacyThrough: rawLegacy };
  }

  // Pós-backfill V2: null = sem grandfather (usuário novo / ainda não migrado).
  // Nunca congela o nível atual aqui — isso expandiria watermark indevidamente.
  const { error: updateError } = await getSupabase()
    .from('profiles')
    .update({ level_pass_legacy_through: 0 })
    .eq('id', userId)
    .is('level_pass_legacy_through', null);

  if (updateError) {
    if (!/level_pass_legacy_through/i.test(updateError.message ?? '')) {
      throw updateError;
    }
  }

  return { hasLevelPass, legacyThrough: 0 };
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

function countClaimable(
  currentLevel: number,
  claimed: ReadonlySet<number>,
  entitlement: LevelPassEntitlement,
): { total: number; free: number; premium: number } {
  let free = 0;
  let premium = 0;
  for (let level = 1; level <= currentLevel; level += 1) {
    if (
      !canClaimLevelReward(level, {
        currentLevel,
        claimed: claimed.has(level),
        hasLevelPass: entitlement.hasLevelPass,
        legacyThrough: entitlement.legacyThrough,
      })
    ) {
      continue;
    }
    const reward = resolveLevelReward(level);
    if (!reward) continue;
    if (reward.lane === 'free') free += 1;
    else premium += 1;
  }
  return { total: free + premium, free, premium };
}

export async function countUnclaimedLevelRewards(
  userId: string,
  currentLevel?: number,
): Promise<number> {
  const level = currentLevel ?? (await loadLevel(userId));
  const [claims, entitlement] = await Promise.all([
    listClaimRows(userId, level),
    loadEntitlement(userId, level),
  ]);
  const claimed = new Set(claims.map((row) => row.level));
  return countClaimable(level, claimed, entitlement).total;
}

export async function getLevelRewardTrack(userId: string): Promise<LevelRewardTrackResponse> {
  const currentLevel = await loadLevel(userId);
  const lastRevealedLevel = lastVisibleLevelFor(currentLevel);
  const [persistedClaims, entitlement, testState] = await Promise.all([
    listClaimRows(userId, currentLevel),
    loadEntitlement(userId, currentLevel),
    getAdminTestState(userId),
  ]);
  const claims: LevelRewardClaimRow[] = testState?.evolutionPreview
    ? testState.evolutionClaimedLevels.map((level) => ({
        level,
        claimed_at: new Date().toISOString(),
        reward_snapshot: resolveLevelReward(level) as ClaimedLevelReward,
      }))
    : persistedClaims;
  const claimByLevel = new Map(claims.map((claim) => [claim.level, claim]));
  const claimedSet = new Set(claimByLevel.keys());
  const counts = countClaimable(currentLevel, claimedSet, entitlement);

  // Nuvens cobrem a parte superior revelada (últimos ~4 níveis acima do atual).
  const cloudFromLevel =
    lastRevealedLevel > currentLevel
      ? Math.min(lastRevealedLevel, Math.max(currentLevel + 1, lastRevealedLevel - 3))
      : null;

  return {
    trackVersion: LEVEL_REWARD_TRACK_VERSION,
    catalogRevision: 'v2-lanes',
    currentLevel,
    isMaxLevel: currentLevel === LEVEL_REWARD_TRACK_V1.length,
    unclaimedCount: counts.total,
    unclaimedFreeCount: counts.free,
    unclaimedPremiumCount: counts.premium,
    hasLevelPass: entitlement.hasLevelPass,
    lastRevealedLevel,
    hiddenFromLevel:
      lastRevealedLevel < LEVEL_REWARD_TRACK_V1.length ? lastRevealedLevel + 1 : null,
    cloudFromLevel,
    nodes: LEVEL_REWARD_TRACK_V1.slice(0, lastRevealedLevel).map((reward) => {
      const claim = claimByLevel.get(reward.level);
      const claimed = Boolean(claim);
      const canClaim = canClaimLevelReward(reward.level, {
        currentLevel,
        claimed,
        hasLevelPass: entitlement.hasLevelPass,
        legacyThrough: entitlement.legacyThrough,
      });
      const lockedByPass =
        !claimed &&
        reward.level <= currentLevel &&
        reward.lane === 'premium' &&
        !entitlement.hasLevelPass &&
        reward.level > entitlement.legacyThrough;

      let status: 'claimed' | 'claimable' | 'current' | 'upcoming';
      if (claimed) status = 'claimed';
      else if (lockedByPass) status = 'upcoming';
      else if (reward.level === currentLevel) status = 'current';
      else if (canClaim) status = 'claimable';
      else status = 'upcoming';

      // Fog: não revelar itens detalhados de níveis muito acima (nas nuvens).
      const inClouds =
        cloudFromLevel !== null && reward.level >= cloudFromLevel && reward.level > currentLevel;
      const publicReward = inClouds
        ? {
            ...reward,
            items: Object.freeze([]) as typeof reward.items,
          }
        : reward;

      return {
        level: reward.level,
        status,
        isCurrent: reward.level === currentLevel,
        claimed,
        canClaim,
        lockedByPass,
        claimedAt: claim?.claimed_at ?? null,
        reward: publicReward,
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
  entitlement: LevelPassEntitlement,
): Promise<LevelRewardClaimResponse> {
  const user = await User.findById(userId);
  if (!user) throw serviceError('Usuário não encontrado.', 404);

  const rewards = levels.map((level) => {
    const reward = resolveClaimableReward(level, {
      hasLevelPass: entitlement.hasLevelPass,
      legacyThrough: entitlement.legacyThrough,
    });
    if (!reward) return null;
    return attachLevelPathGiftCandidates(resolveMegaPlantReward(reward), user);
  });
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

function summarizePreviewRewards(rewards: ClaimedLevelReward[]): LevelRewardGrantSummary {
  const summary: LevelRewardGrantSummary = { ...EMPTY_SUMMARY, cosmeticIds: [] as string[] };
  let xp = 0;
  for (const reward of rewards) {
    for (const item of reward.items) {
      if (item.type === 'leaves') summary.leaves += item.amount;
      else if (item.type === 'golden_leaves') summary.goldenLeaves += item.amount;
      else if (item.type === 'frozen_streak') summary.frozenStreak += item.amount;
      else if (item.type === 'xp') xp += item.amount;
      else summary.cosmeticIds.push(item.cosmeticId);
    }
    for (const roll of reward.giftRolls ?? []) {
      const item = giftRollToLevelItem(roll);
      if (!item) continue;
      if (item.type === 'leaves') summary.leaves += item.amount;
      else if (item.type === 'golden_leaves') summary.goldenLeaves += item.amount;
      else if (item.type === 'frozen_streak') summary.frozenStreak += item.amount;
      else if (item.type === 'xp') xp += item.amount;
      else summary.cosmeticIds.push(item.cosmeticId);
    }
  }
  if (xp > 0) summary.xp = xp;
  return summary;
}

async function claimPreviewRewards(
  userId: string,
  requestedLevels: number[],
  entitlement: LevelPassEntitlement,
): Promise<LevelRewardClaimResponse> {
  const user = await User.findById(userId);
  if (!user) throw serviceError('Usuário não encontrado.', 404);
  const claimedLevels = await claimAdminTestLevelRewards(userId, requestedLevels);
  const rewards = claimedLevels
    .map((level) => resolveClaimableReward(level, entitlement))
    .filter((reward): reward is NonNullable<typeof reward> => reward != null)
    .map((reward) => {
      const withMega = resolveMegaPlantReward(reward);
      const withGifts = attachLevelPathGiftCandidates(withMega, user);
      // Preview: resolve candidates locally (no DB pity) so UI can show rolls.
      const giftRolls = (withGifts.giftCandidates ?? []).map((pair) => pair.candidate);
      const giftItems = giftRolls
        .map(giftRollToLevelItem)
        .filter((item): item is LevelRewardItem => item != null);
      return {
        ...withGifts,
        items: [...withGifts.items, ...giftItems],
        giftRolls,
        giftCandidates: undefined,
      };
    });
  return {
    status: claimedLevels.length ? 'awarded' : 'already_claimed',
    alreadyClaimed: claimedLevels.length === 0,
    claimedLevels,
    alreadyClaimedLevels: requestedLevels.filter((level) => !claimedLevels.includes(level)),
    rewards,
    summary: summarizePreviewRewards(rewards),
  };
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

  const [claims, entitlement, testState] = await Promise.all([
    listClaimRows(userId, currentLevel),
    loadEntitlement(userId, currentLevel),
    getAdminTestState(userId),
  ]);
  if (testState?.evolutionPreview) {
    const claimed = testState.evolutionClaimedLevels.includes(requestedLevel);
    if (!canClaimLevelReward(requestedLevel, {
      currentLevel,
      claimed,
      hasLevelPass: entitlement.hasLevelPass,
      legacyThrough: entitlement.legacyThrough,
    })) {
      throw serviceError('Essa recompensa exige o Level Pass.', 403);
    }
    return claimPreviewRewards(userId, [requestedLevel], entitlement);
  }
  const claimed = claims.some((row) => row.level === requestedLevel);
  if (
    !canClaimLevelReward(requestedLevel, {
      currentLevel,
      claimed,
      hasLevelPass: entitlement.hasLevelPass,
      legacyThrough: entitlement.legacyThrough,
    })
  ) {
    throw serviceError('Essa recompensa exige o Level Pass.', 403);
  }

  return claimResolvedRewards(userId, [requestedLevel], entitlement);
}

export async function claimAllLevelRewards(userId: string): Promise<LevelRewardClaimResponse> {
  const currentLevel = await loadLevel(userId);
  const [claims, entitlement, testState] = await Promise.all([
    listClaimRows(userId, currentLevel),
    loadEntitlement(userId, currentLevel),
    getAdminTestState(userId),
  ]);
  const claimed = new Set(
    testState?.evolutionPreview
      ? testState.evolutionClaimedLevels
      : claims.map((row) => row.level),
  );
  const levels = Array.from({ length: currentLevel }, (_, index) => index + 1).filter((level) =>
    canClaimLevelReward(level, {
      currentLevel,
      claimed: claimed.has(level),
      hasLevelPass: entitlement.hasLevelPass,
      legacyThrough: entitlement.legacyThrough,
    }),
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
  if (testState?.evolutionPreview) {
    return claimPreviewRewards(userId, levels, entitlement);
  }
  return claimResolvedRewards(userId, levels, entitlement);
}
