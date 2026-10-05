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
    db.from('user_plants').select('display_name, plant_species(name, passive_leaves_per_day)').eq('id', raw.plant_id).eq('user_id', userId).maybeSingle(),
    db.from('user_plant_settings').select('*').eq('user_id', userId).maybeSingle(),
    db.from('plant_growth_rewards').select('reward_day, leaves, golden_leaves').order('reward_day'),
    db.from('plant_growth_reward_claims').select('reward_day, reward_snapshot').eq('user_plant_id', raw.plant_id),
    db.from('plant_gifts').select('id, gift_kind, source_kind, growth_reward_day, created_at')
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
  const claims = claimsResult.data;
  const claimByDay = new Map((claims ?? []).map((row) => [
    Number(row.reward_day),
    row.reward_snapshot as { status?: string } | null,
  ]));
  const growthDay = Number(raw.growth_day) || 0;
  const rewards: PlantGrowthReward[] = (rewardRows ?? []).map((row) => ({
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
  const [{ data: plants, error: plantError }, { data: pots, error: potError }] = await Promise.all([
    db.from('user_plants').select('id, display_name, growth_day, total_water_ml, equipped, planted_at, plant_species!inner(slug)').eq('user_id', userId).order('created_at'),
    db.from('user_plant_pots').select('equipped, plant_pots!inner(slug,name)').eq('user_id', userId),
  ]);
  if (plantError) throw plantError;
  if (potError) throw potError;
  const normalizedPlants = (plants ?? []).map((row) => {
    const species = Array.isArray(row.plant_species) ? row.plant_species[0] : row.plant_species;
    const growthDay = Number(row.growth_day) || 0;
    return {
      id: String(row.id), species: String(species?.slug ?? 'sprout_01') as 'sprout_01',
      name: String(row.display_name || 'Broto Evolyn'), growth_day: growthDay,
      stage: resolvePlantStage(growthDay), equipped: row.equipped === true,
      planted_at: String(row.planted_at), total_water_ml: Number(row.total_water_ml) || 0,
    };
  });
  const equipped = normalizedPlants.find((plant) => plant.equipped) ?? normalizedPlants[0];
  const unlockedSkins = new Set(account.cosmeticos.desbloqueados);
  const appearance = {
    tree_skin_id: home.settings.tree_skin_id,
    ground_skin_id: home.settings.ground_skin_id,
    leaf_skin_id: home.settings.leaf_skin_id,
  };
  return {
    plants: normalizedPlants,
    pots: (pots ?? []).map((row) => {
      const pot = Array.isArray(row.plant_pots) ? row.plant_pots[0] : row.plant_pots;
      return { key: String(pot?.slug ?? 'default') as 'default', name: String(pot?.name ?? 'Vaso natural'), equipped: row.equipped === true };
    }),
    skins: MYPLANT_SKIN_COSMETICS.map((item) => {
      const slot = item.myplant_slot!;
      const equippedId = slot === 'tree'
        ? appearance.tree_skin_id
        : slot === 'ground' ? appearance.ground_skin_id : appearance.leaf_skin_id;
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
): Promise<PlantRewardClaimResult & {
  user: ReturnType<typeof sanitizeUser>;
  wallet_events: Array<{ currency: 'leaves' | 'golden_leaves'; delta: number; balanceAfter: number; source: 'reward' }>;
}> {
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
): Promise<PlantWaterResult> {
  if (![150, 200, 250, 300, 350, 500].includes(amountMl)) {
    throw Object.assign(new Error('Tamanho de copo inválido.'), { status: 400 });
  }

  const { data, error } = await getSupabase().rpc('water_myplant_atomic', {
    p_user_id: userId,
    p_day_key: getTodaySaoPaulo(),
    p_amount_ml: amountMl,
    p_idempotency_key: idempotencyKey,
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
): Promise<PlantPassiveClaimResult & {
  user: ReturnType<typeof sanitizeUser>;
  wallet_event: { currency: 'leaves' | 'golden_leaves'; delta: number; balanceAfter: number; source: 'myplant_passive' }[];
}> {
  const { data, error } = await getSupabase().rpc('claim_myplant_passive_atomic', {
    p_user_id: userId,
    p_day_key: getTodaySaoPaulo(),
    p_idempotency_key: idempotencyKey,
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
): Promise<PlantPassiveHarvestResult & {
  user: ReturnType<typeof sanitizeUser>;
  wallet_event: { currency: 'leaves' | 'golden_leaves'; delta: number; balanceAfter: number; source: 'myplant_passive' }[];
}> {
  const { data, error } = await getSupabase().rpc('harvest_myplant_pending_leaves_atomic', {
    p_user_id: userId,
    p_day_key: getTodaySaoPaulo(),
    p_leaf_ids: leafIds,
    p_idempotency_key: idempotencyKey,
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

export async function activateMyPlantBoost(userId: string, action: MyPlantBoostAction, idempotencyKey: string) {
  const { data, error } = await getSupabase().rpc('activate_myplant_boost_atomic', {
    p_user_id: userId,
    p_action: action,
    p_idempotency_key: idempotencyKey,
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
