export const PLANT_WATER_DOSE_ML = 250;
export const DEFAULT_DAILY_WATER_GOAL_ML = 2_000;
export const DAILY_GROWTH_THRESHOLD = 0.8;
export const MAX_PLANT_GROWTH_DAY = 30;
export const PLANT_PASSIVE_CAP_LEAVES = 100;
export const DEFAULT_CUSTOM_PLANT_PHRASE_CAPACITY = 5;
export const MAX_CUSTOM_PLANT_PHRASES = 15;
export const MAX_CUSTOM_PLANT_PHRASE_LENGTH = 56;
export const DEFAULT_MYPLANT_APPEARANCE = {
  tree_skin_id: 'myplant_tree_classic',
  ground_skin_id: 'myplant_ground_meadow',
  leaf_skin_id: 'myplant_leaves_verdant',
} as const;
export const DEFAULT_MYPLANT_PHRASES = [
  'Vamos crescer juntos 🌱',
  'Mais um pouquinho de água?',
  'Hoje está um belo dia.',
  'Continue assim!',
] as const;
export const PLANT_PASSIVE_RATE_PER_DAY = 100;
export const MYPLANT_FREE_BOOST_MULTIPLIER = 2;
export const MYPLANT_FREE_BOOST_SECONDS = 15 * 60;
export const MYPLANT_REWARDED_BOOST_MULTIPLIER = 3;
export const MYPLANT_REWARDED_BOOST_SECONDS = 5 * 60;
export const MYPLANT_REWARDED_BOOST_DAILY_LIMIT = 3;
export const MYPLANT_WATER_GOAL_MIN_ML = 250;
export const MYPLANT_WATER_GOAL_MAX_ML = 10_000;
export const MYPLANT_WATER_GOAL_FALLBACK_ML = 2_000;

export type PlantWaterGoalMode = 'standard' | 'custom' | 'recommended';

export function resolveRecommendedWaterGoalMl(input: {
  idade?: number | null;
  altura_cm?: number | null;
  peso_kg?: number | null;
}): { amountMl: number; personalized: boolean } {
  const age = Number(input.idade);
  const height = Number(input.altura_cm);
  const weight = Number(input.peso_kg);
  const complete =
    Number.isFinite(age) && age >= 14 && age <= 100 &&
    Number.isFinite(height) && height >= 120 && height <= 230 &&
    Number.isFinite(weight) && weight >= 30 && weight <= 300;
  if (!complete) return { amountMl: MYPLANT_WATER_GOAL_FALLBACK_ML, personalized: false };

  const millilitersPerKg = age >= 66 ? 25 : age >= 56 ? 30 : 35;
  const estimated = Math.round((weight * millilitersPerKg) / 50) * 50;
  return {
    amountMl: Math.min(5_000, Math.max(1_500, estimated)),
    personalized: true,
  };
}

export const PLANT_STAGES = ['d0', 'd1', 'd2', 'd3', 'd4', 'd5', 'd6', 'd7'] as const;
export type PlantStage = (typeof PLANT_STAGES)[number];
export type PlantSpeciesKey = import('./myplant-catalog.js').GardenSpeciesKey;
export type PlantPotKey = 'default';
export type PlantExpression =
  | 'idle'
  | 'happy'
  | 'sleep'
  | 'watering'
  | 'complete_today'
  | 'waiting'
  | 'growth_surprise';
export type PlantGaze = 'left' | 'center' | 'right';
export type GardenTime = 'morning' | 'day' | 'sunset' | 'night';

export interface PlantFaceLayout {
  xPct: number;
  yPct: number;
  scale: number;
  eyeGap: number;
}

export interface PlantStageVisualConfig {
  scale: number;
  xPct: number;
  yPct: number;
  showFace: boolean;
  face?: PlantFaceLayout;
}

export interface PlantTodayProgress {
  care_plant_id?: string | null;
  care_plant_name?: string | null;
  care_completed?: boolean;
  day_key: string;
  water_ml: number;
  goal_ml: number;
  percent: number;
  growth_awarded: boolean;
}

export interface PlantPassiveState {
  accrued_leaves: number;
  accrued_golden_leaves: number;
  accrued_total: number;
  pending_leaves: PlantPendingLeaf[];
  cap: number;
  claimable: boolean;
  last_generation_at: string;
}

export interface PlantPendingLeaf {
  id: string;
  tone: 'common' | 'golden';
  created_at: string;
}

export interface PlantBoostState {
  active: boolean;
  boost_until: string | null;
  multiplier: number;
  free_used_today: boolean;
  rewarded_ads_used: number;
  rewarded_ads_remaining: number;
  rewarded_ads_available: boolean;
  butterfly_available: boolean;
  butterfly_next_check_at: string | null;
  golden_bonus_pp: number;
}

export interface PlantHomeSnapshot {
  active_revision?: number;
  active_seconds?: number;
  server_now?: string;
  can_switch?: boolean;
  collection_enabled?: boolean;
  plant_id: string;
  species: PlantSpeciesKey;
  pot: PlantPotKey;
  growth_day: number;
  stage: PlantStage;
  total_water_ml: number;
  planted_at: string;
  today: PlantTodayProgress;
  passive: PlantPassiveState;
  /** Taxa de geração de folhas no jardim, confirmada pelo catálogo da espécie. */
  production?: PlantProductionStats;
  boost: PlantBoostState;
  display_name: string;
  level: PlantLevel;
  settings: PlantSettings;
  rewards: PlantGrowthReward[];
  pending_gifts: PlantPendingGift[];
  collected?: {
    leaves: number;
    golden_leaves: number;
    gifts: number;
  };
}

export interface PlantProductionStats {
  species_name: string;
  base_leaves_per_day: number;
}

export type PlantLevelLabel =
  | 'Nível 1'
  | 'Nível 2'
  | 'Nível 3'
  | 'Nível 4'
  | 'Fase Adulta';

export interface PlantLevel {
  level: 1 | 2 | 3 | 4 | 5;
  label: PlantLevelLabel;
}

export interface PlantSettings {
  theme_id?: string;
  reminders_enabled: boolean;
  reminder_start: string;
  reminder_end: string;
  reminder_interval_minutes: number;
  cup_size_ml: number;
  daily_water_goal_ml: number;
  water_goal_mode: PlantWaterGoalMode;
  custom_phrase_capacity: number;
  tree_skin_id: string;
  ground_skin_id: string;
  leaf_skin_id: string;
  custom_phrases: string[];
}

export interface PlantPhraseSlotPrice {
  slot: number;
  currency: 'leaves' | 'golden_leaves';
  amount: number;
}

export interface PlantPhraseSlotCatalog {
  capacity: number;
  max_capacity: number;
  prices: PlantPhraseSlotPrice[];
}

export type PlantSkinSlot = 'tree' | 'ground' | 'leaves' | 'theme';

export interface PlantAppearance {
  theme_id?: string;
  tree_skin_id: string;
  ground_skin_id: string;
  leaf_skin_id: string;
}

export interface PlantSkinCollectionItem {
  id: string;
  slot: PlantSkinSlot;
  name: string;
  description: string;
  rarity: 'comum' | 'raro' | 'epico' | 'lendario' | 'mitico' | 'secreto';
  unlock_label: string;
  unlocked: boolean;
  equipped: boolean;
}

export function normalizePlantPhrases(raw: unknown): string[] {
  if (!Array.isArray(raw) || raw.length > MAX_CUSTOM_PLANT_PHRASES) {
    throw new Error(`Escolha até ${MAX_CUSTOM_PLANT_PHRASES} frases.`);
  }

  const phrases: string[] = [];
  const seen = new Set<string>();
  for (const value of raw) {
    if (typeof value !== 'string') throw new Error('Cada fala precisa ser um texto.');
    const phrase = value.replace(/[\u0000-\u001f\u007f]/gu, ' ').replace(/\s+/gu, ' ').trim();
    const length = Array.from(phrase).length;
    if (length < 2 || length > MAX_CUSTOM_PLANT_PHRASE_LENGTH) {
      throw new Error(`Cada fala deve ter de 2 a ${MAX_CUSTOM_PLANT_PHRASE_LENGTH} caracteres.`);
    }
    const normalized = phrase.toLocaleLowerCase('pt-BR');
    if (seen.has(normalized)) continue;
    seen.add(normalized);
    phrases.push(phrase);
  }
  return phrases;
}

export interface PlantGrowthReward {
  day: number;
  leaves: number;
  golden_leaves: number;
  status: 'claimed' | 'claimable' | 'locked' | 'gift_pending';
}

export function isPlantGrowthGiftMilestone(day: number): boolean {
  return day === 10 || day === 20 || day === 30;
}

export type PlantGiftKind = 'evolution' | 'watering' | 'mega';

export interface PlantPendingGift {
  ground_slot?: number | null;
  ground_layout_version?: number;
  id: string;
  kind: PlantGiftKind;
  source: 'growth' | 'watering';
  reward_day: number | null;
  created_at: string;
}

export interface PlantCollectionSnapshot {
  snapshot?: PlantHomeSnapshot;
  pending_gifts?: Array<PlantPendingGift & { plant_id: string; plant_name: string }>;
  plants: Array<{
    active_seconds?: number;
    rarity?: import('./types/index.js').CosmeticRarity;
    leaves_per_day?: number;
    id: string;
    species: PlantSpeciesKey;
    name: string;
    growth_day: number;
    stage: PlantStage;
    equipped: boolean;
    planted_at: string;
    total_water_ml: number;
  }>;
  pots: Array<{ key: PlantPotKey; name: string; equipped: boolean }>;
  skins: PlantSkinCollectionItem[];
  appearance: PlantAppearance;
  stats: { total_water_ml: number; days_grown: number; planted_at: string };
}

export interface PlantRewardClaimResult {
  status: 'claimed' | 'created' | 'already_created' | 'already_claimed';
  reward: PlantGrowthReward;
  gift: PlantPendingGift | null;
  snapshot: PlantHomeSnapshot;
}

export type PlantGiftReward =
  | { type: 'plant_species' | 'plant_cosmetic'; item_id: string; amount: number; label: string; rarity?: import('./types/index.js').CosmeticRarity; plant_id?: string }
  | { type: 'leaves'; amount: number; label?: string; compensated?: boolean }
  | { type: 'golden_leaves'; amount: number }
  | { type: 'xp'; amount: number }
  | { type: 'item'; item_id: string; amount: number; label?: string };

/** Normalize only authoritative receipt values while reading legacy gift receipts. */
export function normalizePlantGiftRewards(
  rawRewards: unknown,
  legacyReward?: { leaves?: unknown; golden_leaves?: unknown } | null,
): PlantGiftReward[] {
  const safeAmount = (value: unknown) => {
    const amount = Number(value);
    return Number.isFinite(amount) ? Math.max(0, Math.floor(amount)) : 0;
  };
  const rewards: PlantGiftReward[] = [];
  if (Array.isArray(rawRewards)) {
    for (const value of rawRewards) {
      if (!value || typeof value !== 'object') continue;
      const reward = value as Record<string, unknown>;
      const amount = safeAmount(reward.amount);
      if (amount <= 0) continue;
      if (reward.type === 'leaves' || reward.type === 'golden_leaves' || reward.type === 'xp') {
        rewards.push({ type: reward.type, amount, ...(reward.type === 'leaves' && reward.compensated === true ? { compensated: true, ...(typeof reward.label === 'string' ? { label: reward.label } : {}) } : {}) });
      } else if (reward.type === 'item' && typeof reward.item_id === 'string' && reward.item_id.trim()) {
        rewards.push({
          type: 'item',
          item_id: reward.item_id.trim(),
          amount,
          ...(typeof reward.label === 'string' && reward.label.trim() ? { label: reward.label.trim() } : {}),
        });
      } else if ((reward.type === 'plant_species' || reward.type === 'plant_cosmetic') && typeof reward.item_id === 'string') {
        rewards.push({ type: reward.type, item_id: reward.item_id, amount,
          label: typeof reward.label === 'string' ? reward.label : reward.item_id,
          ...(typeof reward.plant_id === 'string' ? { plant_id: reward.plant_id } : {}),
          ...(['comum', 'raro', 'epico', 'lendario', 'mitico', 'secreto'].includes(String(reward.rarity)) ? { rarity: reward.rarity as import('./types/index.js').CosmeticRarity } : {}),
        });
      }
    }
  }
  if (rewards.length > 0) return rewards;
  return [
    ...(safeAmount(legacyReward?.leaves) > 0 ? [{ type: 'leaves' as const, amount: safeAmount(legacyReward?.leaves) }] : []),
    ...(safeAmount(legacyReward?.golden_leaves) > 0 ? [{ type: 'golden_leaves' as const, amount: safeAmount(legacyReward?.golden_leaves) }] : []),
  ];
}

export interface PlantGiftClaimResult {
  status: 'claimed' | 'already_claimed';
  gift: PlantPendingGift;
  reward: { leaves: number; golden_leaves: number };
  rewards?: PlantGiftReward[];
  snapshot: PlantHomeSnapshot;
}

export interface PlantWaterResult {
  status: 'watered' | 'already_applied';
  amount_ml: number;
  growth_advanced: boolean;
  gift_created?: boolean;
  /** Missing only when watering committed but the follow-up snapshot read failed. */
  snapshot?: PlantHomeSnapshot;
  sync_pending?: boolean;
}

export interface PlantPassiveClaimResult {
  status: 'claimed' | 'already_claimed';
  leaves: number;
  golden_leaves: number;
  claimed_leaf_ids?: string[];
  snapshot: PlantHomeSnapshot;
}

export interface PlantPassiveHarvestResult extends PlantPassiveClaimResult {
  claimed_leaf_ids: string[];
}

export function resolvePlantStage(growthDay: number): PlantStage {
  // D0-D7 selects illustration assets; it is independent of macro progression levels.
  const day = Math.max(0, Math.floor(Number.isFinite(growthDay) ? growthDay : 0));
  if (day === 0) return 'd0';
  if (day === 1) return 'd1';
  if (day === 2) return 'd2';
  if (day === 3) return 'd3';
  if (day <= 9) return 'd4';
  if (day <= 19) return 'd5';
  if (day <= 29) return 'd6';
  return 'd7';
}

export function resolvePlantLevel(growthDay: number): PlantLevel {
  // Macro milestones intentionally use different boundaries from the visual stages.
  const day = Math.max(0, Math.min(MAX_PLANT_GROWTH_DAY, Math.floor(growthDay || 0)));
  if (day <= 3) return { level: 1, label: 'Nível 1' };
  if (day <= 10) return { level: 2, label: 'Nível 2' };
  if (day <= 20) return { level: 3, label: 'Nível 3' };
  if (day <= 29) return { level: 4, label: 'Nível 4' };
  return { level: 5, label: 'Fase Adulta' };
}

export function resolveGardenTime(now = new Date(), timeZone = 'America/Sao_Paulo'): GardenTime {
  const hour = Number(new Intl.DateTimeFormat('en-US', {
    timeZone, hour: '2-digit', hour12: false,
  }).format(now));
  if (hour >= 5 && hour < 11) return 'morning';
  if (hour >= 11 && hour < 17) return 'day';
  if (hour >= 17 && hour < 19) return 'sunset';
  return 'night';
}

export function calculatePassiveLeaves(
  accruedLeaves: number,
  elapsedSeconds: number,
  ratePerDay = PLANT_PASSIVE_RATE_PER_DAY,
  cap = PLANT_PASSIVE_CAP_LEAVES,
): number {
  const accrued = Math.max(0, Number.isFinite(accruedLeaves) ? accruedLeaves : 0);
  const elapsed = Math.max(0, Number.isFinite(elapsedSeconds) ? elapsedSeconds : 0);
  const rate = Math.max(0, Number.isFinite(ratePerDay) ? ratePerDay : 0);
  return Math.min(cap, accrued + (elapsed / 86_400) * rate);
}

/** Meta diária de hidratação completa (100%). Independente de growth_awarded (~80%). */
export function isPlantDailyWaterComplete(
  today: Pick<PlantTodayProgress, 'water_ml' | 'goal_ml' | 'percent'>,
): boolean {
  const goal = Math.max(0, Number(today.goal_ml) || 0);
  const water = Math.max(0, Number(today.water_ml) || 0);
  if (goal > 0 && water >= goal) return true;
  return Number(today.percent) >= 1;
}

/** Percentual visual da meta — nunca passa de 100. */
export function plantWaterDisplayPercent(
  today: Pick<PlantTodayProgress, 'water_ml' | 'goal_ml' | 'percent'>,
): number {
  const goal = Math.max(0, Number(today.goal_ml) || 0);
  const water = Math.max(0, Number(today.water_ml) || 0);
  if (goal > 0) return Math.min(100, Math.round((water / goal) * 100));
  return Math.min(100, Math.round(Math.max(0, Number(today.percent) || 0) * 100));
}

/**
 * Idade cronológica da planta em dias civis America/Sao_Paulo.
 * Dia do plantio = 1 (não confundir com growth_day).
 */
export function resolvePlantAgeDays(plantedAt: string, now = new Date()): number {
  const plantedMs = Date.parse(plantedAt);
  if (!Number.isFinite(plantedMs)) return 1;
  const plantedKey = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(plantedMs));
  const todayKey = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
  const [py, pm, pd] = plantedKey.split('-').map(Number);
  const [ty, tm, td] = todayKey.split('-').map(Number);
  const plantedUtc = Date.UTC(py, pm - 1, pd);
  const todayUtc = Date.UTC(ty, tm - 1, td);
  const diffDays = Math.floor((todayUtc - plantedUtc) / 86_400_000);
  return Math.max(1, diffDays + 1);
}

export function formatPlantAgeLabel(ageDays: number): string {
  const days = Math.max(1, Math.floor(ageDays || 1));
  return days === 1 ? '1 dia de vida' : `${days} dias de vida`;
}
