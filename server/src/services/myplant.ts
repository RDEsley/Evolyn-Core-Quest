import { getSupabase } from '../db.js';
import { User, sanitizeUser } from '../domain/User.js';
import { getTodaySaoPaulo } from '../../../shared/utils/timezone.js';
import {
  DEFAULT_CUSTOM_PLANT_PHRASE_CAPACITY,
  DEFAULT_MYPLANT_APPEARANCE,
  isPlantGrowthGiftMilestone,
  MAX_CUSTOM_PLANT_PHRASES,
  normalizePlantGiftRewards,
  normalizePlantPhrases,
  resolvePlantLevel,
  resolvePlantStage,
  type PlantCollectionSnapshot,
  type PlantGiftClaimResult,
  type PlantGrowthReward,
  type PlantHomeSnapshot,
  type PlantProductionStats,
  type PlantPendingGift,
  type PlantPhraseSlotCatalog,
  type PlantPassiveClaimResult,
  type PlantPassiveHarvestResult,
  type PlantRewardClaimResult,
  type PlantSettings,
  type PlantWaterGoalMode,
  type PlantWaterResult,
} from '../../../shared/myplant.js';
import { COSMETIC_BY_ID, MYPLANT_SKIN_COSMETICS } from '../../../shared/cosmetics.js';
import { buildUnlockLabel, syncShopUnlocks } from './shop.js';
import { GARDEN_ITEM_BY_ID, gardenItemChances, type GardenCatalogItem, type GardenCatalogSnapshot } from '../../../shared/myplant-catalog.js';
import type { PlantSpeciesKey } from '../../../shared/myplant.js';

export interface PlantActiveTarget { plant_id: string; active_revision: number }
function activeRpcArgs(target?: PlantActiveTarget) {
  return target ? { p_plant_id: target.plant_id, p_revision: target.active_revision } : {};
}

export async function getMyPlantCatalog(userId: string): Promise<GardenCatalogSnapshot> {
  const db = getSupabase();
  const results = await Promise.all([
    db.from('plant_collection_catalog').select('*').eq('enabled', true),
    db.from('plant_collection_config').select('enabled, bonus_chances').eq('id', true).single(),
    db.from('user_plants').select('plant_species!inner(slug)').eq('user_id', userId),
    db.from('plant_collection_reservations').select('item_id').eq('user_id', userId),
    db.from('profiles').select('cosmeticos').eq('id', userId).single(),
  ]);
  for (const result of results) if (result.error) throw result.error;
  const [catalog, config, plants, reservations, profile] = results;
  const owned = new Set<string>((profile.data as { cosmeticos?: { desbloqueados?: string[] } })?.cosmeticos?.desbloqueados ?? []);
  for (const row of plants.data ?? []) {
    const species = Array.isArray(row.plant_species) ? row.plant_species[0] : row.plant_species;
    if (species?.slug) owned.add(String(species.slug));
  }
  const reserved = new Set((reservations.data ?? []).map(row => String(row.item_id)));
  const items: GardenCatalogItem[] = (catalog.data ?? []).map(row => ({
    id: String(row.item_id), category: row.category as GardenCatalogItem['category'], name: String(row.name),
    description: String(row.description), rarity: row.rarity as GardenCatalogItem['rarity'], price: Number(row.price),
    colors: Array.isArray(row.colors) ? row.colors.map(String) : [],
    ...(row.leaves_per_day == null ? {} : { leaves_per_day: Number(row.leaves_per_day) }),
    unlocked: owned.has(String(row.item_id)), reserved: reserved.has(String(row.item_id)),
  }));
  const eligible = items.filter(item => item.price > 0 && !item.unlocked && !item.reserved);
  const chances = gardenItemChances(eligible.length ? eligible : items.filter(item => item.price > 0));
  return { enabled: config.data?.enabled === true, items: items.map(item => ({ ...item, chance: chances.get(item.id) ?? 0 })),
    bonus_chances: Object.fromEntries(Object.entries(config.data?.bonus_chances ?? {}).map(([key, value]) => [key, Number(value) / 10000])),
    odds_note: 'Chances condicionais ao bônus. Itens possuídos ou reservados são excluídos; pesos são redistribuídos entre os elegíveis. Coleção completa: 25% do preço em Folhas.',
  };
}

export async function purchaseMyPlantItem(userId: string, itemId: string, idempotencyKey: string, category: 'species' | 'cosmetic') {
  const item = GARDEN_ITEM_BY_ID[itemId];
  if (!item || (item.category === 'species') !== (category === 'species')) throw Object.assign(new Error('Item indisponível.'), { status: 400 });
  const { data, error } = await getSupabase().rpc('purchase_garden_item_atomic', { p_user_id: userId, p_item_id: itemId, p_idempotency_key: idempotencyKey });
  if (error) throw error;
  const account = await User.findById(userId);
  if (!account) throw Object.assign(new Error('Usuário não encontrado.'), { status: 404 });
  return { ...data, user: sanitizeUser(account) };
}

export async function activateMyPlantSpecies(userId: string, plantId: string, revision: number, idempotencyKey: string) {
  const { data, error } = await getSupabase().rpc('activate_myplant_species_atomic', {
    p_user_id: userId, p_plant_id: plantId, p_revision: revision, p_idempotency_key: idempotencyKey,
  });
  if (error) throw error;
  return { ...data, snapshot: await getMyPlantHome(userId) };
}

/** Read a stored tree's journey without activating it or generating its passive leaves. */
export async function getMyPlantJourney(userId: string, plantId: string) {
  const db = getSupabase();
  const { data: plant, error } = await db.from('user_plants').select('id, display_name, species_id, reward_track_version, growth_day').eq('user_id', userId).eq('id', plantId).maybeSingle();
  if (error) throw error;
  if (!plant) throw Object.assign(new Error('Árvore não encontrada.'), { status: 404 });
  const results = await Promise.all([
    db.from('plant_species_reward_tracks').select('reward_day, leaves, golden_leaves').eq('species_id', plant.species_id).eq('track_version', plant.reward_track_version).order('reward_day'),
    db.from('plant_growth_reward_claims').select('reward_day, reward_snapshot').eq('user_id', userId).eq('user_plant_id', plantId),
    db.from('plant_gifts').select('id, gift_kind, source_kind, growth_reward_day, created_at, ground_slot').eq('user_id', userId).eq('user_plant_id', plantId).eq('status', 'pending').order('created_at'),
  ]);
  for (const result of results) if (result.error) throw result.error;
  const claims = new Map((results[1].data ?? []).map(row => [Number(row.reward_day), row.reward_snapshot]));
  const rewards: PlantGrowthReward[] = (results[0].data ?? []).map(row => ({ day: Number(row.reward_day), leaves: Number(row.leaves), golden_leaves: Number(row.golden_leaves),
    status: claims.get(Number(row.reward_day))?.status === 'gift_pending' ? 'gift_pending' : claims.has(Number(row.reward_day)) ? 'claimed' : Number(row.reward_day) <= Number(plant.growth_day) ? 'claimable' : 'locked',
  }));
  const pending_gifts: PlantPendingGift[] = (results[2].data ?? []).map(row => ({ id: String(row.id), kind: row.gift_kind, source: row.source_kind,
    reward_day: row.growth_reward_day, created_at: row.created_at, ground_slot: row.ground_slot, ground_layout_version: 1,
  }));
  return { plant_id: plantId, display_name: String(plant.display_name), growth_day: Number(plant.growth_day), rewards, pending_gifts };
}

export type PlantGrowthRewardFlow = 'direct' | 'gift' | 'legacy-gift';

export function resolvePlantGrowthRewardFlow(day: number, hasLegacyPendingGift = false): PlantGrowthRewardFlow {
  if (hasLegacyPendingGift) return 'legacy-gift';
  return isPlantGrowthGiftMilestone(day) ? 'gift' : 'direct';
}

export function buildGrowthRewardWalletEvents(
  status: 'claimed' | 'already_claimed',
  reward: { leaves: number; golden_leaves: number },
  balances: { leaves: number; goldenLeaves: number },
): Array<{ currency: 'leaves' | 'golden_leaves'; delta: number; balanceAfter: number; source: 'reward' }> {
  if (status !== 'claimed') return [];
  return [
    ...(reward.leaves > 0 ? [{ currency: 'leaves' as const, delta: reward.leaves, balanceAfter: balances.leaves, source: 'reward' as const }] : []),
    ...(reward.golden_leaves > 0 ? [{ currency: 'golden_leaves' as const, delta: reward.golden_leaves, balanceAfter: balances.goldenLeaves, source: 'reward' as const }] : []),
  ];
}

type RawPlantSnapshot = Omit<PlantHomeSnapshot, 'stage' | 'display_name' | 'level' | 'settings' | 'rewards' | 'pending_gifts'>;

const DEFAULT_SETTINGS: PlantSettings = {
  reminders_enabled: false,
  reminder_start: '08:00',
  reminder_end: '20:00',
  reminder_interval_minutes: 180,
  cup_size_ml: 250,
  daily_water_goal_ml: 2_000,
  water_goal_mode: 'standard',
  custom_phrase_capacity: DEFAULT_CUSTOM_PLANT_PHRASE_CAPACITY,
  ...DEFAULT_MYPLANT_APPEARANCE,
  custom_phrases: [],
};

function normalizeSettings(raw: Partial<PlantSettings> | null | undefined): PlantSettings {
  const phraseCapacity = Math.max(
    DEFAULT_CUSTOM_PLANT_PHRASE_CAPACITY,
    Math.min(MAX_CUSTOM_PLANT_PHRASES, Math.floor(Number(raw?.custom_phrase_capacity) || DEFAULT_CUSTOM_PLANT_PHRASE_CAPACITY)),
  );
  const customPhrases = (() => {
    try {
      return normalizePlantPhrases((raw?.custom_phrases ?? []).slice(0, phraseCapacity));
    } catch {
      return [];
    }
  })();
  return {
    reminders_enabled: raw?.reminders_enabled === true,
    reminder_start: String(raw?.reminder_start ?? DEFAULT_SETTINGS.reminder_start).slice(0, 5),
    reminder_end: String(raw?.reminder_end ?? DEFAULT_SETTINGS.reminder_end).slice(0, 5),
    reminder_interval_minutes: Number(raw?.reminder_interval_minutes) || DEFAULT_SETTINGS.reminder_interval_minutes,
    cup_size_ml: Number(raw?.cup_size_ml) || DEFAULT_SETTINGS.cup_size_ml,
    daily_water_goal_ml: Number(raw?.daily_water_goal_ml) || DEFAULT_SETTINGS.daily_water_goal_ml,
    water_goal_mode: raw?.water_goal_mode === 'custom' || raw?.water_goal_mode === 'recommended'
      ? raw.water_goal_mode
      : 'standard',
    custom_phrase_capacity: phraseCapacity,
    tree_skin_id: String(raw?.tree_skin_id ?? DEFAULT_MYPLANT_APPEARANCE.tree_skin_id),
    ground_skin_id: String(raw?.ground_skin_id ?? DEFAULT_MYPLANT_APPEARANCE.ground_skin_id),
    leaf_skin_id: String(raw?.leaf_skin_id ?? DEFAULT_MYPLANT_APPEARANCE.leaf_skin_id),
    theme_id: String(raw?.theme_id ?? 'default'),
    custom_phrases: customPhrases,
  };
}

export function normalizePlantProduction(raw: { name?: unknown; passive_leaves_per_day?: unknown } | null | undefined): PlantProductionStats | undefined {
  if (raw?.passive_leaves_per_day == null || raw.passive_leaves_per_day === '') return undefined;
  const rate = Number(raw?.passive_leaves_per_day);
  const name = typeof raw?.name === 'string' ? raw.name.trim() : '';
  if (!name || !Number.isFinite(rate) || rate < 0) return undefined;
  return { species_name: name, base_leaves_per_day: rate };
}

function normalizeSnapshot(
  raw: RawPlantSnapshot,
  extras: { displayName?: string; production?: PlantProductionStats; settings?: Partial<PlantSettings>; rewards?: PlantGrowthReward[]; pendingGifts?: PlantPendingGift[]; collected?: PlantHomeSnapshot['collected'] } = {},
): PlantHomeSnapshot {
  const growthDay = Math.max(0, Math.min(30, Number(raw.growth_day) || 0));
  return {
    ...raw,
    growth_day: growthDay,
    production: extras.production,
    total_water_ml: Number(raw.total_water_ml) || 0,
    stage: resolvePlantStage(Number(raw.growth_day)),
    today: {
      ...raw.today,
      water_ml: Number(raw.today.water_ml) || 0,
      goal_ml: Number(raw.today.goal_ml) || 2_000,
      percent: Math.max(0, Math.min(1, Number(raw.today.percent) || 0)),
    },
    passive: {
      ...raw.passive,
      accrued_leaves: Math.max(0, Math.floor(Number(raw.passive.accrued_leaves) || 0)),
      accrued_golden_leaves: Math.max(0, Math.floor(Number(raw.passive.accrued_golden_leaves) || 0)),
      accrued_total: Math.max(0, Math.floor(Number(raw.passive.accrued_total) || Number(raw.passive.accrued_leaves) || 0)),
      pending_leaves: Array.isArray(raw.passive.pending_leaves)
        ? raw.passive.pending_leaves.filter((leaf) => typeof leaf?.id === 'string'
          && (leaf.tone === 'common' || leaf.tone === 'golden')
          && typeof leaf.created_at === 'string')
        : [],
      cap: Math.max(1, Number(raw.passive.cap) || 100),
    },
    boost: {
      active: raw.boost?.active === true,
      boost_until: typeof raw.boost?.boost_until === 'string' ? raw.boost.boost_until : null,
      multiplier: raw.boost?.active === true ? Math.max(2, Math.min(3, Number(raw.boost?.multiplier) || 3)) : 1,
      free_used_today: raw.boost?.free_used_today === true,
      rewarded_ads_used: Math.max(0, Math.min(3, Number(raw.boost?.rewarded_ads_used) || 0)),
      rewarded_ads_remaining: Math.max(0, Math.min(3, Number(raw.boost?.rewarded_ads_remaining) || 0)),
      rewarded_ads_available: raw.boost?.rewarded_ads_available === true,
      butterfly_available: raw.boost?.butterfly_available === true,
      butterfly_next_check_at: typeof raw.boost?.butterfly_next_check_at === 'string' ? raw.boost.butterfly_next_check_at : null,
      golden_bonus_pp: 0,
    },
    display_name: extras.displayName?.trim() || 'Broto Evolyn',
    level: resolvePlantLevel(growthDay),
    settings: normalizeSettings(extras.settings),
    rewards: extras.rewards ?? [],
    pending_gifts: extras.pendingGifts ?? [],
    collected: extras.collected ?? { leaves: 0, golden_leaves: 0, gifts: 0 },
  };
}

export async function getMyPlantHome(userId: string): Promise<PlantHomeSnapshot> {
  const db = getSupabase();
  const { data, error } = await db.rpc('myplant_home_atomic', {
    p_user_id: userId,
    p_day_key: getTodaySaoPaulo(),
  });
  if (error) throw error;
  const raw = data as RawPlantSnapshot;
  const [plantResult, settingsResult, rewardsResult, claimsResult, giftsResult, legacyClaimsResult, harvestsResult, claimedGiftsResult] = await Promise.all([
    db.from('user_plants').select('display_name, species_id, reward_track_version, plant_species(name, passive_leaves_per_day)').eq('id', raw.plant_id).eq('user_id', userId).maybeSingle(),
    db.from('user_plant_settings').select('*').eq('user_id', userId).maybeSingle(),
    db.from('plant_growth_rewards').select('reward_day, leaves, golden_leaves').order('reward_day'),
    db.from('plant_growth_reward_claims').select('reward_day, reward_snapshot').eq('user_plant_id', raw.plant_id),
    db.from('plant_gifts').select('id, gift_kind, source_kind, growth_reward_day, created_at, ground_slot')
      .eq('user_id', userId).eq('user_plant_id', raw.plant_id).eq('status', 'pending').order('created_at'),
    db.from('plant_passive_claim_executions').select('leaves_awarded, golden_leaves_awarded').eq('user_id', userId).eq('user_plant_id', raw.plant_id),
    db.from('plant_passive_harvest_executions').select('leaves_awarded, golden_leaves_awarded').eq('user_id', userId).eq('user_plant_id', raw.plant_id),
    db.from('plant_gifts').select('id', { count: 'exact', head: true }).eq('user_id', userId).eq('user_plant_id', raw.plant_id).eq('status', 'claimed'),
  ]);
  for (const result of [plantResult, settingsResult, rewardsResult, claimsResult, giftsResult, legacyClaimsResult, harvestsResult, claimedGiftsResult]) {
    if (result.error) throw result.error;
  }
  const plant = plantResult.data;
  const species = Array.isArray(plant?.plant_species) ? plant.plant_species[0] : plant?.plant_species;
  const settings = settingsResult.data;
  const rewardRows = rewardsResult.data;
  let versionedRows = rewardRows;
  if (raw.active_revision !== undefined && plant?.species_id) {
    const result = await db.from('plant_species_reward_tracks').select('reward_day, leaves, golden_leaves')
      .eq('species_id', plant.species_id).eq('track_version', plant.reward_track_version).order('reward_day');
    if (result.error) throw result.error;
    versionedRows = result.data;
  }
  const claims = claimsResult.data;
  const claimByDay = new Map((claims ?? []).map((row) => [
    Number(row.reward_day),
    row.reward_snapshot as { status?: string } | null,
  ]));
  const growthDay = Number(raw.growth_day) || 0;
  const rewards: PlantGrowthReward[] = (versionedRows ?? []).map((row) => ({
    day: Number(row.reward_day),
    leaves: Number(row.leaves) || 0,
    golden_leaves: Number(row.golden_leaves) || 0,
    status: claimByDay.get(Number(row.reward_day))?.status === 'gift_pending'
      ? 'gift_pending'
      : claimByDay.has(Number(row.reward_day))
        ? 'claimed'
        : Number(row.reward_day) <= growthDay ? 'claimable' : 'locked',
  }));
  const pendingGifts: PlantPendingGift[] = (giftsResult.data ?? []).map((row) => ({
    id: String(row.id),
    kind: row.gift_kind as PlantPendingGift['kind'],
    source: row.source_kind as PlantPendingGift['source'],
    reward_day: row.growth_reward_day === null ? null : Number(row.growth_reward_day),
    created_at: String(row.created_at),
    ground_slot: (row as { ground_slot?: number | null }).ground_slot ?? null,
    ground_layout_version: 1,
  }));
  const executions = [...(legacyClaimsResult.data ?? []), ...(harvestsResult.data ?? [])];
  const collected = {
    leaves: executions.reduce((sum, row) => sum + Math.max(0, Number(row.leaves_awarded) || 0), 0),
    golden_leaves: executions.reduce((sum, row) => sum + Math.max(0, Number(row.golden_leaves_awarded) || 0), 0),
    gifts: claimedGiftsResult.count ?? 0,
  };
  return normalizeSnapshot(raw, {
    displayName: typeof plant?.display_name === 'string' ? plant.display_name : undefined,
    production: normalizePlantProduction(species),
    settings: (settings as Partial<PlantSettings> | null) ?? undefined,
    rewards,
    pendingGifts,
    collected,
  });
}

export async function getMyPlantSettings(userId: string): Promise<PlantSettings> {
  await getMyPlantHome(userId);
  const { data, error } = await getSupabase().from('user_plant_settings').select('*').eq('user_id', userId).single();
  if (error) throw error;
  return normalizeSettings(data as Partial<PlantSettings>);
}

export async function getMyPlantPhraseSlotCatalog(userId: string): Promise<PlantPhraseSlotCatalog> {
  const settings = await getMyPlantSettings(userId);
  const { data, error } = await getSupabase()
    .from('plant_phrase_slot_prices')
    .select('slot, currency, amount')
    .order('slot');
  if (error) throw error;
  return {
    capacity: settings.custom_phrase_capacity,
    max_capacity: MAX_CUSTOM_PLANT_PHRASES,
    prices: (data ?? []).map((row) => ({
      slot: Number(row.slot),
      currency: row.currency as 'leaves' | 'golden_leaves',
      amount: Number(row.amount),
    })),
  };
}

export async function purchaseMyPlantPhraseSlot(userId: string, idempotencyKey: string) {
  const { data, error } = await getSupabase().rpc('purchase_myplant_phrase_slot_atomic', {
    p_user_id: userId,
    p_idempotency_key: idempotencyKey,
  });
  if (error) throw error;
  const result = data as {
    status: 'purchased' | 'already_applied' | 'insufficient_balance' | 'max_capacity';
    slot?: number;
    currency?: 'leaves' | 'golden_leaves';
    amount?: number;
    balance_after?: number;
    phrase_capacity: number;
  };
  if (!result || !['purchased', 'already_applied', 'insufficient_balance', 'max_capacity'].includes(result.status)) {
    throw new Error('Resposta inválida ao liberar espaço para frases.');
  }

  const settings = await getMyPlantSettings(userId);
  if (result.status === 'max_capacity' || result.status === 'insufficient_balance') {
    return { ...result, settings };
  }

  const user = await User.findById(userId);
  if (!user) throw Object.assign(new Error('Usuário não encontrado.'), { status: 404 });
  const balanceAfter = result.currency === 'leaves' ? user.cosmeticos.moedas : (user.gems ?? 0);
  return {
    ...result,
    settings,
    user: sanitizeUser(user),
    ...(result.status === 'purchased' && result.currency && result.amount !== undefined
      ? { wallet_event: {
          currency: result.currency,
          delta: -result.amount,
          balanceAfter,
          source: 'myplant_phrase_slot' as const,
        } }
      : {}),
  };
}

function validateClock(value: unknown): string | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== 'string' || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)) {
    throw Object.assign(new Error('Horario invalido.'), { status: 400 });
  }
  return value;
}

export async function updateMyPlantSettings(userId: string, raw: unknown): Promise<PlantSettings> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw Object.assign(new Error('Preferencias invalidas.'), { status: 400 });
  }
  const input = raw as Record<string, unknown>;
  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  const skinFields = [
    ['tree_skin_id', 'tree'],
    ['ground_skin_id', 'ground'],
    ['leaf_skin_id', 'leaves'],
    ['theme_id', 'theme'],
  ] as const;
  const hasSkinUpdate = skinFields.some(([field]) => input[field] !== undefined);
  const account = hasSkinUpdate ? await User.findById(userId) : null;
  if (hasSkinUpdate && !account) throw Object.assign(new Error('Usuário não encontrado.'), { status: 404 });
  if (account) syncShopUnlocks(account);
  if (input.reminders_enabled !== undefined) patch.reminders_enabled = input.reminders_enabled === true;
  const start = validateClock(input.reminder_start);
  const end = validateClock(input.reminder_end);
  if (start) patch.reminder_start = start;
  if (end) patch.reminder_end = end;
  if (input.reminder_interval_minutes !== undefined) {
    const interval = Number(input.reminder_interval_minutes);
    if (![60, 120, 180, 240].includes(interval)) throw Object.assign(new Error('Intervalo invalido.'), { status: 400 });
    patch.reminder_interval_minutes = interval;
  }
  if (input.cup_size_ml !== undefined) {
    const cup = Number(input.cup_size_ml);
    if (![150, 200, 250, 300, 350, 500].includes(cup)) throw Object.assign(new Error('Tamanho de copo invalido.'), { status: 400 });
    patch.cup_size_ml = cup;
  }
  if (input.daily_water_goal_ml !== undefined) {
    const goal = Number(input.daily_water_goal_ml);
    if (!Number.isInteger(goal) || goal < 250 || goal > 10_000) throw Object.assign(new Error('Meta diaria invalida.'), { status: 400 });
    patch.daily_water_goal_ml = goal;
  }
  if (input.water_goal_mode !== undefined) {
    const mode = input.water_goal_mode as PlantWaterGoalMode;
    if (!['standard', 'custom', 'recommended'].includes(mode)) {
      throw Object.assign(new Error('Modo de meta diaria invalido.'), { status: 400 });
    }
    patch.water_goal_mode = mode;
  }
  for (const [field, slot] of skinFields) {
    if (input[field] === undefined) continue;
    const skinId = typeof input[field] === 'string' ? input[field].trim() : '';
    if (slot === 'theme' && skinId === 'default') { patch.theme_id = 'default'; continue; }
    const cosmetic = COSMETIC_BY_ID[skinId];
    if (cosmetic?.kind !== 'plant_skin' || cosmetic.myplant_slot !== slot) {
      throw Object.assign(new Error('Aparência inválida para este espaço.'), { status: 400 });
    }
    if (!account?.cosmeticos.desbloqueados.includes(skinId)) {
      throw Object.assign(new Error('Desbloqueie esta aparência antes de equipar.'), { status: 403 });
    }
    patch[field] = skinId;
  }
  await getMyPlantHome(userId);
  if (input.custom_phrases !== undefined) {
    try {
      const { data: capacityRow, error: capacityError } = await getSupabase()
        .from('user_plant_settings')
        .select('custom_phrase_capacity')
        .eq('user_id', userId)
        .single();
      if (capacityError) throw capacityError;
      const capacity = Number(capacityRow.custom_phrase_capacity) || DEFAULT_CUSTOM_PLANT_PHRASE_CAPACITY;
      const phrases = normalizePlantPhrases(input.custom_phrases);
      if (phrases.length > capacity) {
        throw Object.assign(new Error(`Sua árvore tem ${capacity} espaços para frases. Libere mais um para adicionar outras.`), { status: 400 });
      }
      patch.custom_phrases = phrases;
    } catch (error) {
      if (error && typeof error === 'object' && 'status' in error) throw error;
      throw Object.assign(error instanceof Error ? error : new Error('Falas inv\u00e1lidas.'), { status: 400 });
    }
  }
  const { data, error } = await getSupabase().from('user_plant_settings').update(patch).eq('user_id', userId).select('*').single();
  if (error) throw error;
  return normalizeSettings(data as Partial<PlantSettings>);
}

export function normalizePlantName(rawName: unknown): string {
  const name = typeof rawName === 'string' ? rawName.trim().replace(/\s+/g, ' ') : '';
  if (name.length < 2 || name.length > 24 || !/^[\p{L}\p{N} .'-]+$/u.test(name)) {
    throw Object.assign(new Error('Use de 2 a 24 caracteres no nome.'), { status: 400 });
  }
  return name;
}

export async function renameMyPlant(userId: string, plantId: string, rawName: unknown): Promise<{ name: string }> {
  const name = normalizePlantName(rawName);
  const { data, error } = await getSupabase().from('user_plants')
    .update({ display_name: name, updated_at: new Date().toISOString() })
    .eq('id', plantId).eq('user_id', userId).select('display_name').maybeSingle();
  if (error) throw error;
  if (!data) throw Object.assign(new Error('Planta nao encontrada.'), { status: 404 });
  return { name: String(data.display_name) };
}

export async function getMyPlantCollection(userId: string): Promise<PlantCollectionSnapshot> {
  const [home, account] = await Promise.all([getMyPlantHome(userId), User.findById(userId)]);
  if (!account) throw Object.assign(new Error('Usuário não encontrado.'), { status: 404 });
  syncShopUnlocks(account);
  const db = getSupabase();
  const [{ data: plants, error: plantError }, { data: pots, error: potError }, { data: gifts, error: giftError }] = await Promise.all([
    db.from('user_plants').select('id, display_name, growth_day, total_water_ml, equipped, planted_at, active_seconds_total, active_since, plant_species!inner(slug, passive_leaves_per_day)').eq('user_id', userId).order('created_at'),
    db.from('user_plant_pots').select('equipped, plant_pots!inner(slug,name)').eq('user_id', userId),
    db.from('plant_gifts').select('id,user_plant_id,gift_kind,source_kind,growth_reward_day,created_at,ground_slot').eq('user_id', userId).eq('status', 'pending').order('created_at'),
  ]);
  if (plantError) throw plantError;
  if (potError) throw potError;
  if (giftError) throw giftError;
  const normalizedPlants = (plants ?? []).map((row) => {
    const species = Array.isArray(row.plant_species) ? row.plant_species[0] : row.plant_species;
    const growthDay = Number(row.growth_day) || 0;
    return {
      id: String(row.id), species: String(species?.slug ?? 'sprout_01') as PlantSpeciesKey,
      name: String(row.display_name || 'Broto Evolyn'), growth_day: growthDay,
      stage: resolvePlantStage(growthDay), equipped: row.equipped === true,
      planted_at: String(row.planted_at), total_water_ml: Number(row.total_water_ml) || 0,
      active_seconds: Math.max(0, Number(row.active_seconds_total) || 0) + (row.equipped && row.active_since ? Math.max(0, (Date.now()-Date.parse(String(row.active_since)))/1000) : 0),
      leaves_per_day: Number(species?.passive_leaves_per_day) || 100,
      rarity: GARDEN_ITEM_BY_ID[String(species?.slug)]?.rarity ?? 'comum' as const,
    };
  });
  const equipped = normalizedPlants.find((plant) => plant.equipped) ?? normalizedPlants[0];
  const unlockedSkins = new Set(account.cosmeticos.desbloqueados);
  const appearance = {
    tree_skin_id: home.settings.tree_skin_id,
    ground_skin_id: home.settings.ground_skin_id,
    leaf_skin_id: home.settings.leaf_skin_id,
    theme_id: home.settings.theme_id ?? 'default',
  };
  return {
    snapshot: home,
    pending_gifts: (gifts ?? []).map(gift => ({ id: String(gift.id), kind: gift.gift_kind, source: gift.source_kind, reward_day: gift.growth_reward_day,
      created_at: gift.created_at, ground_slot: gift.ground_slot, ground_layout_version: 1, plant_id: gift.user_plant_id,
      plant_name: normalizedPlants.find(plant => plant.id === gift.user_plant_id)?.name ?? 'Minha árvore',
    })),
    plants: normalizedPlants,
    pots: (pots ?? []).map((row) => {
      const pot = Array.isArray(row.plant_pots) ? row.plant_pots[0] : row.plant_pots;
      return { key: String(pot?.slug ?? 'default') as 'default', name: String(pot?.name ?? 'Vaso natural'), equipped: row.equipped === true };
    }),
    skins: MYPLANT_SKIN_COSMETICS.map((item) => {
      const slot = item.myplant_slot!;
      const equippedId = slot === 'tree'
        ? appearance.tree_skin_id
        : slot === 'ground' ? appearance.ground_skin_id : slot === 'theme' ? appearance.theme_id : appearance.leaf_skin_id;
      return {
        id: item.id,
        slot,
        name: item.nome,
        description: item.descricao,
        rarity: item.raridade,
        unlock_label: buildUnlockLabel(item),
        unlocked: unlockedSkins.has(item.id),
        equipped: equippedId === item.id,
      };
    }),
    appearance,
    stats: {
      total_water_ml: equipped?.total_water_ml ?? 0,
      days_grown: equipped?.growth_day ?? 0,
      planted_at: equipped?.planted_at ?? new Date(0).toISOString(),
    },
  };
}

export async function claimMyPlantGrowthReward(
  userId: string,
  rewardDay: number,
  idempotencyKey: string,
  plantId?: string,
): Promise<PlantRewardClaimResult & {
  user: ReturnType<typeof sanitizeUser>;
  wallet_events: Array<{ currency: 'leaves' | 'golden_leaves'; delta: number; balanceAfter: number; source: 'reward' }>;
}> {
  if (plantId) {
    const { data, error } = await getSupabase().rpc('claim_myplant_growth_v2_atomic', {
      p_user_id: userId, p_day_key: getTodaySaoPaulo(), p_reward_day: rewardDay,
      p_idempotency_key: idempotencyKey, p_plant_id: plantId,
    });
    if (error) throw error;
    const result = data as { status: PlantRewardClaimResult['status']; reward?: { leaves: number; golden_leaves: number }; gift?: PlantPendingGift };
    const [journey, snapshot, account] = await Promise.all([getMyPlantJourney(userId, plantId), getMyPlantHome(userId), User.findById(userId)]);
    if (!account) throw Object.assign(new Error('Usuário não encontrado.'), { status: 404 });
    const reward = journey.rewards.find(entry => entry.day === rewardDay);
    if (!reward) throw new Error('Recompensa de crescimento ausente.');
    const gift = result.gift ?? journey.pending_gifts.find(entry => entry.reward_day === rewardDay) ?? null;
    return { status: result.status, reward, gift, snapshot, user: sanitizeUser(account),
      wallet_events: buildGrowthRewardWalletEvents(result.status === 'claimed' ? 'claimed' : 'already_claimed', result.reward ?? { leaves: 0, golden_leaves: 0 },
        { leaves: account.cosmeticos.moedas, goldenLeaves: account.gems ?? 0 }),
    };
  }
  const dayKey = getTodaySaoPaulo();
  const before = isPlantGrowthGiftMilestone(rewardDay) ? null : await getMyPlantHome(userId);
  const legacyPendingGift = before?.pending_gifts.find(
    (entry) => entry.source === 'growth' && entry.reward_day === rewardDay,
  );
  const flow = resolvePlantGrowthRewardFlow(rewardDay, legacyPendingGift !== undefined);
  if (flow === 'legacy-gift') {
    if (!before || !legacyPendingGift) throw new Error('Presente pendente ausente no snapshot.');
    const reward = before.rewards.find((entry) => entry.day === rewardDay);
    if (!reward) throw new Error('Recompensa de crescimento ausente no snapshot.');
    const account = await User.findById(userId);
    if (!account) throw Object.assign(new Error('Usuario nao encontrado.'), { status: 404 });
    return {
      status: 'already_created',
      reward,
      gift: legacyPendingGift,
      snapshot: before,
      user: sanitizeUser(account),
      wallet_events: [],
    };
  }

  if (flow === 'direct') {
    const { data, error } = await getSupabase().rpc('claim_myplant_growth_reward_atomic', {
      p_user_id: userId,
      p_day_key: dayKey,
      p_reward_day: rewardDay,
      p_idempotency_key: idempotencyKey,
    });
    if (error) throw error;
    const result = data as {
      status: 'claimed' | 'already_claimed';
      reward: { leaves: number; golden_leaves: number };
    };
    const snapshot = await getMyPlantHome(userId);
    const reward = snapshot.rewards.find((entry) => entry.day === rewardDay);
    if (!reward) throw new Error('Recompensa de crescimento ausente no snapshot.');
    const account = await User.findById(userId);
    if (!account) throw Object.assign(new Error('Usuario nao encontrado.'), { status: 404 });
    const user = sanitizeUser(account);
    // An older server may have created this gift concurrently; keep it openable.
    const gift = snapshot.pending_gifts.find(
      (entry) => entry.source === 'growth' && entry.reward_day === rewardDay,
    ) ?? null;
    const wallet_events = buildGrowthRewardWalletEvents(result.status, result.reward, {
      leaves: Number((account.cosmeticos as { moedas?: number } | undefined)?.moedas ?? 0),
      goldenLeaves: Number(account.gems ?? 0),
    });
    return { status: result.status, reward, gift, snapshot, user, wallet_events };
  }

  const { data, error } = await getSupabase().rpc('claim_myplant_growth_gift_atomic', {
    p_user_id: userId,
    p_day_key: dayKey,
    p_reward_day: rewardDay,
    p_idempotency_key: idempotencyKey,
  });
  if (error) throw error;
  const result = data as {
    status: 'created' | 'already_created' | 'already_claimed';
    gift?: PlantPendingGift;
  };
  const snapshot = await getMyPlantHome(userId);
  const reward = snapshot.rewards.find((entry) => entry.day === rewardDay);
  if (!reward) throw new Error('Recompensa de crescimento ausente no snapshot.');
  const account = await User.findById(userId);
  if (!account) throw Object.assign(new Error('Usuario nao encontrado.'), { status: 404 });
  const user = sanitizeUser(account);
  const gift = result.gift
    ?? snapshot.pending_gifts.find((entry) => entry.source === 'growth' && entry.reward_day === rewardDay)
    ?? null;
  return { status: result.status, reward, gift, snapshot, user, wallet_events: [] };
}

export async function claimMyPlantGift(
  userId: string,
  giftId: string,
  idempotencyKey: string,
): Promise<PlantGiftClaimResult & {
  user: ReturnType<typeof sanitizeUser>;
  wallet_events: Array<{ currency: 'leaves' | 'golden_leaves'; delta: number; balanceAfter: number; source: 'myplant_gift' }>;
}> {
  const { data, error } = await getSupabase().rpc('claim_myplant_gift_atomic', {
    p_user_id: userId,
    p_day_key: getTodaySaoPaulo(),
    p_gift_id: giftId,
    p_idempotency_key: idempotencyKey,
  });
  if (error) throw error;
  const result = data as Omit<PlantGiftClaimResult, 'snapshot'>;
  const rewards = normalizePlantGiftRewards(result.rewards, result.reward);
  const account = await User.findById(userId);
  if (!account) throw Object.assign(new Error('Usuario nao encontrado.'), { status: 404 });
  const user = sanitizeUser(account);
  const leavesBalance = Number((account.cosmeticos as { moedas?: number } | undefined)?.moedas ?? 0);
  const goldenBalance = Number(account.gems ?? 0);
  const snapshot = await getMyPlantHome(userId);
  const leavesReward = rewards.filter((reward) => reward.type === 'leaves').reduce((total, reward) => total + reward.amount, 0);
  const goldenLeavesReward = rewards.filter((reward) => reward.type === 'golden_leaves').reduce((total, reward) => total + reward.amount, 0);
  const wallet_events = result.status === 'claimed' ? [
    ...(leavesReward > 0 ? [{ currency: 'leaves' as const, delta: leavesReward, balanceAfter: leavesBalance, source: 'myplant_gift' as const }] : []),
    ...(goldenLeavesReward > 0 ? [{ currency: 'golden_leaves' as const, delta: goldenLeavesReward, balanceAfter: goldenBalance, source: 'myplant_gift' as const }] : []),
  ] : [];
  return { ...result, rewards, snapshot, user, wallet_events };
}

export async function waterMyPlant(
  userId: string,
  amountMl: number,
  idempotencyKey: string,
  target?: PlantActiveTarget,
): Promise<PlantWaterResult> {
  if (![150, 200, 250, 300, 350, 500].includes(amountMl)) {
    throw Object.assign(new Error('Tamanho de copo inválido.'), { status: 400 });
  }

  const { data, error } = await getSupabase().rpc(target ? 'water_myplant_v2_atomic' : 'water_myplant_atomic', {
    p_user_id: userId,
    p_day_key: getTodaySaoPaulo(),
    p_amount_ml: amountMl,
    p_idempotency_key: idempotencyKey,
    ...activeRpcArgs(target),
  });
  if (error) throw error;
  const result = data as Omit<PlantWaterResult, 'snapshot'>;

  try {
    return { ...result, snapshot: await getMyPlantHome(userId) };
  } catch (snapshotError) {
    // The water RPC has committed. A failed read must not make the client roll back a real watering.
    console.error('[MyPlant] watering committed; snapshot refresh failed', snapshotError);
    return { ...result, sync_pending: true };
  }
}

export async function claimMyPlantPassive(
  userId: string,
  idempotencyKey: string,
  target?: PlantActiveTarget,
): Promise<PlantPassiveClaimResult & {
  user: ReturnType<typeof sanitizeUser>;
  wallet_event: { currency: 'leaves' | 'golden_leaves'; delta: number; balanceAfter: number; source: 'myplant_passive' }[];
}> {
  const { data, error } = await getSupabase().rpc(target ? 'claim_myplant_passive_v2_atomic' : 'claim_myplant_passive_atomic', {
    p_user_id: userId,
    p_day_key: getTodaySaoPaulo(),
    p_idempotency_key: idempotencyKey,
    ...activeRpcArgs(target),
  });
  if (error) throw error;
  const result = data as { status: 'claimed' | 'already_claimed'; leaves: number; golden_leaves?: number };
  const account = await User.findById(userId);
  if (!account) throw Object.assign(new Error('Usuário não encontrado.'), { status: 404 });
  const balanceAfter = Number((account.cosmeticos as { moedas?: number } | undefined)?.moedas ?? 0);
  const user = sanitizeUser(account);
  const leaves = Math.max(0, Number(result.leaves) || 0);
  const goldenLeaves = Math.max(0, Number(result.golden_leaves) || 0);
  const goldenBalance = Number(account.gems ?? 0);
  return {
    status: result.status,
    leaves,
    snapshot: await getMyPlantHome(userId),
    user,
    golden_leaves: goldenLeaves,
    wallet_event: result.status === 'claimed'
      ? [
        ...(leaves > 0 ? [{ currency: 'leaves' as const, delta: leaves, balanceAfter, source: 'myplant_passive' as const }] : []),
        ...(goldenLeaves > 0 ? [{ currency: 'golden_leaves' as const, delta: goldenLeaves, balanceAfter: goldenBalance, source: 'myplant_passive' as const }] : []),
      ]
      : [],
  };
}

export async function harvestMyPlantLeaves(
  userId: string,
  leafIds: string[],
  idempotencyKey: string,
  target?: PlantActiveTarget,
): Promise<PlantPassiveHarvestResult & {
  user: ReturnType<typeof sanitizeUser>;
  wallet_event: { currency: 'leaves' | 'golden_leaves'; delta: number; balanceAfter: number; source: 'myplant_passive' }[];
}> {
  const { data, error } = await getSupabase().rpc(target ? 'harvest_myplant_pending_leaves_v2_atomic' : 'harvest_myplant_pending_leaves_atomic', {
    p_user_id: userId,
    p_day_key: getTodaySaoPaulo(),
    p_leaf_ids: leafIds,
    p_idempotency_key: idempotencyKey,
    ...activeRpcArgs(target),
  });
  if (error) throw error;
  const result = data as Omit<PlantPassiveHarvestResult, 'snapshot'>;
  const [account, snapshot] = await Promise.all([User.findById(userId), getMyPlantHome(userId)]);
  if (!account) throw Object.assign(new Error('Usuário não encontrado.'), { status: 404 });
  const leaves = Math.max(0, Number(result.leaves) || 0);
  const goldenLeaves = Math.max(0, Number(result.golden_leaves) || 0);
  const balanceAfter = Number((account.cosmeticos as { moedas?: number } | undefined)?.moedas ?? 0);
  const goldenBalance = Number(account.gems ?? 0);
  return {
    ...result,
    claimed_leaf_ids: Array.isArray(result.claimed_leaf_ids) ? result.claimed_leaf_ids : [],
    leaves,
    golden_leaves: goldenLeaves,
    snapshot,
    user: sanitizeUser(account),
    wallet_event: result.status === 'claimed'
      ? [
        ...(leaves > 0 ? [{ currency: 'leaves' as const, delta: leaves, balanceAfter, source: 'myplant_passive' as const }] : []),
        ...(goldenLeaves > 0 ? [{ currency: 'golden_leaves' as const, delta: goldenLeaves, balanceAfter: goldenBalance, source: 'myplant_passive' as const }] : []),
      ]
      : [],
  };
}

export type MyPlantBoostAction = 'free' | 'butterfly';

export async function activateMyPlantBoost(userId: string, action: MyPlantBoostAction, idempotencyKey: string, target?: PlantActiveTarget) {
  const { data, error } = await getSupabase().rpc(target ? 'activate_myplant_boost_v2_atomic' : 'activate_myplant_boost_atomic', {
    p_user_id: userId,
    p_action: action,
    p_idempotency_key: idempotencyKey,
    ...activeRpcArgs(target),
  });
  if (error) throw error;
  return data as {
    status: 'activated' | 'already_active' | 'free_already_used' | 'butterfly_unavailable' | 'already_applied';
    active: boolean;
    boost_until: string | null;
    multiplier: number;
    free_used_today: boolean;
    rewarded_ads_used: number;
    rewarded_ads_remaining: number;
    butterfly_available: boolean;
    butterfly_next_check_at: string | null;
  };
}
