import { randomUUID } from 'node:crypto';
import { getSupabase } from '../db.js';
import { Activities, Routines } from '../repositories/activities-repository.js';
import { recordValidDailyAction } from './active-day.js';
import { syncUserGamification } from './gamification.js';
import { User, sanitizeUser } from '../domain/User.js';
import { xpLevelFromTotal } from '../types/index.js';
import { normalizeActivitySchedule } from '../../../shared/activities/schedule.js';
import { getTodaySaoPaulo } from '../../../shared/utils/timezone.js';
import {
  isDayKey,
  normalizeRoutineBlock,
  ROUTINE_BLOCKS_MAX,
  suggestForTitle,
  type RoutineBlock,
  type RoutineBlockLog,
  type RoutineLogStatus,
} from '../../../shared/routine/index.js';

const BLOCK_COLUMNS =
  'id,title,icon,tone,kind,start_time,duration_min,weekdays,once_date,reminder,steps,sort_order,plan_ref,archived_at,created_at,updated_at';
const LOG_COLUMNS = 'id,block_id,day_key,status,completed_at,on_time,xp_awarded';

function httpError(status: number, message: string) {
  return Object.assign(new Error(message), { status });
}

function toBlock(row: Record<string, unknown>): RoutineBlock {
  return {
    ...(row as unknown as RoutineBlock),
    weekdays: Array.isArray(row.weekdays) ? row.weekdays.map(Number) : [],
    once_date: row.once_date ? String(row.once_date).slice(0, 10) : null,
    steps: Array.isArray(row.steps) ? (row.steps as RoutineBlock['steps']) : [],
  };
}

function toLog(row: Record<string, unknown>): RoutineBlockLog {
  return { ...(row as unknown as RoutineBlockLog), day_key: String(row.day_key).slice(0, 10) };
}

export async function listRoutineBlocks(userId: string): Promise<RoutineBlock[]> {
  // A importação é um bônus para contas antigas: se falhar, a Rotina continua abrindo.
  try {
    await importLegacyRoutineOnce(userId);
  } catch (error) {
    console.error('importLegacyRoutineOnce error:', error);
  }
  const { data, error } = await getSupabase()
    .from('routine_blocks')
    .select(BLOCK_COLUMNS)
    .eq('user_id', userId)
    .is('archived_at', null)
    .order('sort_order', { ascending: true });
  if (error) throw error;
  return (data ?? []).map((row) => toBlock(row as Record<string, unknown>));
}

/** Cria ou substitui um bloco pelo id gerado no aparelho (repetir é seguro). */
export async function upsertRoutineBlock(userId: string, raw: unknown): Promise<RoutineBlock> {
  const parsed = normalizeRoutineBlock(raw);
  if (!parsed.ok) throw httpError(400, parsed.error);
  const sb = getSupabase();
  const { data: existing, error: findError } = await sb
    .from('routine_blocks')
    .select('id,user_id')
    .eq('id', parsed.block.id)
    .maybeSingle();
  if (findError) throw findError;
  if (existing && existing.user_id !== userId) throw httpError(404, 'Bloco não encontrado.');
  if (!existing) {
    const { count, error: countError } = await sb
      .from('routine_blocks')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)
      .is('archived_at', null);
    if (countError) throw countError;
    if ((count ?? 0) >= ROUTINE_BLOCKS_MAX) throw httpError(409, `Limite de ${ROUTINE_BLOCKS_MAX} blocos.`);
  }
  const { data, error } = await sb
    .from('routine_blocks')
    .upsert({ ...parsed.block, user_id: userId, archived_at: null, updated_at: new Date().toISOString() })
    .select(BLOCK_COLUMNS)
    .single();
  if (error) throw error;
  return toBlock(data as Record<string, unknown>);
}

export async function archiveRoutineBlock(userId: string, blockId: string): Promise<void> {
  const { error } = await getSupabase()
    .from('routine_blocks')
    .update({ archived_at: new Date().toISOString() })
    .eq('id', blockId)
    .eq('user_id', userId)
    .is('archived_at', null);
  if (error) throw error;
}

export async function listRoutineLogs(userId: string, from: string, to: string): Promise<RoutineBlockLog[]> {
  if (!isDayKey(from) || !isDayKey(to)) throw httpError(400, 'Período inválido.');
  const { data, error } = await getSupabase()
    .from('routine_block_logs')
    .select(LOG_COLUMNS)
    .eq('user_id', userId)
    .gte('day_key', from)
    .lte('day_key', to);
  if (error) throw error;
  return (data ?? []).map((row) => toLog(row as Record<string, unknown>));
}

/** Dias do período em que o XP da rotina já foi pago (o app não comemora de novo). */
export async function listRoutineAwardedDays(userId: string, from: string, to: string): Promise<string[]> {
  if (!isDayKey(from) || !isDayKey(to)) throw httpError(400, 'Período inválido.');
  const { data, error } = await getSupabase()
    .from('routine_day_bonuses')
    .select('day_key')
    .eq('user_id', userId)
    .gte('day_key', from)
    .lte('day_key', to);
  if (error) throw error;
  return (data ?? []).map((row) => String(row.day_key).slice(0, 10));
}

export interface RoutineLogInput {
  op_id: string;
  day_key: string;
  status: RoutineLogStatus;
  completed_at?: string;
  on_time?: boolean;
}

/** Conclui, pula ou desfaz um bloco num dia. Idempotente por `op_id`. */
export async function logRoutineBlock(userId: string, blockId: string, input: RoutineLogInput) {
  if (!/^[0-9a-f-]{36}$/i.test(String(input.op_id ?? ''))) throw httpError(400, 'Operação inválida.');
  if (!isDayKey(input.day_key)) throw httpError(400, 'Dia inválido.');
  if (!['done', 'skipped', 'undone'].includes(input.status)) throw httpError(400, 'Estado inválido.');
  const completedAt = input.completed_at && Number.isFinite(Date.parse(input.completed_at))
    ? new Date(Math.min(Date.parse(input.completed_at), Date.now()))
    : new Date();
  // O dia fecha à meia-noite: só dá para marcar/desmarcar enquanto o registro é do próprio dia.
  // Offline continua valendo, porque `completed_at` é a hora em que a pessoa tocou.
  if (input.day_key < getTodaySaoPaulo(completedAt)) throw httpError(422, 'Esse dia já foi encerrado e não pode mais ser alterado.');

  const before = await User.findById(userId, { lean: true });
  if (!before) throw httpError(404, 'Usuário não encontrado.');
  const levelBefore = xpLevelFromTotal(before.gamificacao.nivel_xp);
  // Sequência 1.0 é semanal: a comemoração acontece quando a semana é garantida.
  const streakBefore = Number(before.gamificacao.semanas_atual ?? 0);

  const { data, error } = await getSupabase().rpc('complete_routine_block_atomic', {
    p_user_id: userId,
    p_block_id: blockId,
    p_op_id: input.op_id,
    p_day_key: input.day_key,
    p_status: input.status,
    p_completed_at: completedAt.toISOString(),
    p_on_time: input.on_time === true,
  });
  if (error) {
    if (error.message?.includes('routine_block_not_found')) throw httpError(404, 'Bloco não encontrado.');
    if (error.message?.includes('invalid_routine_day')) throw httpError(422, 'Esse dia já não pode ser alterado.');
    throw error;
  }
  const result = data as { duplicate: boolean; log: Record<string, unknown>; xp: number; day_complete?: boolean };

  if (!result.duplicate && input.status === 'done') {
    // Marcar um bloco de dias anteriores conta como dia ativo naquele dia, não hoje.
    const activeAt = getTodaySaoPaulo(completedAt) === input.day_key ? completedAt : new Date(`${input.day_key}T12:00:00-03:00`);
    await recordValidDailyAction(userId, 'routine_completed', activeAt);
  }
  const user = (await syncUserGamification(userId)) ?? (await User.findById(userId));
  if (!user) throw httpError(404, 'Usuário não encontrado.');
  const levelAfter = xpLevelFromTotal(user.gamificacao.nivel_xp);
  const streakAfter = Number(user.gamificacao.semanas_atual ?? 0);

  return {
    duplicate: result.duplicate,
    log: toLog(result.log),
    xp_ganho: Number(result.xp ?? 0),
    /** true quando esta conclusão fechou o dia e pagou o XP da rotina. */
    day_complete: result.day_complete === true,
    level_up: levelAfter > levelBefore ? { level_anterior: levelBefore, level_novo: levelAfter } : null,
    streak_celebration:
      streakAfter > streakBefore
        ? { streak_atual: streakAfter, streak_anterior: streakBefore }
        : null,
    user: sanitizeUser(user),
  };
}

/**
 * Converte Atividades e Rotinas antigas em blocos, uma única vez por conta.
 * As tabelas antigas ficam intactas como histórico.
 */
export async function importLegacyRoutineOnce(userId: string): Promise<number> {
  const sb = getSupabase();
  const { data: done, error: doneError } = await sb
    .from('routine_imports')
    .select('user_id')
    .eq('user_id', userId)
    .maybeSingle();
  if (doneError) throw doneError;
  if (done) return 0;

  const [activities, routines] = await Promise.all([Activities.list(userId), Routines.list(userId)]);
  const rows: Array<Record<string, unknown>> = [];
  let order = 0;
  const base = (name: string, legacyRef: string, scheduleRaw: unknown, time: string | null, reminderEnabled: boolean, offset: number) => {
    const schedule = normalizeActivitySchedule(scheduleRaw);
    const suggestion = suggestForTitle(name);
    const onceDate = schedule.kind === 'once' && schedule.once_at ? schedule.once_at.slice(0, 10) : null;
    return {
      id: randomUUID(),
      user_id: userId,
      title: name.slice(0, 48) || 'Bloco',
      icon: suggestion?.icon ?? 'circle-check',
      tone: suggestion?.tone ?? 'rotina',
      kind: 'task',
      start_time: time,
      duration_min: suggestion?.duration_min ?? 30,
      weekdays: onceDate ? [] : schedule.kind === 'weekdays' && schedule.weekdays?.length ? schedule.weekdays : [0, 1, 2, 3, 4, 5, 6],
      once_date: onceDate,
      reminder: { enabled: reminderEnabled && time !== null, offset_min: Math.max(0, Math.min(120, offset)), at_end: false, follow_up: false },
      steps: [] as Array<{ id: string; title: string }>,
      sort_order: order++,
      legacy_ref: legacyRef,
    };
  };

  for (const activity of activities.filter((item) => !item.archived_at)) {
    const times = normalizeActivitySchedule(activity.schedule).times ?? [];
    const slots = times.length ? times : [null];
    for (const time of slots) {
      rows.push(base(activity.name, `activity:${activity.id}:${time ?? 'any'}`, activity.schedule, time,
        activity.reminder?.enabled === true, activity.reminder?.offset_min ?? 0));
    }
  }
  for (const routine of routines.filter((item) => !item.archived_at)) {
    const schedule = normalizeActivitySchedule(routine.schedule);
    const row = base(routine.name, `routine:${routine.id}`, routine.schedule, schedule.times?.[0] ?? null,
      routine.reminder?.enabled === true, routine.reminder?.offset_min ?? 0);
    const names = new Map(activities.map((activity) => [activity.id, activity.name]));
    row.steps = (routine.items ?? [])
      .map((item) => ({ id: item.activity_id.slice(0, 40), title: (names.get(item.activity_id) ?? '').slice(0, 48) }))
      .filter((step) => step.title)
      .slice(0, 12);
    rows.push(row);
  }

  const capped = rows.slice(0, ROUTINE_BLOCKS_MAX);
  if (capped.length) {
    const { error } = await sb.from('routine_blocks').upsert(capped, { onConflict: 'user_id,legacy_ref', ignoreDuplicates: true });
    if (error) throw error;
  }
  const { error: markError } = await sb
    .from('routine_imports')
    .upsert({ user_id: userId, blocks_created: capped.length }, { onConflict: 'user_id', ignoreDuplicates: true });
  if (markError) throw markError;
  return capped.length;
}

/** Blocos e conclusões de hoje para o dispatcher de avisos (sem disparar a importação). */
export async function loadRoutineReminderState(userId: string, todayKey: string) {
  const sb = getSupabase();
  const [blocks, logs] = await Promise.all([
    sb.from('routine_blocks').select(BLOCK_COLUMNS).eq('user_id', userId).is('archived_at', null),
    sb.from('routine_block_logs').select('block_id,status').eq('user_id', userId).eq('day_key', todayKey),
  ]);
  if (blocks.error) throw blocks.error;
  if (logs.error) throw logs.error;
  return {
    blocks: (blocks.data ?? []).map((row) => toBlock(row as Record<string, unknown>)),
    doneToday: new Set((logs.data ?? []).filter((row) => row.status === 'done').map((row) => String(row.block_id))),
  };
}
