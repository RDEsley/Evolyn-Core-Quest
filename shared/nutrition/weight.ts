import type { NutritionWeightReminder, WeightLogRecord } from './types.js';

export const DEFAULT_WEIGHT_REMINDER: NutritionWeightReminder = {
  cadence: 'off',
  time: '08:00',
  weekdays: [1],
  day_of_month: 1,
};

const CADENCES = new Set(['off', 'daily', 'weekly', 'monthly', 'custom']);

export function normalizeWeightReminder(value: unknown): NutritionWeightReminder {
  const raw = value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
  const cadence = CADENCES.has(String(raw.cadence))
    ? (String(raw.cadence) as NutritionWeightReminder['cadence'])
    : DEFAULT_WEIGHT_REMINDER.cadence;
  const time =
    typeof raw.time === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(raw.time)
      ? raw.time
      : DEFAULT_WEIGHT_REMINDER.time;
  const weekdays = Array.isArray(raw.weekdays)
    ? [...new Set(raw.weekdays.map(Number).filter((day) => Number.isInteger(day) && day >= 0 && day <= 6))].sort()
    : DEFAULT_WEIGHT_REMINDER.weekdays;
  const numericDay = Number(raw.day_of_month);
  return {
    cadence,
    time,
    weekdays: weekdays.length > 0 ? weekdays : DEFAULT_WEIGHT_REMINDER.weekdays,
    day_of_month: Number.isInteger(numericDay) ? Math.min(31, Math.max(1, numericDay)) : 1,
  };
}

export function mergeWeightLog(logs: WeightLogRecord[], saved: WeightLogRecord): WeightLogRecord[] {
  return [...logs.filter((item) => item.day_key !== saved.day_key), saved].sort((a, b) =>
    a.day_key.localeCompare(b.day_key),
  );
}

export interface WeightPeriodSummary {
  first: number;
  current: number;
  delta: number;
  min: number;
  max: number;
  trend: 'up' | 'down' | 'stable';
}

export function summarizeWeightLogs(logs: WeightLogRecord[]): WeightPeriodSummary | null {
  if (logs.length === 0) return null;
  const ordered = [...logs].sort((a, b) => a.day_key.localeCompare(b.day_key));
  const values = ordered.map((entry) => entry.weight_kg);
  const first = values[0]!;
  const current = values[values.length - 1]!;
  const delta = Math.round((current - first) * 10) / 10;
  return {
    first,
    current,
    delta,
    min: Math.min(...values),
    max: Math.max(...values),
    trend: Math.abs(delta) < 0.1 ? 'stable' : delta > 0 ? 'up' : 'down',
  };
}
