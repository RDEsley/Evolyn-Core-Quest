import crypto from 'crypto';
import { getSupabase } from '../db.js';
import { User, sanitizeUser, type UserRecord } from '../domain/User.js';
import type { UserMutable } from '../repositories/user-repository.js';
import { COSMETICS, COSMETIC_BY_ID } from '../../../shared/cosmetics.js';
import { ADMIN_MOLDURA_ID, FROZEN_STREAK_ITEM_ID, xpLevelFromTotal } from '../types/index.js';
import { ACTIVITY_DAILY_XP_CAP } from '../../../shared/economy/activity-xp.js';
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
  readActivityXpToday,
} from './economy.js';
import { addInventoryItem } from './inventory.js';
import { awardMoedaFromXpProgress, syncShopUnlocks } from './shop.js';
import { getTodaySaoPaulo } from '../utils/timezone.js';

export { ACTIVITY_DAILY_XP_CAP };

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

function ownedSet(user: UserRecord): Set<string> {
  return new Set(user.cosmeticos?.desbloqueados ?? []);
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
      c.unlock.tipo !== 'level_track' &&
      c.id !== ADMIN_MOLDURA_ID &&
      !owned.has(c.id),
  ).map((c) => c.id);
}

export function rollDailyGiftReward(
  user: UserRecord | UserMutable,
  rollBp: number = cryptoRollBp(),
): DailyGiftRewardPayload {
  const type = dailyGiftTypeFromRoll(rollBp);
  const owned = ownedSet(user);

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
      return { type: 'xp', xp: DAILY_GIFT_XP_AMOUNTS[0] };
  }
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
  activity_xp_hoje: number;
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
  const claim = await getDailyGiftClaim(userId, dayKey);

  if (!claim && activityXp >= ACTIVITY_DAILY_XP_CAP) {
    await maybeUnlockDailyGift(userId, dayKey);
  }
  const refreshed = (await getDailyGiftClaim(userId, dayKey)) ?? claim;

  return {
    day_key: dayKey,
    activity_xp_hoje: activityXp,
    activity_xp_cap: ACTIVITY_DAILY_XP_CAP,
    unlocked: Boolean(refreshed),
    claimed: Boolean(refreshed?.claimed_at),
    unlocked_at: refreshed?.unlocked_at ?? null,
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
  const activityXp = readActivityXpToday(user);
  const levelBefore = xpLevelFromTotal(user.gamificacao.nivel_xp);
  if (activityXp < ACTIVITY_DAILY_XP_CAP) {
    throw Object.assign(new Error('Presente ainda bloqueado — complete o pool de atividades.'), {
      status: 400,
    });
  }

  let claim = await getDailyGiftClaim(userId, dayKey);
  if (!claim) {
    claim = await maybeUnlockDailyGift(userId, dayKey);
  }
  if (!claim) {
    throw Object.assign(new Error('Não foi possível desbloquear o presente.'), { status: 500 });
  }

  if (claim.claimed_at && claim.reward_payload) {
    return {
      already_claimed: true,
      reward: claim.reward_payload,
      user: sanitizeUser(user),
      status: await getDailyGiftStatus(userId),
      level_up: null,
    };
  }

  // Roll first; só aplica na conta se o UPDATE atômico (claimed_at IS NULL) vencer.
  const reward = rollDailyGiftReward(user);
  const db = getSupabase();
  const now = new Date().toISOString();
  const { data, error } = await db
    .from('daily_reward_claims')
    .update({
      claimed_at: now,
      reward_type: reward.type,
      reward_payload: reward,
    })
    .eq('user_id', userId)
    .eq('day_key', dayKey)
    .is('claimed_at', null)
    .select('*')
    .maybeSingle();

  if (error) throw error;

  if (!data) {
    const existing = await getDailyGiftClaim(userId, dayKey);
    if (existing?.claimed_at && existing.reward_payload) {
      return {
        already_claimed: true,
        reward: existing.reward_payload,
        user: sanitizeUser(user),
        status: await getDailyGiftStatus(userId),
        level_up: null,
      };
    }
    throw Object.assign(new Error('Falha ao resgatar o presente.'), { status: 500 });
  }

  applyDailyGiftReward(user, reward);

  const saveCols: Array<
    'gamificacao' | 'xp_diario' | 'cosmeticos' | 'inventario' | 'gems' | 'preferencias'
  > = ['gamificacao', 'xp_diario', 'cosmeticos', 'inventario'];
  if (user.gems !== undefined) saveCols.push('gems');
  if (reward.cosmetic_id) saveCols.push('preferencias');
  await user.saveColumns(saveCols);
  const levelAfter = xpLevelFromTotal(user.gamificacao.nivel_xp);

  return {
    already_claimed: false,
    reward,
    user: sanitizeUser(user),
    status: {
      day_key: dayKey,
      activity_xp_hoje: activityXp,
      activity_xp_cap: ACTIVITY_DAILY_XP_CAP,
      unlocked: true,
      claimed: true,
      unlocked_at: claim.unlocked_at,
      claimed_at: now,
      reward,
    },
    level_up:
      levelAfter > levelBefore ? { level_anterior: levelBefore, level_novo: levelAfter } : null,
  };
}

export type { DailyGiftRewardPayload, DailyGiftRewardType };
