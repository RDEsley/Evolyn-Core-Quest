import { Router } from 'express';
import { Exercise } from '../domain/Exercise.js';
import { User, sanitizeUser } from '../domain/User.js';
import { WorkoutHistory } from '../domain/WorkoutHistory.js';
import type { AuthRequest } from '../middleware/auth.js';
import { requireAuth } from '../middleware/auth.js';
import {
  ACHIEVEMENTS,
  getAchievementUnlockPercentages,
  getWeeklyMuscles,
  getWeeklyTrainingSeconds,
  hasStreakSecuredToday,
  hasTrainedToday,
  resetXpDiarioIfNeeded,
  syncUserGamification,
} from '../services/gamification.js';
import { ACHIEVEMENT_BY_ID } from '../data/achievements.js';
import {
  getDailyXpCapBreakdownForUser,
  readActivityMetaPointsToday,
  readActivityXpToday,
  WORKOUT_DAILY_XP_MAX,
  WORKOUT_DAILY_XP_MIN,
} from '../services/economy.js';
import {
  ACTIVITY_META_POINTS_TARGET,
  ACTIVITY_NOTE_DAILY_XP_CAP,
} from '../../../shared/economy/activity-xp.js';
import { awardFirstWorkoutXpOfDay } from '../services/daily-workout-reward.js';
import {
  getSuggestedWorkout,
  getRecommendationAlerts,
} from '../services/recommendation.js';
import { applyWorkoutCompletionProgression } from '../services/workout-completion-progression.js';
import {
  STREAK_RECORD_MATCH_COST,
} from '../../../shared/streak/recovery.js';
import { getTodaySaoPaulo } from '../utils/timezone.js';
import { addDaysSaoPaulo } from '../../../shared/utils/timezone.js';
import { ActiveDays } from '../repositories/active-days-repository.js';
import type { MusculoPrincipal } from '../types/index.js';
import { xpLevelFromTotal } from '../types/index.js';
import { readInventarioSummary } from '../services/inventory.js';
import { normalizeCicloTreinos } from '../../../shared/types/index.js';
import type { TreinoBase, TreinoTipo, WorkoutExerciseEntry } from '../types/index.js';
import {
  computePersonalRecords,
  diffNewPersonalRecords,
} from '../../../shared/personal-records.js';
import { recordValidDailyAction } from '../services/active-day.js';
import { countUnclaimedLevelRewards } from '../services/level-rewards.js';
import { getSupabase } from '../db.js';

export const workoutsRouter = Router();

workoutsRouter.use(requireAuth);

function readWorkoutErrorStatus(error: unknown): number {
  if (error && typeof error === 'object' && 'status' in error) {
    return Number((error as { status?: number }).status) || 500;
  }
  return 500;
}

workoutsRouter.get('/history', async (req: AuthRequest, res) => {
  try {
    const histories = await WorkoutHistory.find(
      { usuario_id: req.userId! },
      { sort: { concluido_em: -1 }, limit: 365 },
    );

    res.json(histories);
  } catch (error) {
    console.error('GET /api/workouts/history error:', error);
    res.status(500).json({ error: 'Erro ao buscar histórico.' });
  }
});

workoutsRouter.post('/feedback', async (req: AuthRequest, res) => {
  const historyId = typeof req.body?.workout_history_id === 'string'
    ? req.body.workout_history_id
    : '';
  const effort = req.body?.effort;
  const painReported = req.body?.pain_reported;
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(historyId) ||
    (effort != null && !['easy', 'adequate', 'difficult'].includes(effort)) ||
    typeof painReported !== 'boolean'
  ) {
    res.status(400).json({ error: 'Feedback do treino inválido.' });
    return;
  }
  try {
    const { data, error } = await getSupabase().rpc('save_workout_completion_feedback', {
      p_user_id: req.userId!,
      p_workout_history_id: historyId,
      p_effort: effort ?? null,
      p_pain_reported: painReported,
    });
    if (error) throw error;
    if (!data) {
      res.status(404).json({ error: 'Treino não encontrado.' });
      return;
    }
    res.json({ saved: true });
  } catch (error) {
    console.error('POST /api/workouts/feedback error:', error);
    res.status(500).json({ error: 'Não foi possível salvar o feedback do treino.' });
  }
});

workoutsRouter.get('/achievements', async (req: AuthRequest, res) => {
  try {
    const user = await User.findById(req.userId!);
    if (!user) {
      res.status(404).json({ error: 'Usuário não encontrado.' });
      return;
    }

    const pct = await getAchievementUnlockPercentages();
    res.json(
      ACHIEVEMENTS.map((a) => ({
        ...a,
        desbloqueada: user.gamificacao.conquistas.includes(a.id),
        pct_jogadores: pct[a.id] ?? 0,
      })),
    );
  } catch (error) {
    console.error('GET /api/workouts/achievements error:', error);
    res.status(500).json({ error: 'Erro ao buscar conquistas.' });
  }
});

workoutsRouter.get('/stats/recommendations', async (req: AuthRequest, res) => {
  try {
    const user = await User.findById(req.userId!);
    if (!user) {
      res.status(404).json({ error: 'Usuário não encontrado.' });
      return;
    }

    const treinoHoje = await hasTrainedToday(user.id.toString());
    const [treinoSugerido, alertas] = await Promise.all([
      getSuggestedWorkout(user),
      getRecommendationAlerts(user),
    ]);

    res.json({
      treino_sugerido: treinoSugerido,
      alertas_recomendacao: alertas,
      proximo_treino: treinoHoje ? 'Descanso ativo' : (treinoSugerido?.nome ?? 'Treino do dia'),
    });
  } catch (error) {
    console.error('GET /api/workouts/stats/recommendations error:', error);
    res.status(500).json({ error: 'Erro ao buscar recomendações.' });
  }
});

workoutsRouter.get('/stats', async (req: AuthRequest, res) => {
  try {
    const user = await syncUserGamification(req.userId!);
    if (!user) {
      res.status(404).json({ error: 'Usuário não encontrado.' });
      return;
    }

    // Este GET pode escrever o reset de XP diário e o aviso de streak congelada.
    // Como o Início chama /stats a cada refresh, um `save()`
    // completo aqui é um dos maiores atropelos possíveis às `preferencias`
    // gravadas pelo cliente — daí o escopo explícito em cada escrita.
    if (resetXpDiarioIfNeeded(user)) {
      await user.saveColumns(['xp_diario']);
    }

    const userId = user.id.toString();

    const sixMonthsAgo = new Date();
    sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 5);
    sixMonthsAgo.setDate(1);

    const [
      treinoHoje,
      sequenciaGarantidaHoje,
      weeklyMuscles,
      weeklyTrainingSeconds,
      monthly,
      totalExercisesAgg,
      totalDurationAgg,
      diasAtivos7,
      diasAtivos30,
      unclaimedLevelRewards,
    ] = await Promise.all([
      hasTrainedToday(userId),
      hasStreakSecuredToday(userId),
      getWeeklyMuscles(userId, user.muscle_map_reset_at ?? null),
      getWeeklyTrainingSeconds(userId),
      WorkoutHistory.aggregate([
        { $match: { usuario_id: user.id, concluido_em: { $gte: sixMonthsAgo } } },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m', date: '$concluido_em' } },
            minutos: { $sum: { $divide: ['$duracao_total_segundos', 60] } },
          },
        },
        { $sort: { _id: 1 } },
      ]),
      WorkoutHistory.aggregate([
        { $match: { usuario_id: user.id, atividade: null } },
        { $group: { _id: null, total: { $sum: { $size: '$exercicios' } } } },
      ]),
      WorkoutHistory.aggregate([
        { $match: { usuario_id: user.id, atividade: null } },
        { $group: { _id: null, total: { $sum: '$duracao_total_segundos' } } },
      ]),
      ActiveDays.countSince(userId, addDaysSaoPaulo(getTodaySaoPaulo(), -6)),
      ActiveDays.countSince(userId, addDaysSaoPaulo(getTodaySaoPaulo(), -29)),
      countUnclaimedLevelRewards(userId, xpLevelFromTotal(user.gamificacao.nivel_xp)),
    ]);

    const muscles = Object.entries(weeklyMuscles);
    const trained = muscles.filter(([, count]) => count > 0);
    const sorted = [...trained].sort((a, b) => b[1] - a[1]);

    const achievementPct = await getAchievementUnlockPercentages();
    const conquistasOrdem = user.gamificacao.conquistas_ordem ?? [];
    const conquistas = ACHIEVEMENTS.map((a) => {
      const ordem = conquistasOrdem.indexOf(a.id);
      return {
        ...a,
        desbloqueada: user.gamificacao.conquistas.includes(a.id),
        pct_jogadores: achievementPct[a.id] ?? 0,
        ...(ordem >= 0 ? { desbloqueada_ordem: ordem } : {}),
      };
    });

    const totalSegundos = Math.round((totalDurationAgg[0] as { total?: number })?.total ?? 0);
    const inventario = readInventarioSummary(user);
    const frozenEvent = user.gamificacao.streak_freeze_notice ?? null;
    const streakFrozenNotice = Boolean(
      user.gamificacao.streak_freeze_notice_pending || frozenEvent,
    );
    if (streakFrozenNotice) {
      user.gamificacao.streak_freeze_notice_pending = false;
      user.gamificacao.streak_freeze_notice = null;
      await user.saveColumns(['gamificacao']);
    }

    const xpCap = getDailyXpCapBreakdownForUser(user);

    res.json({
      treino_hoje: treinoHoje,
      sequencia_garantida_hoje: sequenciaGarantidaHoje,
      proximo_treino: treinoHoje ? 'Descanso ativo' : 'Treino do dia',
      treino_sugerido: null,
      alertas_recomendacao: [],
      total_segundos: totalSegundos,
      segundos_semana: weeklyTrainingSeconds,
      total_minutos: Math.floor(totalSegundos / 60),
      streak_atual: user.gamificacao.streak_atual,
      streak_maior: user.gamificacao.streak_maior,
      streak_recovery_offer: user.gamificacao.streak_recovery_offer ?? null,
      nivel_xp: user.gamificacao.nivel_xp,
      unclaimed_level_rewards: unclaimedLevelRewards,
      xp_hoje: user.xp_diario?.ganho_hoje ?? 0,
      activity_points_today: readActivityMetaPointsToday(user),
      activity_points_target: ACTIVITY_META_POINTS_TARGET,
      activity_xp_today: readActivityXpToday(user),
      activity_xp_cap: ACTIVITY_NOTE_DAILY_XP_CAP,
      xp_diario_limite: xpCap.total,
      xp_diario_cap_base: xpCap.base,
      xp_diario_cap_bonus_nivel: xpCap.bonus_nivel,
      xp_diario_cap_bonus_bestiario: xpCap.bonus_bestiario,
      xp_diario_cap_bonus_conquista: xpCap.bonus_conquista,
      xp_data_reset: user.xp_diario?.data_reset ?? getTodaySaoPaulo(),
      inventario,
      frozen_streak_count: inventario.frozen_streak,
      streak_frozen_notice: streakFrozenNotice,
      streak_frozen_event: streakFrozenNotice
        ? {
            frozen_days: frozenEvent?.frozen_days ?? [],
            streak_atual:
              frozenEvent?.preserved_streak ??
              frozenEvent?.streak_atual ??
              user.gamificacao.streak_atual,
            preserved_streak:
              frozenEvent?.preserved_streak ??
              frozenEvent?.streak_atual ??
              user.gamificacao.streak_atual,
          }
        : null,
      conquistas,
      musculos_semana: weeklyMuscles,
      evolucao_mensal: (monthly as { _id: string; minutos: number }[]).map((m) => ({
        mes: m._id,
        minutos: Math.round(m.minutos),
      })),
      area_mais_treinada: sorted[0]?.[0] ?? null,
      area_menos_treinada: trained.length > 0 ? trained.sort((a, b) => a[1] - b[1])[0][0] : null,
      total_exercicios: (totalExercisesAgg[0] as { total?: number })?.total ?? 0,
      dias_ativos_7: diasAtivos7,
      dias_ativos_30: diasAtivos30,
    });
  } catch (error) {
    console.error('GET /api/workouts/stats error:', error);
    res.status(500).json({ error: 'Erro ao buscar estatísticas.' });
  }
});

/** Usa Folhas para restaurar a sequência da oferta ativa de recuperação de streak
    (ver shared/streak/recovery.ts) — some da conta ao ser resgatada. */
workoutsRouter.post('/streak/recover', async (req: AuthRequest, res) => {
  try {
    const { data, error } = await getSupabase().rpc('recover_streak_atomic', {
      p_user_id: req.userId!,
      p_today: getTodaySaoPaulo(),
    });
    if (error?.message.includes('insufficient_leaves')) {
      res.status(400).json({ error: 'Folhas insuficientes para recuperar a sequência.' });
      return;
    }
    if (error) throw error;
    const atomic = data as {
      status: 'recovered' | 'no_offer';
      streak_atual?: number;
      spent?: number;
      balance_after?: number;
    };
    if (atomic.status === 'no_offer') {
      res.status(400).json({ error: 'Nenhuma oferta de recuperação de streak disponível.' });
      return;
    }
    const user = await User.findById(req.userId!);
    if (!user) throw new Error('Usuário não encontrado após recuperar streak.');

    res.json({
      user: sanitizeUser(user),
      streak_atual: atomic.streak_atual ?? user.gamificacao.streak_atual,
      wallet_event: {
        currency: 'leaves', delta: -(atomic.spent ?? 0),
        balanceAfter: atomic.balance_after ?? user.cosmeticos.moedas, source: 'streak_recovery',
      },
    });
  } catch (error) {
    console.error('POST /api/workouts/streak/recover error:', error);
    res.status(500).json({ error: 'Erro ao recuperar a sequência.' });
  }
});

/** Usa `STREAK_RECORD_MATCH_COST` Folhas para igualar a sequência atual
    pro recorde pessoal (tile de Streak na Evolução do perfil). */
workoutsRouter.post('/streak/match-record', async (req: AuthRequest, res) => {
  try {
    const { data, error } = await getSupabase().rpc('match_streak_record_atomic', {
      p_user_id: req.userId!, p_today: getTodaySaoPaulo(),
    });
    if (error?.message.includes('insufficient_leaves')) {
      res.status(400).json({ error: `Folhas insuficientes. São necessárias ${STREAK_RECORD_MATCH_COST} Folhas.` });
      return;
    }
    if (error) throw error;
    const atomic = data as {
      status: 'matched' | 'already_at_record';
      streak_atual?: number;
      spent?: number;
      balance_after?: number;
    };
    if (atomic.status === 'already_at_record') {
      res.status(400).json({ error: 'Sua sequência já está no recorde.' });
      return;
    }
    const user = await User.findById(req.userId!);
    if (!user) throw new Error('Usuário não encontrado após igualar streak.');

    res.json({
      user: sanitizeUser(user),
      streak_atual: atomic.streak_atual ?? user.gamificacao.streak_atual,
      wallet_event: {
        currency: 'leaves', delta: -(atomic.spent ?? 0),
        balanceAfter: atomic.balance_after ?? user.cosmeticos.moedas, source: 'streak_recovery',
      },
    });
  } catch (error) {
    console.error('POST /api/workouts/streak/match-record error:', error);
    res.status(500).json({ error: 'Erro ao igualar a sequência ao recorde.' });
  }
});

/** Persiste histórico, recalcula streak/conquistas e aplica XP com teto diário. */
async function finalizeWorkoutCompletionReward(
  userId: string,
  history: { id: string; concluido_em: Date | string; xp_ganho: number },
) {
  const activeDay = await recordValidDailyAction(
    userId,
    'workout_completed',
    new Date(history.concluido_em),
  );
  await syncUserGamification(userId);
  const before = await User.findById(userId);
  if (!before) throw new Error('Usuário não encontrado ao finalizar treino.');
  const levelBefore = xpLevelFromTotal(before.gamificacao.nivel_xp);
  const reward = await awardFirstWorkoutXpOfDay(before, { historyId: history.id });
  const user = await User.findById(userId);
  if (!user) throw new Error('Usuário não encontrado após finalizar treino.');
  const levelAfter = xpLevelFromTotal(user.gamificacao.nivel_xp);
  return {
    reward,
    user,
    activeDayCreated: activeDay.created_day,
    levelUp:
      levelAfter > levelBefore ? { level_anterior: levelBefore, level_novo: levelAfter } : null,
  };
}

workoutsRouter.post('/complete', async (req: AuthRequest, res) => {
  try {
    const user = await User.findById(req.userId!);
    if (!user) {
      res.status(404).json({ error: 'Usuário não encontrado.' });
      return;
    }

    const {
      treino_nome,
      treino_tipo,
      exercicios,
      duracao_total_segundos,
      plano_dia_indice,
      completion_id,
    } = req.body;

    const completionId = typeof completion_id === 'string' ? completion_id.trim() : '';
    if (!treino_nome || !Array.isArray(exercicios) || exercicios.length === 0 || !completionId) {
      res.status(400).json({ error: 'Dados do treino inválidos.' });
      return;
    }
    if (completionId.length > 120) {
      res.status(400).json({ error: 'Identificador de conclusão inválido.' });
      return;
    }

    {
      const existing = await WorkoutHistory.findByCompletionId(user.id, completionId);
      if (existing) {
        const progression = await applyWorkoutCompletionProgression(user.id, existing.id);
        const finalized = await finalizeWorkoutCompletionReward(user.id, existing);
        res.json({
          history: { ...existing, xp_ganho: finalized.reward.xp },
          user: sanitizeUser(finalized.user),
          xp_ganho: finalized.reward.xp,
          abdoria_ganha: finalized.reward.leaves,
          moedas_ganhas: finalized.reward.leaves,
          first_workout_today: finalized.reward.first_workout_today,
          workout_daily_xp: finalized.reward.xp,
          streak_celebration: null,
          level_up: finalized.levelUp,
          rodada_completa: progression.round_completed,
        });
        return;
      }
    }

    const ciclosAtivos = normalizeCicloTreinos(
      user.preferencias?.ciclo_treinos as TreinoBase[] | undefined,
    );
    const tipoResolvido = (treino_tipo ?? 'custom') as TreinoTipo;
    if (tipoResolvido !== 'custom' && !ciclosAtivos.includes(tipoResolvido as TreinoBase)) {
      res.status(400).json({ error: 'Ciclo de treino inválido para este perfil.' });
      return;
    }

    const musculosSet = new Set<MusculoPrincipal>();
    const prevAchievements = new Set(user.gamificacao.conquistas);
    const slugs = exercicios.map((e: { slug: string }) => e.slug);
    const foundExercises = await Exercise.find({ slug: { $in: slugs } });
    const exerciseBySlug = new Map(foundExercises.map((ex) => [ex.slug, ex]));

    const resolvedExercises = exercicios.map(
      (e: {
        exercicio_id?: string;
        slug: string;
        nome: string;
        duracao_segundos: number;
        musculo_principal: MusculoPrincipal;
        series?: number;
        repeticoes_prescritas?: number;
        repeticoes_realizadas?: number;
        modo?: string;
        descanso_seg?: number;
      }) => {
        const found = exerciseBySlug.get(e.slug);
        if (!found || !found.ativo) {
          throw Object.assign(new Error('Exercício não disponível no catálogo.'), { status: 400 });
        }
        const mode = found.modo === 'tempo' ? 'tempo' : 'reps';
        const duration = Number(e.duracao_segundos);
        const series = e.series == null ? undefined : Number(e.series);
        const prescribedReps =
          e.repeticoes_prescritas == null ? undefined : Number(e.repeticoes_prescritas);
        const reps = e.repeticoes_realizadas == null ? undefined : Number(e.repeticoes_realizadas);
        if (!Number.isFinite(duration) || duration <= 0 || duration > 3600) {
          throw Object.assign(new Error('Duração do exercício inválida.'), { status: 400 });
        }
        if (series !== undefined && (!Number.isInteger(series) || series < 1 || series > 20)) {
          throw Object.assign(new Error('Número de séries inválido.'), { status: 400 });
        }
        if (reps !== undefined && (!Number.isInteger(reps) || reps < 1 || reps > 500)) {
          throw Object.assign(new Error('Número de repetições inválido.'), { status: 400 });
        }
        if (
          prescribedReps !== undefined &&
          (!Number.isInteger(prescribedReps) || prescribedReps < 1 || prescribedReps > 500)
        ) {
          throw Object.assign(new Error('Prescrição de repetições inválida.'), { status: 400 });
        }

        musculosSet.add(found.musculo_principal as MusculoPrincipal);
        if (found?.musculos_secundarios) {
          for (const m of found.musculos_secundarios) {
            musculosSet.add(m as MusculoPrincipal);
          }
        }

        return {
          exercicio_id: found.id,
          slug: found.slug,
          nome: found.nome_pt ?? found.nome,
          duracao_segundos: duration,
          musculo_principal: found.musculo_principal as MusculoPrincipal,
          series,
          repeticoes_prescritas: mode === 'reps' ? prescribedReps : undefined,
          repeticoes_realizadas: mode === 'reps' ? reps : undefined,
          modo: mode,
          descanso_seg:
            e.descanso_seg != null && Number.isFinite(Number(e.descanso_seg))
              ? Math.min(600, Math.max(0, Number(e.descanso_seg)))
              : undefined,
        };
      },
    );

    const musculos = [...musculosSet];
    const streakBefore = user.gamificacao.streak_atual;

    const previousHistories = await WorkoutHistory.find({ usuario_id: user.id });
    const previousRecords = computePersonalRecords(
      previousHistories as unknown as Array<{
        exercicios: WorkoutExerciseEntry[];
        concluido_em: Date | string;
      }>,
    );
    const newPersonalRecords = diffNewPersonalRecords(
      previousRecords,
      resolvedExercises as WorkoutExerciseEntry[],
    );

    const planoDiaIndice =
      plano_dia_indice != null && Number.isInteger(Number(plano_dia_indice))
        ? Number(plano_dia_indice)
        : null;

    const completion = await WorkoutHistory.createOnce({
      usuario_id: user.id,
      treino_nome,
      treino_tipo: tipoResolvido,
      exercicios: resolvedExercises,
      duracao_total_segundos: duracao_total_segundos ?? exercicios.length * 45,
      musculos_estimulados: musculos,
      concluido_em: new Date(),
      xp_ganho: 0,
      plano_dia_indice: planoDiaIndice,
      completion_id: completionId,
    });
    const history = completion.history;
    if (!completion.created) {
      const progression = await applyWorkoutCompletionProgression(user.id, history.id);
      const finalized = await finalizeWorkoutCompletionReward(user.id, history);
      res.json({
        history: { ...history, xp_ganho: finalized.reward.xp },
        user: sanitizeUser(finalized.user),
        xp_ganho: finalized.reward.xp,
        abdoria_ganha: finalized.reward.leaves,
        moedas_ganhas: finalized.reward.leaves,
        first_workout_today: finalized.reward.first_workout_today,
        workout_daily_xp: finalized.reward.xp,
        streak_celebration: null,
        level_up: finalized.levelUp,
        rodada_completa: progression.round_completed,
      });
      return;
    }

    const progression = await applyWorkoutCompletionProgression(user.id, history.id);
    const rodadaCompleta = progression.round_completed;

    const finalized = await finalizeWorkoutCompletionReward(user.id, history);
    const updatedUser = finalized.user;

    const newAchievements = updatedUser.gamificacao.conquistas.filter(
      (a) => !prevAchievements.has(a),
    );
    // Economy 2.0: primeiro treino do dia = XP uniforme 100–150 (fora do pool 100).
    // Claim atômico em daily_workout_rewards; segundo+ = 0. Missões/presente fora.
    const workoutReward = finalized.reward;
    const first_workout_today = workoutReward.first_workout_today;
    const xpAwarded = workoutReward.xp;
    const levelUp = finalized.levelUp;
    const abdoriaGanha = workoutReward.leaves;

    const streakAfter = updatedUser.gamificacao.streak_atual;
    const streakExtended =
      finalized.activeDayCreated &&
      !updatedUser.gamificacao.streak_freeze_notice_pending &&
      streakAfter > streakBefore;

    res.status(201).json({
      history: { ...history, xp_ganho: xpAwarded },
      user: sanitizeUser(updatedUser),
      xp_ganho: xpAwarded,
      abdoria_ganha: abdoriaGanha,
      moedas_ganhas: abdoriaGanha,
      first_workout_today,
      workout_daily_xp: xpAwarded,
      workout_xp_range: { min: WORKOUT_DAILY_XP_MIN, max: WORKOUT_DAILY_XP_MAX },
      streak_celebration: streakExtended
        ? { streak_atual: streakAfter, streak_anterior: streakBefore }
        : null,
      level_up: levelUp,
      rodada_completa: rodadaCompleta,
      new_achievements: newAchievements
        .map((id) => ACHIEVEMENT_BY_ID[id])
        .filter(Boolean)
        .map((a) => ({
          id: a!.id,
          titulo: a!.titulo,
          descricao: a!.descricao,
          icon: a!.icon,
        })),
      new_personal_records: newPersonalRecords,
    });
  } catch (error) {
    console.error('POST /api/workouts/complete error:', error);
    res.status(readWorkoutErrorStatus(error)).json({
      error: error instanceof Error ? error.message : 'Erro ao salvar treino.',
    });
  }
});
