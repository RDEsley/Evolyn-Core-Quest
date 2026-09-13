import type { MealType, NutritionMealReminder, NutritionPreferences } from './types.js';

/** Slots padrão quando o perfil ainda não define `planned_meal_slots`. */
export const DEFAULT_PLANNED_MEAL_SLOTS: ReadonlyArray<MealType> = [
  'breakfast',
  'lunch',
  'snack',
  'dinner',
];

const SLOT_SET = new Set<MealType>([
  'breakfast',
  'lunch',
  'snack',
  'dinner',
  'supper',
  'other',
]);

export function isPlannedMealSlot(value: unknown): value is MealType {
  return typeof value === 'string' && SLOT_SET.has(value as MealType);
}

/**
 * Resolve os slots planejados do dia:
 * 1) `preferences.planned_meal_slots` explícitos
 * 2) lembretes de refeição habilitados (exceto custom)
 * 3) defaults café/almoço/lanche/jantar
 */
export function resolvePlannedMealSlots(
  preferences?: NutritionPreferences | null,
): MealType[] {
  const explicit = preferences?.planned_meal_slots;
  if (Array.isArray(explicit) && explicit.length > 0) {
    const seen = new Set<MealType>();
    const out: MealType[] = [];
    for (const raw of explicit) {
      if (!isPlannedMealSlot(raw) || seen.has(raw)) continue;
      seen.add(raw);
      out.push(raw);
    }
    if (out.length > 0) return out;
  }

  const reminders = preferences?.meal_reminders ?? [];
  const fromReminders = mealTypesFromEnabledReminders(reminders);
  if (fromReminders.length > 0) return fromReminders;

  return [...DEFAULT_PLANNED_MEAL_SLOTS];
}

export function mealTypesFromEnabledReminders(
  reminders: NutritionMealReminder[],
): MealType[] {
  const seen = new Set<MealType>();
  const out: MealType[] = [];
  for (const item of reminders) {
    if (!item.enabled) continue;
    if (item.meal_type === 'custom') continue;
    if (!isPlannedMealSlot(item.meal_type) || seen.has(item.meal_type)) continue;
    seen.add(item.meal_type);
    out.push(item.meal_type);
  }
  return out;
}

export const NUTRITION_MEAL_REWARD_LEAVES = 100;

export interface MealSlotProgress {
  meal_type: MealType;
  complete: boolean;
  log_count: number;
  skipped?: boolean;
}

function skippedSet(
  skippedMealTypes?: ReadonlySet<MealType> | readonly MealType[],
): ReadonlySet<MealType> {
  if (!skippedMealTypes) return new Set();
  if (skippedMealTypes instanceof Set) return skippedMealTypes;
  return new Set(skippedMealTypes);
}

export function buildMealSlotProgress(
  plannedSlots: MealType[],
  logsByMeal: Partial<Record<MealType, number>>,
  skippedMealTypes?: ReadonlySet<MealType> | readonly MealType[],
): MealSlotProgress[] {
  const skipped = skippedSet(skippedMealTypes);
  return plannedSlots.map((meal_type) => {
    const log_count = Math.max(0, Number(logsByMeal[meal_type] ?? 0));
    return {
      meal_type,
      log_count,
      complete: log_count >= 1,
      skipped: skipped.has(meal_type) ? true : undefined,
    };
  });
}

export function countCompletedMealSlots(slots: MealSlotProgress[]): number {
  return slots.filter((slot) => slot.complete).length;
}

export function countSkippedMealSlots(slots: MealSlotProgress[]): number {
  return slots.filter((slot) => slot.skipped).length;
}

export function isDailyMealProgressComplete(slots: MealSlotProgress[]): boolean {
  return slots.length > 0 && slots.every((slot) => slot.complete);
}
