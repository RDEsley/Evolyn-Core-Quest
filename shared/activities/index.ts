export type {
  ActivityCategory,
  ActivityLogKind,
  ActivityLogRecord,
  ActivityLogSource,
  ActivityMetricKind,
  ActivityOccurrence,
  ActivityPeriod,
  ActivityRecord,
  ActivityReminderConfig,
  ActivitySchedule,
  ActivityScheduleKind,
  RoutineItemRecord,
  RoutineRecord,
} from './types.js';
export {
  ACTIVITIES_MAX,
  ACTIVITY_CATEGORIES,
  ACTIVITY_NAME_MAX,
  ACTIVITY_NOTE_MAX,
  DEFAULT_ACTIVITY_REMINDER,
  DEFAULT_ACTIVITY_SCHEDULE,
  ROUTINES_MAX,
  ROUTINE_ITEMS_MAX,
} from './types.js';
export {
  ACTIVITY_TEMPLATES,
  HIDDEN_CREATE_TEMPLATE_IDS,
  activityCreateTemplates,
  findActivityTemplate,
  isOfferedInCreateCatalog,
  templatesByCategory,
  templatesByCategoryForCreate,
  type ActivityTemplate,
} from './templates.js';
export {
  matchActivityTemplate,
  suggestActivityTemplates,
  type TemplateMatchResult,
  type TemplateSuggestion,
} from './template-match.js';
export {
  activityOccursOnDay,
  isTodaySchedule,
  normalizeActivityReminder,
  normalizeActivitySchedule,
  isValidActivitySchedule,
  periodFromHour,
} from './schedule.js';
export {
  groupOccurrences,
  occurrenceKeyFor,
  plannedOccurrencesForDay,
  todayOccurrenceKey,
} from './occurrences.js';
export {
  isTimeString,
  normalizeRoutineItems,
  routineItemInputToRecord,
  type RoutineItemInput,
} from './routine-items.js';
export {
  ACTIVITY_META_POINTS_PER_ACTIVITY,
  ACTIVITY_META_POINTS_TARGET,
  ACTIVITY_NOTE_DAILY_XP_CAP,
  ACTIVITY_XP_AFTER_HIGH_TIER,
  ACTIVITY_XP_FULL_HIGH,
  ACTIVITY_XP_HIGH_REWARD_COUNT,
  ACTIVITY_XP_MINIMUM_HIGH,
  QUICK_NOTE_META_POINTS,
  QUICK_NOTE_XP,
  ROUTINE_BONUS_XP,
  computeActivityReward,
  computeRoutineBonusXp,
} from './rewards.js';
export {
  isActivityHistoryRow,
  isWorkoutHistoryRow,
  splitHistorySessions,
  type LegacyActivityHistorySnapshot,
} from './history.js';
export {
  consistencyLast30Days,
  mostConsistentActivity,
  type ActivityConsistency,
  type ConsistencyLog,
} from './consistency.js';
export { buildDeterministicInsights, type EvolynInsight } from './insights.js';
export {
  buildDayGuide,
  isRoutineRelevantToday,
  routineDoneActivityIdsToday,
  routineItemsDoneToday,
  type BuildDayGuideInput,
  type DayGuideItem,
  type DayGuideKind,
  type DayGuideLogInput,
  type DayGuideOccurrenceInput,
  type DayGuideQuestInput,
  type DayGuideResult,
  type DayGuideRoutineInput,
} from './day-guide.js';
export {
  backlogOccurrenceForActivity,
  groupDailyActivityOccurrences,
  filterTodayTabOccurrences,
  matchesActivityCategoryFilter,
  occurrenceListKey,
  splitBacklogByStatus,
  type ActivityListFilter,
} from './today-list.js';
export { insertActivityBySortOrder } from './list-order.js';
export { resolveActivityCompletionFeedback } from './completion-feedback.js';
export {
  buildRoutineSuggestions,
  buildRoutineTemplates,
  type RoutineDraftSuggestion,
  type RoutineSuggestionInput,
} from './routine-suggestions.js';
export {
  buildRoutineCreatePayloadFromSuggestion,
  filterDayRoutineSuggestions,
  routineFingerprintFromRecord,
  routineSuggestionActivityFingerprint,
  type FilterDayRoutineSuggestionsInput,
  type RoutineCreateFromSuggestionPayload,
} from './routine-suggestion-helpers.js';
export {
  filterAvailableRoutineItems,
  isRoutineFullyRunnable,
  resolveRoutineHealth,
  routineHasAvailableItems,
  type RoutineHealth,
  type RoutineHealthState,
} from './routine-health.js';
