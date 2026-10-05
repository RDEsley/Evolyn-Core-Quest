import crypto from 'crypto';
import { getSupabase } from '../db.js';
import { User, sanitizeUser, type UserRecord } from '../domain/User.js';
import type { UserMutable } from '../repositories/user-repository.js';
import { COSMETICS, COSMETIC_BY_ID } from '../../../shared/cosmetics.js';
import { ADMIN_MOLDURA_ID, FROZEN_STREAK_ITEM_ID, xpLevelFromTotal } from '../types/index.js';
import {
  ACTIVITY_META_POINTS_TARGET,
  ACTIVITY_NOTE_DAILY_XP_CAP,
} from '../../../shared/economy/activity-xp.js';
import {
  DAILY_GIFT_FROZEN_COUNT,
  DAILY_GIFT_GOLDEN_MAX,
  DAILY_GIFT_GOLDEN_MIN,
  DAILY_GIFT_LEAVES_MAX,
  DAILY_GIFT_LEAVES_MIN,
  DAILY_GIFT_MYTHIC_FALLBACK_LEAVES,
  DAILY_GIFT_SECRET_FALLBACK_GOLDEN,
  DAILY_GIFT_XP_AMOUNTS,
  dailyGiftTypeFromRoll,
  type DailyGiftRewardPayload,
  type DailyGiftRewardType,
} from '../../../shared/economy/daily-gift.js';
import {
  awardGiftXp,
  grantGems,
  grantMoeda,
  readActivityMetaPointsToday,
  readActivityXpToday,
} from './economy.js';
import { addInventoryItem } from './inventory.js';
import { awardMoedaFromXpProgress, syncShopUnlocks } from './shop.js';
import { getTodaySaoPaulo } from '../utils/timezone.js';

export { ACTIVITY_META_POINTS_TARGET, ACTIVITY_NOTE_DAILY_XP_CAP };

export interface DailyRewardClaimRow {
  user_id: string;
  day_key: string;
  unlocked_at: string;
  claimed_at: string | null;
  reward_type: string | null;
  reward_payload: DailyGiftRewardPayload | null;
  created_at: string;
}

function cryptoRollBp(): number {
  return crypto.randomInt(0, 10_000);
}

function cryptoPickIndex(length: number): number {
  if (length <= 0) return 0;
  return crypto.randomInt(0, length);
}

function cryptoInclusive(min: number, max: number): number {
  return crypto.randomInt(min, max + 1);
}

function ownedSet(
  user: UserRecord | UserMutable,
  excludedCosmeticIds?: ReadonlySet<string>,
): Set<string> {
  return new Set([
    ...(user.cosmeticos?.desbloqueados ?? []),
    ...(excludedCosmeticIds ?? []),
  ]);
}

/** Molduras lendárias no catálogo — nunca inclui admin. */
export function legendaryBorderPool(owned: Set<string>): string[] {
  return COSMETICS.filter(
    (c) =>
      c.kind === 'moldura_loja' &&
      c.raridade === 'lendario' &&
      c.unlock.tipo !== 'level_track' &&
      c.id !== ADMIN_MOLDURA_ID &&
      !owned.has(c.id),
  ).map((c) => c.id);
}

/** Títulos míticos ainda não possuídos. */
export function mythicTitlePool(owned: Set<string>): string[] {
  return COSMETICS.filter(
    (c) =>
      c.kind === 'titulo' &&
      c.raridade === 'mitico' &&
      c.unlock.tipo !== 'level_track' &&
      !owned.has(c.id),
  ).map((c) => c.id);
}

/** Cosméticos secretos — exclui moldura admin. */
export function secretCosmeticPool(owned: Set<string>): string[] {
  return COSMETICS.filter(
    (c) =>
      c.raridade === 'secreto' &&
      c.kind !== 'plant_skin' &&
      c.unlock.tipo !== 'level_track' &&
      c.id !== ADMIN_MOLDURA_ID &&
      !owned.has(c.id),
  ).map((c) => c.id);
}

export function rollDailyGiftReward(
  user: UserRecord | UserMutable,
  options: {
    allowXp?: boolean;
    rollBp?: number;
    excludedCosmeticIds?: ReadonlySet<string>;
  } = {},
): DailyGiftRewardPayload {
  const rollBp = options.rollBp ?? cryptoRollBp();
  const type = dailyGiftTypeFromRoll(rollBp, { allowXp: options.allowXp !== false });
  const owned = ownedSet(user, options.excludedCosmeticIds);

  switch (type) {
    case 'xp': {
      const xp = DAILY_GIFT_XP_AMOUNTS[cryptoPickIndex(DAILY_GIFT_XP_AMOUNTS.length)]!;
      return { type, xp };
    }
    case 'leaves': {
      const leaves = cryptoInclusive(DAILY_GIFT_LEAVES_MIN, DAILY_GIFT_LEAVES_MAX);
      return { type, leaves };
    }
    case 'frozen':
      return { type, frozen: DAILY_GIFT_FROZEN_COUNT };
    case 'golden': {
      const golden = cryptoInclusive(DAILY_GIFT_GOLDEN_MIN, DAILY_GIFT_GOLDEN_MAX);
      return { type, golden };
    }
    case 'legendary_border': {
      const pool = legendaryBorderPool(owned);
      if (pool.length === 0) {
        return { type: 'leaves', leaves: DAILY_GIFT_MYTHIC_FALLBACK_LEAVES, fallback: true };
      }
      return { type, cosmetic_id: pool[cryptoPickIndex(pool.length)] };
    }
    case 'mythic_title': {
      const pool = mythicTitlePool(owned);
      if (pool.length === 0) {
        return {
          type: 'leaves',
          leaves: DAILY_GIFT_MYTHIC_FALLBACK_LEAVES,
          fallback: true,
        };
      }
      return { type, cosmetic_id: pool[cryptoPickIndex(pool.length)] };
    }
    case 'secret': {
      const pool = secretCosmeticPool(owned);
      if (pool.length === 0) {
        return {
          type: 'golden',
          golden: DAILY_GIFT_SECRET_FALLBACK_GOLDEN,
          fallback: true,
        };
      }
      return { type, cosmetic_id: pool[cryptoPickIndex(pool.length)] };
    }
    default:
      return { type: 'leaves', leaves: DAILY_GIFT_LEAVES_MIN };
  }
}

/** Par de candidatos para a RPC resolver pity atomicamente. */
export function rollDailyGiftRewardPair(
  user: UserRecord | UserMutable,
  options: { excludedCosmeticIds?: ReadonlySet<string> } = {},
): {
  candidate: DailyGiftRewardPayload;
  nonXp: DailyGiftRewardPayload;
} {
  const reserved = new Set(options.excludedCosmeticIds ?? []);
  const candidate = rollDailyGiftReward(user, {
    allowXp: true,
    excludedCosmeticIds: reserved,
  });
  if (candidate.cosmetic_id) reserved.add(candidate.cosmetic_id);
  return {
    candidate,
    nonXp: rollDailyGiftReward(user, {
      allowXp: false,
      excludedCosmeticIds: reserved,
    }),
  };
}

function unlockCosmetic(user: UserRecord, cosmeticId: string): void {
  if (!COSMETIC_BY_ID[cosmeticId] || cosmeticId === ADMIN_MOLDURA_ID) return;
  const unlocked = new Set(user.cosmeticos.desbloqueados ?? []);
  if (unlocked.has(cosmeticId)) return;
  unlocked.add(cosmeticId);
  user.cosmeticos.desbloqueados = [...unlocked];
  const pendentes = new Set(user.cosmeticos.desbloqueios_pendentes ?? []);
  pendentes.add(cosmeticId);
  user.cosmeticos.desbloqueios_pendentes = [...pendentes];
  const unseen = new Set(user.preferencias?.unseen_cosmetic_ids ?? []);
  unseen.add(cosmeticId);
  user.preferencias = {
    ...user.preferencias,
    unseen_cosmetic_ids: [...unseen],
  };
}

export function applyDailyGiftReward(
  user: UserMutable,
  payload: DailyGiftRewardPayload,
): DailyGiftRewardPayload {
  if (payload.xp && payload.xp > 0) {
    awardGiftXp(user, payload.xp);
    awardMoedaFromXpProgress(user);
  }
  if (payload.leaves && payload.leaves > 0) {
    grantMoeda(user, payload.leaves);
  }
  if (payload.golden && payload.golden > 0) {
    grantGems(user, payload.golden);
  }
  if (payload.frozen && payload.frozen > 0) {
    addInventoryItem(user, FROZEN_STREAK_ITEM_ID, payload.frozen);
  }
  if (payload.cosmetic_id) {
    unlockCosmetic(user, payload.cosmetic_id);
  }
  syncShopUnlocks(user);
  return payload;
}

export async function maybeUnlockDailyGift(
  userId: string,
  dayKey: string = getTodaySaoPaulo(),
): Promise<DailyRewardClaimRow | null> {
  const user = await User.findById(userId);
  if (!user || dayKey !== getTodaySaoPaulo() || readActivityMetaPointsToday(user) < ACTIVITY_META_POINTS_TARGET) {
    return null;
  }
  const db = getSupabase();
  const now = new Date().toISOString();
  const { data, error } = await db
    .from('daily_reward_claims')
    .upsert(
      {
        user_id: userId,
        day_key: dayKey,
        unlocked_at: now,
      },
      { onConflict: 'user_id,day_key', ignoreDuplicates: true },
    )
    .select('*')
    .maybeSingle();

  if (error) {
    // Linha já existe: buscar.
    const existing = await getDailyGiftClaim(userId, dayKey);
    return existing;
  }
  return (data as DailyRewardClaimRow | null) ?? (await getDailyGiftClaim(userId, dayKey));
}

export async function getDailyGiftClaim(
  userId: string,
  dayKey: string = getTodaySaoPaulo(),
): Promise<DailyRewardClaimRow | null> {
  const db = getSupabase();
  const { data, error } = await db
    .from('daily_reward_claims')
    .select('*')
    .eq('user_id', userId)
    .eq('day_key', dayKey)
    .maybeSingle();
  if (error) throw error;
  return data as DailyRewardClaimRow | null;
}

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

export async function getDailyGiftStatus(userId: string): Promise<DailyGiftStatus> {
  const user = await User.findById(userId);
  if (!user) throw Object.assign(new Error('Usuário não encontrado.'), { status: 404 });

  const dayKey = getTodaySaoPaulo();
  const activityXp = readActivityXpToday(user);
  const activityPoints = readActivityMetaPointsToday(user);
  const claim = await getDailyGiftClaim(userId, dayKey);

  if (!claim && activityPoints >= ACTIVITY_META_POINTS_TARGET) {
    await maybeUnlockDailyGift(userId, dayKey);
  }
  const refreshed = (await getDailyGiftClaim(userId, dayKey)) ?? claim;
  const unlocked = Boolean(refreshed?.claimed_at || activityPoints >= ACTIVITY_META_POINTS_TARGET);

  return {
    day_key: dayKey,
    activity_points_today: activityPoints,
    activity_points_target: ACTIVITY_META_POINTS_TARGET,
    activity_xp_today: activityXp,
    activity_xp_cap: ACTIVITY_NOTE_DAILY_XP_CAP,
    unlocked,
    claimed: Boolean(refreshed?.claimed_at),
    unlocked_at: unlocked ? refreshed?.unlocked_at ?? null : null,
    claimed_at: refreshed?.claimed_at ?? null,
    reward: refreshed?.reward_payload ?? null,
  };
}

export async function claimDailyGift(userId: string): Promise<{
  already_claimed: boolean;
  reward: DailyGiftRewardPayload;
  user: ReturnType<typeof sanitizeUser>;
  status: DailyGiftStatus;
  level_up: { level_anterior: number; level_novo: number } | null;
}> {
  const user = await User.findById(userId);
  if (!user) throw Object.assign(new Error('Usuário não encontrado.'), { status: 404 });

  const dayKey = getTodaySaoPaulo();
  const activityPoints = readActivityMetaPointsToday(user);
  const levelBefore = xpLevelFromTotal(user.gamificacao.nivel_xp);
  if (activityPoints < ACTIVITY_META_POINTS_TARGET) {
    throw Object.assign(new Error('Presente ainda bloqueado — complete a Meta de Atividade.'), {
      status: 400,
    });
  }

  const rewardPair = rollDailyGiftRewardPair(user);
  const { data, error } = await getSupabase().rpc('claim_daily_gift_atomic', {
    p_user_id: userId,
    p_day_key: dayKey,
    p_reward: rewardPair.candidate,
    p_reward_non_xp: rewardPair.nonXp,
  });
  if (error) throw error;
  const result = data as {
    status: 'awarded' | 'already_claimed';
    reward: DailyGiftRewardPayload;
    claimed_at: string;
  };
  if (!result?.reward) throw new Error('Falha ao resgatar o presente.');

  const refreshedUser = await User.findById(userId);
  if (!refreshedUser) throw Object.assign(new Error('Usuário não encontrado.'), { status: 404 });
  const levelAfter = xpLevelFromTotal(refreshedUser.gamificacao.nivel_xp);
  const status = await getDailyGiftStatus(userId);

  return {
    already_claimed: result.status === 'already_claimed',
    reward: result.reward,
    user: sanitizeUser(refreshedUser),
    status,
    level_up:
      result.status === 'awarded' && levelAfter > levelBefore
        ? { level_anterior: levelBefore, level_novo: levelAfter }
        : null,
  };
}

export type { DailyGiftRewardPayload, DailyGiftRewardType };
