export const PLANT_WATER_DOSE_ML = 250;
export const DEFAULT_DAILY_WATER_GOAL_ML = 2_000;
export const DAILY_GROWTH_THRESHOLD = 0.8;
export const MAX_PLANT_GROWTH_DAY = 30;
export const PLANT_PASSIVE_CAP_LEAVES = 100;
export const PLANT_PASSIVE_RATE_PER_DAY = 100;

export const PLANT_STAGES = ['d0', 'd1', 'd2', 'd3', 'd4', 'd5', 'd6', 'd7'] as const;
export type PlantStage = (typeof PLANT_STAGES)[number];
export type PlantSpeciesKey = 'sprout_01';
export type PlantPotKey = 'default';
export type PlantExpression = 'idle' | 'happy' | 'sleep';
export type PlantGaze = 'left' | 'center' | 'right';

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
  day_key: string;
  water_ml: number;
  goal_ml: number;
  percent: number;
  growth_awarded: boolean;
}

export interface PlantPassiveState {
  accrued_leaves: number;
  cap: number;
  claimable: boolean;
  last_generation_at: string;
}

export interface PlantHomeSnapshot {
  plant_id: string;
  species: PlantSpeciesKey;
  pot: PlantPotKey;
  growth_day: number;
  stage: PlantStage;
  total_water_ml: number;
  planted_at: string;
  today: PlantTodayProgress;
  passive: PlantPassiveState;
}

export interface PlantWaterResult {
  status: 'watered' | 'already_applied';
  amount_ml: number;
  growth_advanced: boolean;
  snapshot: PlantHomeSnapshot;
}

export interface PlantPassiveClaimResult {
  status: 'claimed' | 'already_claimed';
  leaves: number;
  snapshot: PlantHomeSnapshot;
}

export function resolvePlantStage(growthDay: number): PlantStage {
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
