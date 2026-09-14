import { getSupabase } from '../db.js';
import { User, sanitizeUser } from '../domain/User.js';
import { recordValidDailyAction } from './active-day.js';
import { getTodaySaoPaulo } from '../../../shared/utils/timezone.js';
import {
  PLANT_WATER_DOSE_ML,
  resolvePlantStage,
  type PlantHomeSnapshot,
  type PlantPassiveClaimResult,
  type PlantWaterResult,
} from '../../../shared/myplant.js';

type RawPlantSnapshot = Omit<PlantHomeSnapshot, 'stage'>;

function normalizeSnapshot(raw: RawPlantSnapshot): PlantHomeSnapshot {
  return {
    ...raw,
    growth_day: Math.max(0, Math.min(30, Number(raw.growth_day) || 0)),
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
      cap: Math.max(1, Number(raw.passive.cap) || 100),
    },
  };
}

export async function getMyPlantHome(userId: string): Promise<PlantHomeSnapshot> {
  const { data, error } = await getSupabase().rpc('myplant_home_atomic', {
    p_user_id: userId,
    p_day_key: getTodaySaoPaulo(),
  });
  if (error) throw error;
  return normalizeSnapshot(data as RawPlantSnapshot);
}

export async function waterMyPlant(
  userId: string,
  amountMl: number,
  idempotencyKey: string,
): Promise<PlantWaterResult> {
  if (amountMl !== PLANT_WATER_DOSE_ML) {
    throw Object.assign(new Error(`A rega deve ter ${PLANT_WATER_DOSE_ML} ml.`), { status: 400 });
  }

  const { data, error } = await getSupabase().rpc('water_myplant_atomic', {
    p_user_id: userId,
    p_day_key: getTodaySaoPaulo(),
    p_amount_ml: amountMl,
    p_idempotency_key: idempotencyKey,
  });
  if (error) throw error;
  const result = data as Omit<PlantWaterResult, 'snapshot'>;

  // ActiveDays is independently idempotent; a retry repairs a crash between the two writes.
  await recordValidDailyAction(userId, 'myplant_watered');
  return { ...result, snapshot: await getMyPlantHome(userId) };
}

export async function claimMyPlantPassive(
  userId: string,
  idempotencyKey: string,
): Promise<PlantPassiveClaimResult & {
  user: ReturnType<typeof sanitizeUser>;
  wallet_event: { currency: 'leaves'; delta: number; balanceAfter: number; source: 'myplant_passive' } | null;
}> {
  const { data, error } = await getSupabase().rpc('claim_myplant_passive_atomic', {
    p_user_id: userId,
    p_day_key: getTodaySaoPaulo(),
    p_idempotency_key: idempotencyKey,
  });
  if (error) throw error;
  const result = data as { status: 'claimed' | 'already_claimed'; leaves: number };
  const account = await User.findById(userId);
  if (!account) throw Object.assign(new Error('Usuário não encontrado.'), { status: 404 });
  const balanceAfter = Number((account.cosmeticos as { moedas?: number } | undefined)?.moedas ?? 0);
  const user = sanitizeUser(account);
  const leaves = Math.max(0, Number(result.leaves) || 0);
  return {
    status: result.status,
    leaves,
    snapshot: await getMyPlantHome(userId),
    user,
    wallet_event:
      result.status === 'claimed' && leaves > 0
        ? {
            currency: 'leaves',
            delta: leaves,
            balanceAfter,
            source: 'myplant_passive',
          }
        : null,
  };
}
