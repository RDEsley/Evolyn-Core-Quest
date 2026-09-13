import type { RoutineItemInput } from './routine-items.js';
import type { RoutineDraftSuggestion } from './routine-suggestions.js';
import type { ActivityReminderConfig, ActivitySchedule, RoutineRecord } from './types.js';

/** Fingerprint estável por conjunto de atividades (ordem da rotina não importa). */
export function routineSuggestionActivityFingerprint(activityIds: readonly string[]): string {
  const unique = [...new Set(activityIds)].sort();
  return `act:${unique.join('|')}`;
}

export function routineFingerprintFromRecord(
  routine: Pick<RoutineRecord, 'archived_at' | 'items'>,
  liveActivityIds?: ReadonlySet<string>,
): string | null {
  if (routine.archived_at) return null;
  const ids = (routine.items ?? [])
    .slice()
    .sort((a, b) => a.position - b.position)
    .map((item) => item.activity_id)
    .filter((id) => !liveActivityIds || liveActivityIds.has(id));
  if (ids.length === 0) return null;
  return routineSuggestionActivityFingerprint(ids);
}

export interface FilterDayRoutineSuggestionsInput {
  suggestions: RoutineDraftSuggestion[];
  routines: RoutineRecord[];
  resolvedFingerprints: ReadonlySet<string>;
  liveActivityIds?: ReadonlySet<string>;
  limit?: number;
}

/** Sugestões automáticas visíveis: não dispensadas/aceitas e sem rotina equivalente. */
export function filterDayRoutineSuggestions({
  suggestions,
  routines,
  resolvedFingerprints,
  liveActivityIds,
  limit = 3,
}: FilterDayRoutineSuggestionsInput): RoutineDraftSuggestion[] {
  const existingFingerprints = new Set(
    routines
      .map((routine) => routineFingerprintFromRecord(routine, liveActivityIds))
      .filter((fp): fp is string => fp != null),
  );

  const visible: RoutineDraftSuggestion[] = [];
  const seen = new Set<string>();

  for (const suggestion of suggestions) {
    if (suggestion.kind !== 'automatic') continue;
    const fingerprint = routineSuggestionActivityFingerprint(suggestion.activityIds);
    if (seen.has(fingerprint)) continue;
    if (resolvedFingerprints.has(fingerprint)) continue;
    if (existingFingerprints.has(fingerprint)) continue;
    seen.add(fingerprint);
    visible.push(suggestion);
    if (visible.length >= limit) break;
  }

  return visible;
}

export interface RoutineCreateFromSuggestionPayload {
  name: string;
  items: RoutineItemInput[];
  schedule: ActivitySchedule;
  reminder: ActivityReminderConfig;
}

/** Payload alinhado ao editor ao aceitar uma sugestão sem revisão. */
export function buildRoutineCreatePayloadFromSuggestion(
  suggestion: RoutineDraftSuggestion,
): RoutineCreateFromSuggestionPayload {
  const schedule: ActivitySchedule = { ...suggestion.schedule };
  const time = schedule.times?.[0];
  const reminderEnabled =
    suggestion.reminderEnabled && schedule.kind !== 'unscheduled' && Boolean(time);
  return {
    name: suggestion.name,
    items: suggestion.activityIds.map((activityId) => ({
      activity_id: activityId,
      scheduled_time: null,
      reminder_enabled: false,
    })),
    schedule,
    reminder: { enabled: reminderEnabled, offset_min: 0, follow_up: false },
  };
}
