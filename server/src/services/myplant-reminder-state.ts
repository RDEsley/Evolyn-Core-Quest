import type { PlantSettings, PlantTodayProgress } from '../../../shared/myplant.js';
import { getSupabase } from '../db.js';

/**
 * Estado mínimo do MyPlant para o lembrete de água, sem executar `myplant_home_atomic`
 * (que escreve e dispara ~10 leituras). Usado pelo dispatcher que roda a cada minuto.
 */
export async function getMyPlantReminderState(
  userId: string,
  dayKey: string,
): Promise<{ settings: PlantSettings; today: PlantTodayProgress } | null> {
  const db = getSupabase();
  const { data: row, error } = await db
    .from('user_plant_settings')
    .select('reminders_enabled, reminder_start, reminder_end, reminder_interval_minutes, cup_size_ml, daily_water_goal_ml')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw error;
  if (!row?.reminders_enabled) return null;

  const { data: care, error: careError } = await db
    .from('plant_account_care_days')
    .select('water_ml, goal_ml')
    .eq('user_id', userId)
    .eq('day_key', dayKey)
    .maybeSingle();
  if (careError) throw careError;

  const goal = Number(care?.goal_ml ?? row.daily_water_goal_ml) || 2_000;
  const water = Number(care?.water_ml) || 0;
  return {
    settings: {
      reminders_enabled: true,
      reminder_start: String(row.reminder_start).slice(0, 5),
      reminder_end: String(row.reminder_end).slice(0, 5),
      reminder_interval_minutes: Number(row.reminder_interval_minutes) || 180,
      cup_size_ml: Number(row.cup_size_ml) || 250,
      daily_water_goal_ml: Number(row.daily_water_goal_ml) || goal,
    } as PlantSettings,
    today: {
      day_key: dayKey,
      water_ml: water,
      goal_ml: goal,
      percent: Math.min(1, water / goal),
      growth_awarded: false,
    },
  };
}
