import { ACHIEVEMENT_BY_ID } from '../../data/achievements.js';
import { getSupabase } from '../../db.js';
import { User, sanitizeUser } from '../../domain/User.js';
import { Activities, ActivityLogs } from '../../repositories/activities-repository.js';
import { getTodaySaoPaulo } from '../../utils/timezone.js';
import type { ActivityLogKind } from '../../../../shared/activities/index.js';
import {
  ACTIVITY_META_POINTS_TARGET,
  ACTIVITY_NOTE_DAILY_XP_CAP,
} from '../../../../shared/economy/activity-xp.js';
import { xpLevelFromTotal } from '../../types/index.js';
import { recordValidDailyAction } from '../active-day.js';
import { maybeUnlockDailyGift } from '../daily-gift.js';
import { syncUserGamification } from '../gamification.js';

export interface CompleteActivityInput {
  activityId: string;
  clientCompletionId: string;
  kind?: ActivityLogKind;
  metrics?: Record<string, unknown>;
  note?: string;
  occurrenceKey?: string;
  routineId?: string;
  durationMin?: number;
  value?: number;
  source?: 'quick' | 'routine';
}

interface AtomicActivityResult {
  status: 'awarded' | 'duplicate';
  xp?: number;
  meta_points_gained?: number;
  activity_points_today?: number;
  activity_points_target?: number;
  activity_xp_today?: number;
  activity_xp_cap?: number;
  duplicate?: boolean;
  routine_bonus_xp?: number;
  first_of_day?: boolean;
  grant?: { leaves?: number } | null;
}

function sanitizeCompletionMetrics(raw: Record<string, unknown> | undefined): Record<string, unknown> {
  if (raw == null) return {};
  const allowed = new Set(['valor', 'unit', 'unidade', 'distance', 'duration', 'count', 'observacao']);
  const protectedKeys = new Set(['routine_bonus_xp', 'xp_awarded', 'leaves_awarded', 'reward', 'source']);
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (protectedKeys.has(key)) {
      throw Object.assign(new Error('Métrica protegida.'), { status: 400 });
    }
    if (!allowed.has(key)) continue;
    if (typeof value === 'number' && !Number.isFinite(value)) {
      throw Object.assign(new Error('Métrica inválida.'), { status: 400 });
    }
    result[key] = typeof value === 'string' ? value.slice(0, 80) : value;
  }
  return result;
}

export async function completeActivity(userId: string, input: CompleteActivityInput) {
  if (!input.clientCompletionId || input.clientCompletionId.length > 120) {
    throw Object.assign(new Error('Identificador de conclusão inválido.'), { status: 400 });
  }
  const [activity, userBefore] = await Promise.all([
    Activities.findById(userId, input.activityId),
    User.findById(userId),
  ]);
  if (!activity || activity.archived_at) {
    throw Object.assign(new Error('Atividade não encontrada.'), {
      status: 404,
    });
  }

  if (!userBefore) throw Object.assign(new Error('Usuário não encontrado.'), { status: 404 });
  const previousAchievements = new Set(userBefore.gamificacao.conquistas);
  const streakBefore = userBefore.gamificacao.streak_atual;
  const levelBefore = xpLevelFromTotal(userBefore.gamificacao.nivel_xp);
  const now = new Date();
  const dayKey = getTodaySaoPaulo(now);
  const kind: ActivityLogKind = input.kind === 'minimum' ? 'minimum' : 'full';
  const metrics = sanitizeCompletionMetrics(input.metrics);
  if (input.durationMin != null && (!Number.isFinite(input.durationMin) || input.durationMin <= 0)) {
    throw Object.assign(new Error('Duração inválida.'), { status: 400 });
  }
  if (input.value != null && (!Number.isFinite(input.value) || input.value <= 0)) {
    throw Object.assign(new Error('Valor inválido.'), { status: 400 });
  }

  const { data, error } = await getSupabase().rpc('complete_activity_atomic', {
    p_user_id: userId,
    p_activity_id: activity.id,
    p_client_completion_id: input.clientCompletionId,
    p_kind: kind,
    p_day_key: dayKey,
    p_completed_at: now.toISOString(),
    p_occurrence_key: input.occurrenceKey ?? dayKey,
    p_routine_id: input.routineId ?? null,
    p_metrics: metrics,
    p_note: input.note ?? null,
    p_duration_min: input.durationMin ?? null,
    p_value: input.value ?? null,
    p_source: input.source ?? (input.routineId ? 'routine' : 'quick'),
  });
  if (error) throw error;

  const atomic = data as AtomicActivityResult;
  const duplicate = atomic.status === 'duplicate';
  const xpAwarded = duplicate ? 0 : Math.max(0, Number(atomic.xp ?? 0));
  const routineBonus = duplicate ? 0 : Math.max(0, Number(atomic.routine_bonus_xp ?? 0));
  const log = await ActivityLogs.findByClientCompletion(userId, input.clientCompletionId);
  if (!log) throw new Error('Conclusão de atividade não encontrada após persistência.');

  const completedAt = new Date(log.completed_at);
  if (Number.isNaN(completedAt.getTime())) {
    throw new Error('Conclusão de atividade persistida com timestamp inválido.');
  }
  const persistedActionSource = log.kind === 'minimum' ? 'activity_minimum_completed' : 'activity_completed';
  const activeDay = await recordValidDailyAction(userId, persistedActionSource, completedAt);
  const persistedRoutineBonus = Math.max(0, Number(log.metrics.routine_bonus_xp ?? 0));
  if (log.routine_id && persistedRoutineBonus > 0) {
    await recordValidDailyAction(userId, 'routine_completed', completedAt);
  }

  if (Number(atomic.activity_points_today ?? 0) >= ACTIVITY_META_POINTS_TARGET) {
    await maybeUnlockDailyGift(userId, log.day_key);
  }

  const updated = await syncUserGamification(userId);
  const effectiveUser = updated ?? (await User.findById(userId)) ?? userBefore;
  const streakAfter = effectiveUser.gamificacao.streak_atual;
  const levelAfter = xpLevelFromTotal(effectiveUser.gamificacao.nivel_xp);
  const newAchievements = effectiveUser.gamificacao.conquistas
    .filter((id) => !previousAchievements.has(id))
    .map((id) => ACHIEVEMENT_BY_ID[id])
    .filter(Boolean)
    .map((achievement) => ({
      id: achievement!.id,
      titulo: achievement!.titulo,
      descricao: achievement!.descricao,
      icon: achievement!.icon,
    }));

  return {
    duplicate,
    log,
    user: sanitizeUser(effectiveUser),
    xp_ganho: xpAwarded,
    meta_points_gained: duplicate ? 0 : Math.max(0, Number(atomic.meta_points_gained ?? 0)),
    activity_points_today: Math.max(0, Number(atomic.activity_points_today ?? 0)),
    activity_points_target: Math.max(1, Number(atomic.activity_points_target ?? ACTIVITY_META_POINTS_TARGET)),
    activity_xp_today: Math.max(0, Number(atomic.activity_xp_today ?? 0)),
    activity_xp_cap: Math.max(1, Number(atomic.activity_xp_cap ?? ACTIVITY_NOTE_DAILY_XP_CAP)),
    abdoria_ganha: duplicate ? 0 : Math.max(0, Number(atomic.grant?.leaves ?? 0)),
    streak_celebration:
      activeDay?.created_day === true &&
      !effectiveUser.gamificacao.streak_freeze_notice_pending &&
      streakAfter > streakBefore
        ? { streak_atual: streakAfter, streak_anterior: streakBefore }
        : null,
    level_up: !duplicate && levelAfter > levelBefore ? { level_anterior: levelBefore, level_novo: levelAfter } : null,
    new_achievements: duplicate ? [] : newAchievements,
    routine_bonus_xp: routineBonus,
    first_of_day: !duplicate && atomic.first_of_day === true,
  };
}
