import { getSupabase } from '../db.js';
import { User, sanitizeUser } from '../domain/User.js';
import { getTodaySaoPaulo } from '../../../shared/utils/timezone.js';
import {
  DEFAULT_MYPLANT_APPEARANCE,
  normalizePlantPhrases,
  resolvePlantLevel,
  resolvePlantStage,
  type PlantCollectionSnapshot,
  type PlantGrowthReward,
  type PlantHomeSnapshot,
  type PlantPassiveClaimResult,
  type PlantRewardClaimResult,
  type PlantSettings,
  type PlantWaterGoalMode,
  type PlantWaterResult,
} from '../../../shared/myplant.js';
import { COSMETIC_BY_ID, MYPLANT_SKIN_COSMETICS } from '../../../shared/cosmetics.js';
import { buildUnlockLabel, syncShopUnlocks } from './shop.js';

type RawPlantSnapshot = Omit<PlantHomeSnapshot, 'stage' | 'display_name' | 'level' | 'settings' | 'rewards'>;

const DEFAULT_SETTINGS: PlantSettings = {
  reminders_enabled: false,
  reminder_start: '08:00',
  reminder_end: '20:00',
  reminder_interval_minutes: 180,
  cup_size_ml: 250,
  daily_water_goal_ml: 2_000,
  water_goal_mode: 'standard',
  ...DEFAULT_MYPLANT_APPEARANCE,
  custom_phrases: [],
};

function normalizeSettings(raw: Partial<PlantSettings> | null | undefined): PlantSettings {
  const customPhrases = (() => {
    try {
      return normalizePlantPhrases(raw?.custom_phrases ?? []);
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
    tree_skin_id: String(raw?.tree_skin_id ?? DEFAULT_MYPLANT_APPEARANCE.tree_skin_id),
    ground_skin_id: String(raw?.ground_skin_id ?? DEFAULT_MYPLANT_APPEARANCE.ground_skin_id),
    leaf_skin_id: String(raw?.leaf_skin_id ?? DEFAULT_MYPLANT_APPEARANCE.leaf_skin_id),
    custom_phrases: customPhrases,
  };
}

function normalizeSnapshot(
  raw: RawPlantSnapshot,
  extras: { displayName?: string; settings?: Partial<PlantSettings>; rewards?: PlantGrowthReward[] } = {},
): PlantHomeSnapshot {
  const growthDay = Math.max(0, Math.min(30, Number(raw.growth_day) || 0));
  return {
    ...raw,
    growth_day: growthDay,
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
      cap: Math.max(1, Number(raw.passive.cap) || 100),
    },
    boost: {
      active: raw.boost?.active === true,
      boost_until: typeof raw.boost?.boost_until === 'string' ? raw.boost.boost_until : null,
      multiplier: raw.boost?.active === true ? 3 : 1,
      free_used_today: raw.boost?.free_used_today === true,
      rewarded_ads_used: Math.max(0, Math.min(3, Number(raw.boost?.rewarded_ads_used) || 0)),
      rewarded_ads_remaining: Math.max(0, Math.min(3, Number(raw.boost?.rewarded_ads_remaining) || 0)),
      rewarded_ads_available: raw.boost?.rewarded_ads_available === true,
      butterfly_available: raw.boost?.butterfly_available === true,
      butterfly_next_check_at: typeof raw.boost?.butterfly_next_check_at === 'string' ? raw.boost.butterfly_next_check_at : null,
      golden_bonus_pp: raw.boost?.active === true ? 2 : 0,
    },
    display_name: extras.displayName?.trim() || 'Broto Evolyn',
    level: resolvePlantLevel(growthDay),
    settings: normalizeSettings(extras.settings),
    rewards: extras.rewards ?? [],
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
  const [plantResult, settingsResult, rewardsResult, claimsResult] = await Promise.all([
    db.from('user_plants').select('display_name').eq('id', raw.plant_id).eq('user_id', userId).maybeSingle(),
    db.from('user_plant_settings').select('*').eq('user_id', userId).maybeSingle(),
    db.from('plant_growth_rewards').select('reward_day, leaves, golden_leaves').order('reward_day'),
    db.from('plant_growth_reward_claims').select('reward_day').eq('user_plant_id', raw.plant_id),
  ]);
  for (const result of [plantResult, settingsResult, rewardsResult, claimsResult]) {
    if (result.error) throw result.error;
  }
  const plant = plantResult.data;
  const settings = settingsResult.data;
  const rewardRows = rewardsResult.data;
  const claims = claimsResult.data;
  const claimed = new Set((claims ?? []).map((row) => Number(row.reward_day)));
  const growthDay = Number(raw.growth_day) || 0;
  const rewards: PlantGrowthReward[] = (rewardRows ?? []).map((row) => ({
    day: Number(row.reward_day),
    leaves: Number(row.leaves) || 0,
    golden_leaves: Number(row.golden_leaves) || 0,
    status: claimed.has(Number(row.reward_day))
      ? 'claimed'
      : Number(row.reward_day) <= growthDay ? 'claimable' : 'locked',
  }));
  return normalizeSnapshot(raw, {
    displayName: typeof plant?.display_name === 'string' ? plant.display_name : undefined,
    settings: (settings as Partial<PlantSettings> | null) ?? undefined,
    rewards,
  });
}

export async function getMyPlantSettings(userId: string): Promise<PlantSettings> {
  await getMyPlantHome(userId);
  const { data, error } = await getSupabase().from('user_plant_settings').select('*').eq('user_id', userId).single();
  if (error) throw error;
  return normalizeSettings(data as Partial<PlantSettings>);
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
  if (input.custom_phrases !== undefined) {
    try {
      patch.custom_phrases = normalizePlantPhrases(input.custom_phrases);
    } catch (error) {
      throw Object.assign(error instanceof Error ? error : new Error('Falas inválidas.'), { status: 400 });
    }
  }
  await getMyPlantHome(userId);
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
  const { data, error } = await getSupabase().rpc('claim_myplant_growth_reward_atomic', {
    p_user_id: userId,
    p_day_key: getTodaySaoPaulo(),
    p_reward_day: rewardDay,
    p_idempotency_key: idempotencyKey,
  });
  if (error) throw error;
  const result = data as { status: 'claimed' | 'already_claimed'; reward: { day: number; leaves: number; golden_leaves: number } };
  const account = await User.findById(userId);
  if (!account) throw Object.assign(new Error('Usuario nao encontrado.'), { status: 404 });
  const user = sanitizeUser(account);
  const leavesBalance = Number((account.cosmeticos as { moedas?: number } | undefined)?.moedas ?? 0);
  const goldenBalance = Number(account.gems ?? 0);
  const isNew = result.status === 'claimed';
  return {
    status: result.status,
    reward: { ...result.reward, status: 'claimed' },
    snapshot: await getMyPlantHome(userId),
    user,
    wallet_events: isNew ? [
      ...(result.reward.leaves > 0 ? [{ currency: 'leaves' as const, delta: result.reward.leaves, balanceAfter: leavesBalance, source: 'reward' as const }] : []),
      ...(result.reward.golden_leaves > 0 ? [{ currency: 'golden_leaves' as const, delta: result.reward.golden_leaves, balanceAfter: goldenBalance, source: 'reward' as const }] : []),
    ] : [],
  };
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
