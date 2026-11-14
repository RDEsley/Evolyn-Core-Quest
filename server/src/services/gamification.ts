import { ACHIEVEMENTS } from '../data/achievements.js';
import { getSupabase } from '../db.js';
import type { MusculoPrincipal } from '../types/index.js';
import { xpLevelFromTotal } from '../types/index.js';
import { workoutDayKey } from '../../../shared/streak/protection.js';
import { computeStreakFromDayKeys } from '../../../shared/active-day.js';
import { ActiveDays } from '../repositories/active-days-repository.js';
import { computeWeeklyStreak, normalizeWeeklyGoal } from '../../../shared/streak/weekly.js';
import { isActivityHistoryRow, splitHistorySessions } from '../../../shared/activities/index.js';
import { User, type UserRecord } from '../domain/User.js';
import type { UserMutable } from '../repositories/user-repository.js';
import { WorkoutHistory } from '../domain/WorkoutHistory.js';
import { ActivityLogs } from '../repositories/activities-repository.js';
import { FoodLogs } from '../repositories/nutrition-repository.js';
import { COSMETIC_BY_ID } from '../../../shared/cosmetics.js';
import {
  countAbdominalTrainingFocusSessions,
  type AbdominalTrainingFocus,
} from '../../../shared/abdominal-training-catalog.js';
import {
  getTodaySaoPaulo,
  getHourSaoPaulo,
  getSaoPauloWeekday,
  getWeekStartSaoPaulo,
  startOfDayKeySaoPaulo,
  startOfDaySaoPaulo,
  endOfDaySaoPaulo,
} from '../utils/timezone.js';

export { ACHIEVEMENTS };

function getWeekStart(date: Date): Date {
  const weekKey = getWeekStartSaoPaulo(date);
  const [y, m, d] = weekKey.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
}

type HistorySummary = {
  concluido_em: Date | string;
  exercicios: unknown[];
  musculos_estimulados: MusculoPrincipal[];
  treino_tipo?: string;
  duracao_total_segundos?: number;
  treino_nome?: string;
  atividade?: unknown;
};

function hasWeekendWarrior(histories: HistorySummary[]): boolean {
  const weeks = new Map<string, Set<number>>();

  for (const history of histories) {
    const date = new Date(history.concluido_em);
    const weekday = getSaoPauloWeekday(date);
    if (weekday !== 0 && weekday !== 6) continue;

    const weekKey = getWeekStart(date).toISOString();
    const days = weeks.get(weekKey) ?? new Set<number>();
    days.add(weekday);
    weeks.set(weekKey, days);
  }

  return [...weeks.values()].some((days) => days.has(0) && days.has(6));
}

/** Cosmético de raridade Mítica na conta do jogador. */
function ownsMythicItem(user: UserRecord): boolean {
  for (const id of user.cosmeticos?.desbloqueados ?? []) {
    if (COSMETIC_BY_ID[id]?.raridade === 'mitico') return true;
  }
  return false;
}

/** Quantas semanas distintas tiveram treino nos 7 dias — 0 se nenhuma. */
function countPerfectWeeks(histories: HistorySummary[]): number {
  const weeks = new Map<string, Set<number>>();

  for (const history of histories) {
    const date = new Date(history.concluido_em);
    const weekKey = getWeekStart(date).toISOString();
    const days = weeks.get(weekKey) ?? new Set<number>();
    days.add(getSaoPauloWeekday(date));
    weeks.set(weekKey, days);
  }

  return [...weeks.values()].filter((days) => days.size >= 7).length;
}

function weeklyTreinoTypes(histories: HistorySummary[], weekStart: Date): Set<string> {
  return new Set(
    histories
      .filter((h) => new Date(h.concluido_em) >= weekStart)
      .map((h) => h.treino_tipo)
      .filter(Boolean) as string[],
  );
}

export async function getWeeklyMuscles(
  userId: string,
  resetAt: Date | string | null,
): Promise<Record<AbdominalTrainingFocus, number>> {
  const weekStart = getWeekStart(new Date());
  const resetDate = resetAt ? new Date(resetAt) : null;
  const since = resetDate
    ? new Date(Math.max(weekStart.getTime(), resetDate.getTime()))
    : weekStart;

  const histories = await WorkoutHistory.find({
    usuario_id: userId,
    concluido_em: { $gte: since.toISOString() },
  });

  return countAbdominalTrainingFocusSessions(histories.map((history) => history.exercicios ?? []));
}

export async function getWeeklyTrainingSeconds(userId: string): Promise<number> {
  const since = startOfDayKeySaoPaulo(getWeekStartSaoPaulo());
  const histories = await WorkoutHistory.find({
    usuario_id: userId,
    somenteTreino: true,
    concluido_em: { $gte: since.toISOString() },
  });
  return Math.round(histories.reduce((sum, h) => sum + (h.duracao_total_segundos ?? 0), 0));
}

export function resetXpDiarioIfNeeded(user: UserRecord): boolean {
  const today = getTodaySaoPaulo();
  if (!user.xp_diario || user.xp_diario.data_reset !== today) {
    user.xp_diario = {
      ganho_hoje: 0,
      data_reset: today,
      activity_ganho_hoje: 0,
      activity_pontos_hoje: 0,
      workout_awarded_today: false,
      workout_reward_xp: undefined,
      note_rewarded_ids: [],
    };
    return true;
  }
  if (typeof user.xp_diario.ganho_hoje !== 'number') {
    user.xp_diario.ganho_hoje = 0;
  }
  if (typeof user.xp_diario.activity_ganho_hoje !== 'number') {
    user.xp_diario.activity_ganho_hoje = 0;
  }
  if (typeof user.xp_diario.activity_pontos_hoje !== 'number') {
    user.xp_diario.activity_pontos_hoje = 0;
  }
  if (typeof user.xp_diario.workout_awarded_today !== 'boolean') {
    user.xp_diario.workout_awarded_today = false;
  }
  if (!Array.isArray(user.xp_diario.note_rewarded_ids)) {
    user.xp_diario.note_rewarded_ids = [];
  }
  return false;
}

/** Quantos blocos-tarefa da rotina a pessoa já concluiu (conquistas "blocos da rotina"). */
async function countDoneRoutineLogs(userId: string): Promise<number> {
  const { count, error } = await getSupabase()
    .from('routine_block_logs')
    .select('block_id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .eq('status', 'done');
  if (error) throw error;
  return count ?? 0;
}

function evaluateAchievementsFromHistories(
  user: UserRecord,
  histories: HistorySummary[],
  atividadesTotal: number,
  nutrition?: {
    totalLogs: number;
    distinctDays: number;
    recipeMealEvents: number;
  },
): string[] {
  const weekStart = getWeekStart(new Date());
  const resetDate = user.muscle_map_reset_at ? new Date(user.muscle_map_reset_at) : null;
  const since = resetDate
    ? new Date(Math.max(weekStart.getTime(), resetDate.getTime()))
    : weekStart;

  const summary = histories;
  const { workouts } = splitHistorySessions(summary);
  const totalWorkouts = workouts.length;
  const totalExercises = workouts.reduce((sum, h) => sum + h.exercicios.length, 0);
  const totalMinutes = Math.floor(
    workouts.reduce((sum, h) => sum + (h.duracao_total_segundos ?? 0), 0) / 60,
  );
  // Sequência 1.0 é semanal: as conquistas streak_* (ids mantidos) medem semanas seguidas.
  const weeks = {
    atual: Number(user.gamificacao.semanas_atual ?? 0),
    maior: Number(user.gamificacao.semanas_maior ?? 0),
  };
  const reachedWeeks = (n: number) => weeks.atual >= n || weeks.maior >= n;
  const level = xpLevelFromTotal(user.gamificacao.nivel_xp);

  const weeklyHistories = workouts.filter((h) => new Date(h.concluido_em) >= since);
  const counts: Record<MusculoPrincipal, number> = {
    superior: 0,
    inferior: 0,
    obliquos: 0,
    core: 0,
    completo: 0,
  };

  for (const history of weeklyHistories) {
    for (const muscle of history.musculos_estimulados) {
      counts[muscle as MusculoPrincipal] += 1;
    }
  }

  const ciclosSemana = weeklyTreinoTypes(workouts, weekStart);
  const unlocked = new Set(user.gamificacao.conquistas);

  if (totalWorkouts > 0) unlocked.add('primeiro_treino');
  if (reachedWeeks(2)) unlocked.add('streak_2');
  if (reachedWeeks(3)) unlocked.add('streak_3');
  if (totalWorkouts >= 5) unlocked.add('treinos_5');
  if (totalMinutes >= 60) unlocked.add('minutos_60');
  if (reachedWeeks(4)) unlocked.add('streak_7');
  if (totalExercises >= 50) unlocked.add('exercicios_50');
  if (level >= 3) unlocked.add('nivel_3');
  if (summary.some((h) => getHourSaoPaulo(new Date(h.concluido_em)) < 8))
    unlocked.add('early_bird');
  if (summary.some((h) => getHourSaoPaulo(new Date(h.concluido_em)) >= 22))
    unlocked.add('night_owl');
  if (hasWeekendWarrior(summary)) unlocked.add('fim_de_semana');
  if (ciclosSemana.has('A') && ciclosSemana.has('B')) unlocked.add('ciclo_ab');
  if (reachedWeeks(8)) unlocked.add('streak_14');
  if (reachedWeeks(12)) unlocked.add('streak_30');
  if (totalExercises >= 100) unlocked.add('exercicios_100');

  const allMusclesTrained = (
    ['superior', 'inferior', 'obliquos', 'core'] as MusculoPrincipal[]
  ).every((m) => counts[m] > 0);
  if (allMusclesTrained) unlocked.add('treino_completo');

  if (level >= 5) unlocked.add('nivel_5');
  if (['A', 'B', 'C'].every((c) => ciclosSemana.has(c))) unlocked.add('ciclo_completo');
  if (totalMinutes >= 500) unlocked.add('minutos_500');
  if (totalWorkouts >= 25) unlocked.add('treinos_25');
  if (reachedWeeks(26)) unlocked.add('streak_60');
  if (reachedWeeks(52)) unlocked.add('streak_100');
  if (totalExercises >= 500) unlocked.add('exercicios_500');
  if (level >= 10) unlocked.add('nivel_10');
  if (totalWorkouts >= 100) unlocked.add('treinos_100');
  const perfectWeeks = countPerfectWeeks(summary);
  if (perfectWeeks >= 1) unlocked.add('semana_perfeita');
  if (reachedWeeks(104)) unlocked.add('streak_365');
  if (user.gamificacao.nivel_xp >= 5000) unlocked.add('xp_mestre');

  // —— Novas (Rodada 10) ——
  if (reachedWeeks(78)) unlocked.add('streak_160');
  const folgasUsadas =
    (user.gamificacao.streak_congelamentos?.length ?? 0) + (user.gamificacao.semanas_protegidas?.length ?? 0);
  if (folgasUsadas >= 10) unlocked.add('freeze_streak_10x');
  if (level >= 15) unlocked.add('nivel_15');
  if (level >= 20) unlocked.add('nivel_20');
  if (user.gamificacao.nivel_xp >= 10_000) unlocked.add('xp_10000');
  if (user.gamificacao.nivel_xp >= 25_000) unlocked.add('xp_25000');
  if (totalWorkouts >= 200) unlocked.add('treinos_200');
  if (totalMinutes >= 1000) unlocked.add('minutos_1000');
  if (totalExercises >= 1000) unlocked.add('exercicios_1000');

  if (atividadesTotal >= 25) unlocked.add('atividades_25');
  if (atividadesTotal >= 100) unlocked.add('atividades_100');

  const madrugadaDias = new Set(
    summary
      .filter((h) => getHourSaoPaulo(new Date(h.concluido_em)) < 8)
      .map((h) => workoutDayKey(h.concluido_em)),
  ).size;
  if (madrugadaDias >= 10) unlocked.add('madrugador_10');

  const corujaDias = new Set(
    summary
      .filter((h) => getHourSaoPaulo(new Date(h.concluido_em)) >= 22)
      .map((h) => workoutDayKey(h.concluido_em)),
  ).size;
  if (corujaDias >= 10) unlocked.add('coruja_10');

  if ((user.cosmeticos?.moedas_total_ganhas ?? 0) >= 1000) unlocked.add('moedas_1000');
  if (ownsMythicItem(user)) unlocked.add('item_mitico');
  if (perfectWeeks >= 4) unlocked.add('semanas_perfeitas_4');

  if (nutrition) {
    if (nutrition.totalLogs > 0) unlocked.add('nutrition_first_meal');
    if (nutrition.distinctDays >= 7) unlocked.add('nutrition_7_days');
    if (nutrition.recipeMealEvents > 0) unlocked.add('nutrition_first_recipe');
    if (nutrition.recipeMealEvents >= 5) unlocked.add('nutrition_recipe_5');
  }

  return [...unlocked];
}

const ACHIEVEMENT_PCT_CACHE_MS = 10 * 60 * 1000;
let achievementPctCache: { at: number; percentages: Record<string, number> } | null = null;

/**
 * Percentual real (não fictício) de jogadores elegíveis com cada conquista — cacheado por
 * 10min em memória (não precisa ser em tempo real, e recalcular em toda request de conquistas
 * seria caro conforme a base de usuários cresce).
 */
export async function getAchievementUnlockPercentages(): Promise<Record<string, number>> {
  if (achievementPctCache && Date.now() - achievementPctCache.at < ACHIEVEMENT_PCT_CACHE_MS) {
    return achievementPctCache.percentages;
  }

  const { total, counts } = await User.achievementUnlockCounts();
  const percentages: Record<string, number> = {};
  for (const achievement of ACHIEVEMENTS) {
    percentages[achievement.id] = total > 0 ? ((counts[achievement.id] ?? 0) / total) * 100 : 0;
  }

  achievementPctCache = { at: Date.now(), percentages };
  return percentages;
}

export async function syncUserGamification(userId: string): Promise<UserMutable | null> {
  let user = await User.findById(userId);
  if (!user) return null;

  resetXpDiarioIfNeeded(user);

  const histories = (await WorkoutHistory.find(
    { usuario_id: userId },
    { sort: { concluido_em: -1 } },
  )) as HistorySummary[];

  const dayKeys = await ActiveDays.listDayKeys(userId);

  const workoutSeconds = histories
    .filter((h) => !isActivityHistoryRow(h))
    .reduce((sum, h) => sum + (h.duracao_total_segundos ?? 0), 0);
  const totalSeconds = workoutSeconds;

  const frozenDates = user.gamificacao.streak_congelamentos ?? [];
  const streakAfterFreeze = computeStreakFromDayKeys(dayKeys, frozenDates);
  const persistedStreak = streakAfterFreeze.atual;

  // Sequência semanal (1.0): a semana conta com N dias ativos; Folga cobre semana perdida.
  const weeklyGoal = normalizeWeeklyGoal(user.preferencias?.meta_semanal_dias);
  const folgas = (user.inventario?.itens ?? [])
    .filter((item) => item.item_id === 'frozen_streak' || item.item_id === 'energy_drink')
    .reduce((sum, item) => sum + Math.max(0, item.quantidade ?? 0), 0);
  let protectedWeeks: string[] = Array.isArray(user.gamificacao.semanas_protegidas)
    ? user.gamificacao.semanas_protegidas
    : [];
  let weekly = computeWeeklyStreak(dayKeys, getTodaySaoPaulo(), weeklyGoal, protectedWeeks, folgas);
  if (weekly.bridgeWeeks.length > 0) {
    const { data: protection, error: protectionError } = await getSupabase().rpc(
      'apply_weekly_streak_protection_atomic',
      { p_user_id: userId, p_week_keys: weekly.bridgeWeeks },
    );
    if (protectionError) throw protectionError;
    const result = protection as { status?: string; protected?: string[] } | null;
    if (result?.status === 'protected' && Array.isArray(result.protected)) {
      protectedWeeks = result.protected;
      weekly = computeWeeklyStreak(dayKeys, getTodaySaoPaulo(), weeklyGoal, protectedWeeks, 0);
      user = (await User.findById(userId)) ?? user;
      resetXpDiarioIfNeeded(user);
    }
  }

  user.gamificacao.total_minutos = Math.floor(totalSeconds / 60);
  user.gamificacao.streak_atual = persistedStreak;
  user.gamificacao.streak_maior = Math.max(
    user.gamificacao.streak_maior,
    streakAfterFreeze.maior,
    persistedStreak,
  );
  const conquistasAntes = new Set(user.gamificacao.conquistas);
  user.gamificacao.semanas_atual = weekly.current;
  user.gamificacao.semanas_maior = Math.max(Number(user.gamificacao.semanas_maior ?? 0), weekly.best);
  const [atividadesLegado, blocosConcluidos, nutritionStats] = await Promise.all([
    ActivityLogs.count(userId),
    countDoneRoutineLogs(userId).catch(() => 0),
    FoodLogs.nutritionStats(userId).catch(() => ({
      totalLogs: 0,
      distinctDays: 0,
      recipeMealEvents: 0,
      distinctRecipeIds: 0,
    })),
  ]);
  // ADM já recebeu todas as conquistas de graça no passado: recalcula do zero para
  // mostrar o progresso real e não inflar o "% dos jogadores".
  const baseUser =
    user.role === 'admin' ? { ...user, gamificacao: { ...user.gamificacao, conquistas: [] } } : user;
  user.gamificacao.conquistas = evaluateAchievementsFromHistories(
    baseUser as typeof user,
    histories,
    atividadesLegado + blocosConcluidos,
    nutritionStats,
  );
  // Ordem de desbloqueio (mais recente por último) — só pra saber "quais são
  // as últimas 3" no preview do Início; `evaluateAchievementsFromHistories`
  // é cumulativo (nunca remove), então o que é novo aqui é o que acabou de
  // desbloquear nesta sincronização.
  const novasConquistas = user.gamificacao.conquistas.filter((id) => !conquistasAntes.has(id));
  if (novasConquistas.length > 0) {
    const ordemAnterior = (user.gamificacao.conquistas_ordem ?? []).filter(
      (id) => !novasConquistas.includes(id),
    );
    user.gamificacao.conquistas_ordem = [...ordemAnterior, ...novasConquistas];
  }

  const gamificationPatch = {
    streak_atual: user.gamificacao.streak_atual,
    streak_maior: user.gamificacao.streak_maior,
    // Oferta de recuperação saiu na 1.0: limpa a pendente para não aparecer em telas antigas.
    streak_recovery_offer: null,
    semanas_atual: weekly.current,
    semanas_maior: Math.max(Number(user.gamificacao.semanas_maior ?? 0), weekly.best),
    total_minutos: user.gamificacao.total_minutos,
    conquistas: user.gamificacao.conquistas,
    conquistas_ordem: user.gamificacao.conquistas_ordem,
  };
  const { data: merged, error: mergeError } = await getSupabase().rpc(
    'merge_gamification_derived_state',
    {
      p_user_id: userId,
      p_gamification_patch: gamificationPatch,
      p_xp_diario: user.xp_diario,
      p_frozen_delta: 0,
    },
  );
  if (mergeError) throw mergeError;
  const persisted = merged as Pick<UserRecord, 'gamificacao' | 'xp_diario' | 'inventario'>;
  user.gamificacao = persisted.gamificacao;
  user.xp_diario = persisted.xp_diario;
  user.inventario = persisted.inventario;


  return user;
}

/** "Treinou hoje" = treino de verdade, não Atividades — uma sozinha nunca
    marca o treino diário como concluído (ele sustenta a streak, mas não
    "completa" o card de treino; só um treino de verdade faz isso). */
export function hasTrainedToday(userId: string): Promise<boolean> {
  const todayStart = startOfDaySaoPaulo();
  const tomorrow = endOfDaySaoPaulo();

  return WorkoutHistory.exists({
    usuario_id: userId,
    concluido_em: { $gte: todayStart.toISOString(), $lt: tomorrow.toISOString() },
    somenteTreino: true,
  });
}

/** A sequência de hoje já está garantida? Ao contrário de `hasTrainedToday`,
    aqui QUALQUER entrada do dia conta (treino ou Atividade), porque é
    exatamente isso que sustenta a streak. Existe separado porque os dois
    respondem perguntas diferentes: "o treino foi concluído?" e "o
    dia já está pago?" — usar o primeiro pelo segundo fazia o contador
    regressivo alarmar "pra manter a sequência" com o dia já garantido por
    atividades. */
export async function hasStreakSecuredToday(userId: string): Promise<boolean> {
  return ActiveDays.has(userId, getTodaySaoPaulo());
}
