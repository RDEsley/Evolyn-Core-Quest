import { getNutritionDay, getNutritionProfile, getWeightLogs } from '@/lib/api/nutrition';
import { getMyPlantHome } from '@/lib/api/plant';
import type { MealType, NutritionMealReminder, NutritionWeightReminder } from '@shared/nutrition';
import type { PlantHomeSnapshot } from '@shared/myplant';
import { getTodaySaoPaulo } from '@shared/utils/timezone';

export interface ReminderSources {
  hasNutritionProfile: boolean;
  mealReminders: NutritionMealReminder[];
  weightReminder?: NutritionWeightReminder;
  latestWeightDay: string | null;
  skippedMeals: MealType[];
  plant: PlantHomeSnapshot | null;
}

type Source = 'profile' | 'weight' | 'day' | 'plant';
const sources: Source[] = ['profile', 'weight', 'day', 'plant'];
const TTL = 60_000;
const events: Record<string, Source[]> = {
  'evolyn:nutrition-weight-updated': ['weight'],
  'evolyn:nutrition-reminders-updated': ['profile'],
  'evolyn:nutrition-meal-states-updated': ['day'],
  'evolyn:myplant-reminders-updated': ['plant'],
};
const empty: ReminderSources = {
  hasNutritionProfile: false, mealReminders: [], latestWeightDay: null, skippedMeals: [], plant: null,
};

// One account in memory, never persisted. Both the scheduler and the editor subscribe.
export function createReminderSourceStore() {
  let state = { snapshot: empty, loading: true, error: false };
  let dayKey = getTodaySaoPaulo();
  let disposed = false;
  const listeners = new Set<() => void>();
  const freshness = new Map<Source, number>();
  const settled = new Set<Source>();
  const failures = new Set<Source>();
  const versions = new Map<Source, number>();
  const pending = new Map<Source, Promise<void>>();
  let detach: (() => void) | undefined;
  const emit = () => listeners.forEach((listener) => listener());

  async function read(source: Source): Promise<Partial<ReminderSources>> {
    if (source === 'profile') {
      const profile = await getNutritionProfile();
      return { hasNutritionProfile: Boolean(profile), mealReminders: profile?.preferences.meal_reminders ?? [], weightReminder: profile?.preferences.weight_reminder };
    }
    if (source === 'weight') return { latestWeightDay: (await getWeightLogs(7)).latest?.day_key ?? null };
    if (source === 'day') return { skippedMeals: (await getNutritionDay(dayKey)).skipped_meals ?? [] };
    return { plant: await getMyPlantHome() };
  }

  const load = (source: Source): Promise<void> => {
    if (disposed) return Promise.resolve();
    const existing = pending.get(source);
    if (existing) return existing;
    if (Date.now() - (freshness.get(source) ?? -Infinity) < TTL) return Promise.resolve();
    const version = versions.get(source) ?? 0;
    const request = read(source).then((patch) => {
      if (disposed || version !== (versions.get(source) ?? 0)) return;
      state = { ...state, snapshot: { ...state.snapshot, ...patch } };
      freshness.set(source, Date.now());
      failures.delete(source);
    }).catch(() => {
      if (!disposed && version === (versions.get(source) ?? 0)) failures.add(source);
    }).finally(() => {
      pending.delete(source);
      if (disposed) return;
      if (version !== (versions.get(source) ?? 0)) {
        void load(source);
        return;
      }
      settled.add(source);
      state = { ...state, loading: settled.size < sources.length, error: failures.size > 0 };
      emit();
    });
    pending.set(source, request);
    return request;
  };

  const invalidate = (affected: Source[]) => {
    for (const source of affected) {
      freshness.delete(source);
      versions.set(source, (versions.get(source) ?? 0) + 1);
    }
  };
  const refresh = () => {
    const today = getTodaySaoPaulo();
    if (today !== dayKey) {
      dayKey = today;
      invalidate(['day', 'plant']);
    }
    return Promise.all(sources.map(load));
  };
  const onMutation = (event: Event) => {
    const affected = events[event.type];
    invalidate(affected);
    if (listeners.size) affected.forEach((source) => void load(source));
  };
  const onVisible = () => { if (document.visibilityState !== 'hidden') void refresh(); };
  Object.keys(events).forEach((event) => window.addEventListener(event, onMutation));

  return {
    getSnapshot: () => state,
    refresh,
    updateSnapshot: (update: (current: ReminderSources) => ReminderSources) => {
      if (disposed) return;
      state = { ...state, snapshot: update(state.snapshot) };
      emit();
    },
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      if (listeners.size === 1) {
        window.addEventListener('focus', onVisible);
        document.addEventListener('visibilitychange', onVisible);
        const timer = window.setInterval(() => {
          if (getTodaySaoPaulo() !== dayKey) onVisible();
        }, TTL);
        detach = () => {
          window.removeEventListener('focus', onVisible);
          document.removeEventListener('visibilitychange', onVisible);
          window.clearInterval(timer);
        };
      }
      return () => {
        listeners.delete(listener);
        if (!listeners.size) {
          detach?.();
        }
      };
    },
    dispose: () => {
      disposed = true;
      detach?.();
      Object.keys(events).forEach((event) => window.removeEventListener(event, onMutation));
      listeners.clear();
    },
  };
}

let active: { userId: string; store: ReturnType<typeof createReminderSourceStore> } | undefined;
export function clearReminderSources() {
  active?.store.dispose();
  active = undefined;
}
export function getReminderSourceStore(userId: string) {
  if (active?.userId !== userId) {
    clearReminderSources();
    active = { userId, store: createReminderSourceStore() };
  }
  return active!.store;
}
