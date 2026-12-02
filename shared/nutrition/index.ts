export type {
  DayNutritionSummary,
  DietStyle,
  FoodLogRecord,
  FoodRecord,
  FoodSource,
  MealType,
  NutritionGoal,
  NutritionMacros,
  NutritionMealReminder,
  NutritionWeightReminder,
  NutritionPreferences,
  NutritionProfile,
  NutritionTargetMode,
  RecipeDifficulty,
  RecipeItemInput,
  RecipeItemRecord,
  RecipeRecord,
  RecipeSource,
  RecipeWriteInput,
  WeightLogRecord,
  WeightReminderCadence,
} from './types.js';
export {
  DIET_STYLES,
  FOOD_BRAND_MAX,
  FOOD_NAME_MAX,
  FOOD_NOTE_MAX,
  FOOD_SEARCH_LIMIT,
  MEAL_TYPE_LABELS,
  MEAL_TYPE_ORDER,
  RECIPE_DESC_MAX,
  RECIPE_DIFFICULTIES,
  RECIPE_NAME_MAX,
  RECIPE_NOTE_MAX,
  RECIPE_SEARCH_LIMIT,
  USER_FOODS_MAX,
  USER_RECIPES_MAX,
} from './types.js';
export {
  foldFoodName,
  resolveServingMultiplier,
  roundNutrition,
  scaleMacros,
  sumMacros,
  validateFoodMacros,
} from './macros.js';
export { estimateNutritionTargets } from './targets.js';
export {
  balanceSuggestions,
  buildNutritionRecommendations,
  buildRecommendedMealPlan,
  enrichMealPlanWithCatalog,
  scaleMealPlanToTarget,
  summarizeMealPlanDay,
  pinMealPlanFood,
  swapMealPlanFood,
  unpinMealPlanFood,
  mealPlanContainsHeavyDish,
  type MealPlanDaySummary,
  type MealPlanFoodSuggestion,
  type MealPlanInput,
  type MealPlanMacros,
  type MealPlanSuggestion,
  type NutritionRecommendation,
  type RecommendationInput,
} from './recommendations.js';
export {
  FOOD_EMOJI_BY_FOLD,
  FOOD_EMOJI_FALLBACK,
  resolveFoodEmoji,
} from './food-emoji.js';
export {
  pickRecipeSuggestions,
  pickRecipeSuggestion,
  type RecipeSuggestionContext,
} from './recipe-suggestion.js';
export {
  DEFAULT_WEIGHT_REMINDER,
  mergeWeightLog,
  normalizeWeightReminder,
  summarizeWeightLogs,
  type WeightPeriodSummary,
} from './weight.js';
export { NUTRITION_DATASET_PROVENANCE_V1 } from './provenance.js';
export {
  DEFAULT_PLANNED_MEAL_SLOTS,
  NUTRITION_MEAL_REWARD_LEAVES,
  buildMealSlotProgress,
  countCompletedMealSlots,
  countSkippedMealSlots,
  isDailyMealProgressComplete,
  isPlannedMealSlot,
  mealTypesFromEnabledReminders,
  resolvePlannedMealSlots,
  type MealSlotProgress,
} from './planned-slots.js';
export {
  matchImportedItemsToFoods,
  parseNutritionPlanText,
  type ImportedMealBlock,
  type ImportedMealItem,
  type ParsedNutritionPlan,
} from './plan-import.js';
export {
  COMPOSITE_FOOD_COMPONENTS,
  getCompositeSpecsForFood,
  looksLikeCompositeFoodName,
  mealComposerLineFromFood,
  sumComposerMacros,
  type CompositeComponentSpec,
  type MealComposerLine,
} from './composite-foods.js';
