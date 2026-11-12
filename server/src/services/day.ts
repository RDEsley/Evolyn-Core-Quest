import {
  addDaysSaoPaulo,
  getHourSaoPaulo,
  getSaoPauloWeekday,
  getTodaySaoPaulo,
  getWeekStartSaoPaulo,
  startOfDayKeySaoPaulo,
} from '../utils/timezone.js';
import { User } from '../domain/User.js';
import { hasTrainedToday } from './gamification.js';
import { getSuggestedWorkout } from './recommendation.js';
import { ActiveDays } from '../repositories/active-days-repository.js';
import { Activities, ActivityLogs, Routines } from '../repositories/activities-repository.js';
import { WorkoutHistory } from '../repositories/workout-history-repository.js';
import {
  activityOccursOnDay,
  buildDayGuide,
  filterAvailableRoutineItems,
  isRoutineFullyRunnable,
  plannedOccurrencesForDay,
  resolveRoutineHealth,
  routineItemsDoneToday,
  type DayGuideItem,
  type DayGuideQuestInput,
} from '../../../shared/activities/index.js';
import { buildDeterministicInsights } from '../../../shared/activities/insights.js';
import { periodFromHour } from '../../../shared/activities/schedule.js';
import { type QuestContext } from '../../../shared/quests/catalog.js';
import { listRoutineBlocks, listRoutineLogs } from './routine.js';
import { dayProgress } from '../../../shared/routine/index.js';
import { isPerfectDay } from '../../../shared/economy/xp-rules.js';
import { normalizeWeeklyGoal } from '../../../shared/streak/weekly.js';
import { FoodLogs, NutritionProfiles } from '../repositories/nutrition-repository.js';
import {
  ACTIVITY_META_POINTS_TARGET,
  ACTIVITY_NOTE_DAILY_XP_CAP,
} from '../../../shared/economy/activity-xp.js';
import { getDailyGiftClaim, maybeUnlockDailyGift } from './daily-gift.js';
import { readActivityMetaPointsToday, readActivityXpToday } from './economy.js';
import { listQuestsForUser, type QuestStatus } from './quests.js';

function pickFeaturedQuest(quests: QuestStatus[]): QuestStatus | null {
  const claimable = quests.filter((q) => !q.claimed && q.progress >= q.goal);
  if (claimable[0]) return claimable[0];
  const closest = quests
    .filter((q) => !q.claimed && q.progress < q.goal)
    .sort((a, b) => b.progress / b.goal - a.progress / a.goal)[0];
  return closest ?? null;
}

export async function getDaySnapshot(userId: string) {
  const today = getTodaySaoPaulo();
  // Rolling 7-day window ending today — used only by the WeekStrip ("week").
  const weekStart = addDaysSaoPaulo(today, -6);
  // Civil Monday–Sunday week (America/Sao_Paulo) — used only by "week_retro".
  const civilWeekStart = getWeekStartSaoPaulo();
  const civilWeekEnd = addDaysSaoPaulo(civilWeekStart, 6);
  const prevCivilWeekStart = addDaysSaoPaulo(civilWeekStart, -7);
  const prevCivilWeekEnd = addDaysSaoPaulo(civilWeekStart, -1);
  const twoWeeksStart = addDaysSaoPaulo(today, -13);
  const monthStart = addDaysSaoPaulo(today, -29);

  const twoWeeksFromIso = startOfDayKeySaoPaulo(twoWeeksStart).toISOString();
  const weekToIso = startOfDayKeySaoPaulo(addDaysSaoPaulo(today, 1)).toISOString();

  const [
    user,
    activities,
    routines,
    logs,
    treinoHoje,
    diaAtivo,
    twoWeekDays,
    days30,
    twoWeekWorkouts,
  ] = await Promise.all([
    User.findById(userId),
    Activities.list(userId),
    Routines.list(userId),
    ActivityLogs.list(userId, { from: monthStart, to: today }),
    hasTrainedToday(userId),
    ActiveDays.has(userId, today),
    ActiveDays.listSince(userId, twoWeeksStart),
    ActiveDays.countSince(userId, monthStart),
    WorkoutHistory.find({
      usuario_id: userId,
      concluido_em: { $gte: twoWeeksFromIso, $lt: weekToIso },
      somenteTreino: true,
    }),
  ]);

  // Rolling window split (today-6..today) — feeds the WeekStrip only.
  const weekDays = twoWeekDays.filter((d) => d.day_key >= weekStart);
  const weekWorkouts = twoWeekWorkouts.filter(
    (w) => getTodaySaoPaulo(new Date(w.concluido_em)) >= weekStart,
  );

  // Civil Mon–Sun split — feeds week_retro only (independent from the WeekStrip).
  const civilWeekDays = twoWeekDays.filter((d) => d.day_key >= civilWeekStart);
  const prevCivilWeekDays = twoWeekDays.filter(
    (d) => d.day_key >= prevCivilWeekStart && d.day_key <= prevCivilWeekEnd,
  );
  const civilWeekWorkouts = twoWeekWorkouts.filter(
    (w) => getTodaySaoPaulo(new Date(w.concluido_em)) >= civilWeekStart,
  );
  const prevCivilWeekWorkouts = twoWeekWorkouts.filter((w) => {
    const dayKey = getTodaySaoPaulo(new Date(w.concluido_em));
    return dayKey >= prevCivilWeekStart && dayKey <= prevCivilWeekEnd;
  });

  if (!user) throw Object.assign(new Error('Usuário não encontrado.'), { status: 404 });

  const todayLogs = logs.filter((log) => log.day_key === today);
  const occurrences = plannedOccurrencesForDay(activities, today, todayLogs);

  // Momentum: per-period progress (also feeds the quest context below).
  const periodBuckets = {
    manha: { planned: 0, done: 0 },
    tarde: { planned: 0, done: 0 },
    noite: { planned: 0, done: 0 },
  };
  for (const occ of occurrences) {
    const h = occ.time ? parseInt(occ.time.split(':')[0], 10) : null;
    const p = h != null ? periodFromHour(h) : null;
    if (p) {
      periodBuckets[p].planned += 1;
      if (occ.status === 'done') periodBuckets[p].done += 1;
    }
  }
  const currentHour = getHourSaoPaulo();
  const currentPeriod = periodFromHour(currentHour);

  const liveActivityIds = new Set(activities.map((activity) => activity.id));

  // Progresso de rotina: a Activity é canônica no dia — um log (standalone ou
  // de qualquer rotina) satisfaz o item em todas as rotinas que a incluem.
  // Isso é desejável no card da rotina; o Status do Dia NÃO deve somar
  // items_done das rotinas (evita inflar “N ações” pela mesma conclusão).
  const routineSnapshots = routines.map((routine) => {
    const health = resolveRoutineHealth(routine, liveActivityIds);
    const aliveItems = filterAvailableRoutineItems(routine.items, liveActivityIds);
    const itemsDone = routineItemsDoneToday(
      { id: routine.id, items: aliveItems },
      todayLogs,
    );
    return {
      id: routine.id,
      name: routine.name,
      icon: routine.icon,
      color: routine.color,
      items_total: health.availableItems,
      items_done: itemsDone,
      health: health.state,
      scheduled_today:
        routine.schedule.kind !== 'unscheduled' && activityOccursOnDay(routine.schedule, today),
      schedule: routine.schedule,
    };
  });

  const runnableRoutines = routines.filter((routine) =>
    isRoutineFullyRunnable(resolveRoutineHealth(routine, liveActivityIds)),
  );

  const suggestedWorkout = treinoHoje ? null : await getSuggestedWorkout(user);

  // Missões 1.0 aparecem no painel novo do Início; o guia antigo não as usa mais.
  const questProgressForGuide: DayGuideQuestInput[] = [];

  const guide = buildDayGuide({
    todayKey: today,
    trainedToday: treinoHoje,
    suggestedWorkoutTitle: suggestedWorkout?.nome ?? null,
    routines: runnableRoutines.map((routine) => ({
      id: routine.id,
      name: routine.name,
      schedule: routine.schedule,
      items: filterAvailableRoutineItems(routine.items, liveActivityIds),
    })),
    todayLogs: todayLogs.map((log) => ({
      routine_id: log.routine_id,
      activity_id: log.activity_id,
    })),
    occurrences,
    quests: questProgressForGuide,
    weeklyReviewAvailable: prevCivilWeekDays.length > 0 || prevCivilWeekWorkouts.length > 0,
  });
  const stripScore = ({ score: _score, ...rest }: DayGuideItem) => rest;
  const nextUp = guide.secondary
    ? [stripScore(guide.primary), stripScore(guide.secondary)]
    : [stripScore(guide.primary)];

  const weekKeys = Array.from({ length: 7 }, (_, index) => addDaysSaoPaulo(weekStart, index));
  const activeSet = new Set(weekDays.map((day) => day.day_key));
  const frozen = new Set(user.gamificacao.streak_congelamentos ?? []);
  const workoutsByDay = new Map<string, { count: number; xp: number }>();
  for (const history of weekWorkouts) {
    const dayKey = getTodaySaoPaulo(new Date(history.concluido_em));
    const bucket = workoutsByDay.get(dayKey) ?? { count: 0, xp: 0 };
    bucket.count += 1;
    bucket.xp += Number(history.xp_ganho ?? 0);
    workoutsByDay.set(dayKey, bucket);
  }
  const week = weekKeys.map((dayKey) => {
    const dayLogs = logs.filter((log) => log.day_key === dayKey);
    const workouts = workoutsByDay.get(dayKey);
    return {
      day_key: dayKey,
      active: activeSet.has(dayKey),
      workouts: workouts?.count ?? 0,
      activities: dayLogs.length,
      xp: dayLogs.reduce((sum, log) => sum + log.xp_awarded, 0) + (workouts?.xp ?? 0),
      frozen: frozen.has(dayKey) && !activeSet.has(dayKey),
    };
  });

  const insights = buildDeterministicInsights({
    todayKey: today,
    activities: activities.map((activity) => ({
      id: activity.id,
      name: activity.name,
      created_at: activity.created_at,
      metric_unit: activity.metric_unit,
      metric_kind: activity.metric_kind,
    })),
    logs,
    activeDayKeys: weekDays.map((day) => day.day_key),
  });

  const activityXp = readActivityXpToday(user);
  const activityPoints = readActivityMetaPointsToday(user);
  if (activityPoints >= ACTIVITY_META_POINTS_TARGET) {
    await maybeUnlockDailyGift(userId, today);
  }
  const giftClaim = await getDailyGiftClaim(userId, today);
  const dailyGiftReady = Boolean(
    activityPoints >= ACTIVITY_META_POINTS_TARGET && !giftClaim?.claimed_at,
  );

  // Missão em destaque para a Home — mesma autoridade de assignments/claims
  // que /quests (contexto completo, sem request duplicado no Dashboard).
  let featured_quest: QuestStatus | null = null;
  try {
    const fullQuestCtx = await buildQuestContext(userId);
    const questStatuses = await listQuestsForUser(userId, fullQuestCtx);
    featured_quest = pickFeaturedQuest(questStatuses);
  } catch (err) {
    console.error('getDaySnapshot featured_quest:', err);
  }

  return {
    day_key: today,
    dia_ativo_garantido: diaAtivo,
    streak_atual: user.gamificacao.streak_atual,
    streak_maior: user.gamificacao.streak_maior,
    xp_hoje: user.xp_diario?.ganho_hoje ?? 0,
    activity_points_today: activityPoints,
    activity_points_target: ACTIVITY_META_POINTS_TARGET,
    activity_xp_today: activityXp,
    activity_xp_cap: ACTIVITY_NOTE_DAILY_XP_CAP,
    daily_gift_ready: dailyGiftReady,
    featured_quest,
    treino_hoje: treinoHoje,
    occurrences,
    routines: routineSnapshots,
    next_up: nextUp,
    week,
    dias_ativos_30: days30,
    insight: insights[0] ?? null,
    momentum: {
      current_period: currentPeriod,
      periods: periodBuckets,
    },
    // Civil Mon–Sun retro, independent of the rolling WeekStrip above.
    week_retro: buildWeekRetro(
      civilWeekDays,
      prevCivilWeekDays,
      civilWeekWorkouts,
      prevCivilWeekWorkouts,
      logs,
      civilWeekStart,
      civilWeekEnd,
      prevCivilWeekStart,
      prevCivilWeekEnd,
    ),
  };
}

function buildWeekRetro(
  weekDays: Array<{ day_key: string }>,
  prevWeekDays: Array<{ day_key: string }>,
  weekWorkouts: unknown[],
  prevWeekWorkouts: unknown[],
  logs: Array<{ day_key: string; activity_id?: string | null; xp_awarded: number }>,
  weekStart: string,
  weekEnd: string,
  prevWeekStart: string,
  prevWeekEnd: string,
) {
  if (prevWeekDays.length === 0 && prevWeekWorkouts.length === 0) return null;

  const weekLogs = logs.filter((l) => l.day_key >= weekStart && l.day_key <= weekEnd);
  const prevLogs = logs.filter((l) => l.day_key >= prevWeekStart && l.day_key <= prevWeekEnd);
  const weekXp = weekLogs.reduce((s, l) => s + l.xp_awarded, 0);
  const prevXp = prevLogs.reduce((s, l) => s + l.xp_awarded, 0);

  // Best day
  const dayXp = new Map<string, number>();
  for (const log of weekLogs) {
    dayXp.set(log.day_key, (dayXp.get(log.day_key) ?? 0) + log.xp_awarded);
  }
  let bestDay: string | null = null;
  let bestDayXp = 0;
  for (const [day, xp] of dayXp) {
    if (xp > bestDayXp) {
      bestDay = day;
      bestDayXp = xp;
    }
  }

  return {
    active_days: weekDays.length,
    active_days_prev: prevWeekDays.length,
    workouts: weekWorkouts.length,
    workouts_prev: prevWeekWorkouts.length,
    activities: weekLogs.length,
    activities_prev: prevLogs.length,
    xp: weekXp,
    xp_prev: prevXp,
    best_day: bestDay,
    best_day_xp: bestDayXp,
  };
}

export async function getInsightsForUser(userId: string) {
  const today = getTodaySaoPaulo();
  const from = addDaysSaoPaulo(today, -29);
  const [activities, logs, days] = await Promise.all([
    Activities.list(userId),
    ActivityLogs.list(userId, { from, to: today }),
    ActiveDays.listSince(userId, from),
  ]);
  return buildDeterministicInsights({
    todayKey: today,
    activities: activities.map((activity) => ({
      id: activity.id,
      name: activity.name,
      created_at: activity.created_at,
      metric_unit: activity.metric_unit,
      metric_kind: activity.metric_kind,
    })),
    logs,
    activeDayKeys: days.map((day) => day.day_key),
  });
}

export async function buildQuestContext(userId: string): Promise<QuestContext> {
  const today = getTodaySaoPaulo();
  const weekStart = getWeekStartSaoPaulo();
  const monthStart = `${today.slice(0, 7)}-01`;
  const [y, m] = today.split('-').map(Number);
  const lastDayOfMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const dayOfMonth = Number(today.slice(8));
  const weekFromIso = startOfDayKeySaoPaulo(weekStart).toISOString();
  const monthFromIso = startOfDayKeySaoPaulo(monthStart).toISOString();
  const tomorrowIso = startOfDayKeySaoPaulo(addDaysSaoPaulo(today, 1)).toISOString();

  const [user, blocks, routineLogs, trainedToday, monthDays, weekWorkouts, monthWorkouts, nutritionProfile, foodLogsMonth] =
    await Promise.all([
      User.findById(userId),
      listRoutineBlocks(userId),
      listRoutineLogs(userId, monthStart < addDaysSaoPaulo(today, -6) ? monthStart : addDaysSaoPaulo(today, -6), today),
      hasTrainedToday(userId),
      ActiveDays.listSince(userId, monthStart < weekStart ? monthStart : weekStart),
      WorkoutHistory.find({ usuario_id: userId, concluido_em: { $gte: weekFromIso, $lt: tomorrowIso }, somenteTreino: true }),
      WorkoutHistory.find({ usuario_id: userId, concluido_em: { $gte: monthFromIso, $lt: tomorrowIso }, somenteTreino: true }),
      NutritionProfiles.getOrNull(userId).catch(() => null),
      FoodLogs.listBetween(userId, monthStart, today).catch(() => []),
    ]);

  const done = routineLogs.filter((log) => log.status === 'done');
  const todayProgress = dayProgress(blocks, routineLogs, today);
  let perfectDaysThisMonth = 0;
  for (let day = monthStart; day <= today; day = addDaysSaoPaulo(day, 1)) {
    const progress = dayProgress(blocks, routineLogs, day);
    if (isPerfectDay(progress.tasks, progress.done)) perfectDaysThisMonth += 1;
  }
  const trainingDays = user?.ab_training_profile_v2?.training_days ?? [];
  const nutritionDays = (from: string) => new Set(foodLogsMonth.filter((log) => log.day_key >= from).map((log) => log.day_key)).size;

  return {
    routineTasksToday: todayProgress.tasks,
    routineDoneToday: todayProgress.done,
    routineOnTimeToday: done.filter((log) => log.day_key === today && log.on_time).length,
    routineDoneThisWeek: done.filter((log) => log.day_key >= weekStart).length,
    routineDoneThisMonth: done.filter((log) => log.day_key >= monthStart).length,
    routineDaysThisWeek: new Set(done.filter((log) => log.day_key >= weekStart).map((log) => log.day_key)).size,
    perfectDaysThisMonth,
    hasRoutineTasks: blocks.some((block) => block.kind === 'task'),
    trainedToday,
    trainingDayToday: trainingDays.includes(getSaoPauloWeekday()),
    weeklyTrainingDays: trainingDays.length,
    workoutsThisWeek: weekWorkouts.length,
    workoutsThisMonth: monthWorkouts.length,
    activeToday: monthDays.some((day) => day.day_key === today),
    activeDaysThisWeek: monthDays.filter((day) => day.day_key >= weekStart).length,
    activeDaysThisMonth: monthDays.filter((day) => day.day_key >= monthStart).length,
    weeklyGoal: normalizeWeeklyGoal(user?.preferencias?.meta_semanal_dias),
    daysRemainingInMonth: Math.max(0, lastDayOfMonth - dayOfMonth),
    dayOfMonth,
    nutritionSetup: Boolean(nutritionProfile?.setup_completed_at),
    mealsLoggedToday: new Set(foodLogsMonth.filter((log) => log.day_key === today).map((log) => log.meal_type)).size,
    nutritionDaysThisWeek: nutritionDays(weekStart),
    nutritionDaysThisMonth: nutritionDays(monthStart),
  };
}
