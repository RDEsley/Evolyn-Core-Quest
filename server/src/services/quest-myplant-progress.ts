import { getSupabase } from '../db.js';

export interface MyPlantQuestProgress {
  hasMyPlant: boolean;
  wateredToday: boolean;
}

const NO_PLANT_PROGRESS: MyPlantQuestProgress = {
  hasMyPlant: false,
  wateredToday: false,
};

/** Reads only persisted state written by the transactional MyPlant watering RPC. */
export async function readMyPlantQuestProgress(
  userId: string,
  dayKey: string,
): Promise<MyPlantQuestProgress> {
  const db = getSupabase();
  const { data: plant, error: plantError } = await db
    .from('user_plants')
    .select('id')
    .eq('user_id', userId)
    .eq('equipped', true)
    .maybeSingle();

  if (plantError) throw plantError;
  if (typeof plant?.id !== 'string') return NO_PLANT_PROGRESS;

  const { data: daily, error: dailyError } = await db
    .from('plant_account_care_days')
    .select('water_ml')
    .eq('user_id', userId)
    .eq('day_key', dayKey)
    .maybeSingle();

  if (dailyError) throw dailyError;
  return {
    hasMyPlant: true,
    wateredToday: Number(daily?.water_ml) > 0,
  };
}
