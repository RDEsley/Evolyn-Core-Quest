/** Rotina 1.0: blocos semanais com horário. Substitui Atividades e Rotinas antigas. */

/** Tarefa: tem ✓ e rende XP. Aviso: só lembra (ex.: "Trabalhar", "Acabou o trabalho"). */
export type RoutineBlockKind = 'task' | 'notice';

export type RoutineTone =
  | 'brand'
  | 'rotina'
  | 'treino'
  | 'alimentacao'
  | 'xp'
  | 'social'
  | 'dourada'
  | 'lilas';

export interface RoutineBlockReminder {
  enabled: boolean;
  /** Minutos antes do início (0 = na hora). */
  offset_min: number;
  /** Também avisa quando o bloco termina. */
  at_end: boolean;
  /** Tarefa não concluída: lembra de novo 15 min depois do fim. */
  follow_up: boolean;
}

export interface RoutineBlockStep {
  id: string;
  title: string;
}

export interface RoutineBlock {
  id: string;
  user_id?: string;
  title: string;
  icon: string;
  tone: RoutineTone;
  kind: RoutineBlockKind;
  /** HH:MM. null = "qualquer hora" do dia. */
  start_time: string | null;
  duration_min: number;
  /** 0 = domingo ... 6 = sábado. Vazio quando é data única. */
  weekdays: number[];
  /** YYYY-MM-DD quando o bloco acontece uma vez só. */
  once_date: string | null;
  reminder: RoutineBlockReminder;
  steps: RoutineBlockStep[];
  sort_order: number;
  /** Origem quando o bloco vem de um plano: 'training' ou 'nutrition:<refeição>'. */
  plan_ref?: string | null;
  archived_at?: string | null;
  created_at?: string;
  updated_at?: string;
}

export type RoutineLogStatus = 'done' | 'skipped' | 'undone';

export interface RoutineBlockLog {
  id: string;
  block_id: string;
  day_key: string;
  status: RoutineLogStatus;
  completed_at: string;
  on_time: boolean;
  xp_awarded: number;
}

export interface RoutineLogResult {
  log: RoutineBlockLog;
  xp_ganho: number;
  /** true quando esta conclusão fechou o dia e pagou o XP da rotina. */
  day_complete: boolean;
  duplicate: boolean;
  level_up?: { level_anterior: number; level_novo: number } | null;
}

export const ROUTINE_TITLE_MAX = 48;
export const ROUTINE_BLOCKS_MAX = 120;
export const ROUTINE_STEPS_MAX = 12;
export const ROUTINE_DURATION_MIN = 5;
export const ROUTINE_DURATION_MAX = 720;
/** Concluir offline sincroniza depois; o servidor aceita até 7 dias de atraso. */
export const ROUTINE_LOG_MAX_DAYS_BACK = 7;

export const DEFAULT_ROUTINE_REMINDER: RoutineBlockReminder = {
  enabled: true,
  offset_min: 0,
  at_end: false,
  follow_up: false,
};

export const ROUTINE_TONES: readonly RoutineTone[] = [
  'rotina',
  'brand',
  'treino',
  'alimentacao',
  'xp',
  'social',
  'dourada',
  'lilas',
];

const PLAN_REF_RE = /^[a-z]+(?::[a-z_]+)?$/;
const TIME_RE = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isRoutineTime(value: unknown): value is string {
  return typeof value === 'string' && TIME_RE.test(value);
}

export function isDayKey(value: unknown): value is string {
  return typeof value === 'string' && DAY_RE.test(value) && Number.isFinite(Date.parse(`${value}T12:00:00Z`));
}

export function timeToMinutes(time: string): number {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
}

export function minutesToTime(total: number): string {
  const wrapped = ((Math.round(total) % 1440) + 1440) % 1440;
  return `${String(Math.floor(wrapped / 60)).padStart(2, '0')}:${String(wrapped % 60).padStart(2, '0')}`;
}

/** Valida e normaliza um bloco vindo do cliente. Retorna erro em português ou o bloco limpo. */
export function normalizeRoutineBlock(
  raw: unknown,
): { ok: true; block: Omit<RoutineBlock, 'user_id' | 'created_at' | 'updated_at' | 'archived_at'> } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object') return { ok: false, error: 'Bloco inválido.' };
  const v = raw as Record<string, unknown>;
  const id = typeof v.id === 'string' ? v.id.trim() : '';
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { ok: false, error: 'Identificador do bloco inválido.' };
  const title = typeof v.title === 'string' ? v.title.trim().slice(0, ROUTINE_TITLE_MAX) : '';
  if (!title) return { ok: false, error: 'Dê um nome ao bloco.' };
  const kind: RoutineBlockKind = v.kind === 'notice' ? 'notice' : 'task';
  const tone = ROUTINE_TONES.includes(v.tone as RoutineTone) ? (v.tone as RoutineTone) : 'rotina';
  const icon = typeof v.icon === 'string' && /^[a-z0-9-]{1,32}$/.test(v.icon) ? v.icon : 'circle-check';
  const start_time = v.start_time == null || v.start_time === '' ? null : isRoutineTime(v.start_time) ? v.start_time : undefined;
  if (start_time === undefined) return { ok: false, error: 'Horário inválido.' };
  const duration = Math.round(Number(v.duration_min));
  const duration_min = Number.isFinite(duration)
    ? Math.min(ROUTINE_DURATION_MAX, Math.max(ROUTINE_DURATION_MIN, duration))
    : 30;
  const once_date = v.once_date == null || v.once_date === '' ? null : isDayKey(v.once_date) ? v.once_date : undefined;
  if (once_date === undefined) return { ok: false, error: 'Data inválida.' };
  const weekdays = once_date
    ? []
    : [...new Set((Array.isArray(v.weekdays) ? v.weekdays : []).map(Number))]
        .filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)
        .sort((a, b) => a - b);
  if (!once_date && weekdays.length === 0) return { ok: false, error: 'Escolha pelo menos um dia.' };
  const r = (v.reminder && typeof v.reminder === 'object' ? v.reminder : {}) as Record<string, unknown>;
  const offset = Math.round(Number(r.offset_min));
  const reminder: RoutineBlockReminder = {
    enabled: r.enabled !== false && start_time !== null,
    offset_min: Number.isFinite(offset) ? Math.min(120, Math.max(0, offset)) : 0,
    at_end: r.at_end === true,
    follow_up: kind === 'task' && r.follow_up === true,
  };
  const steps = (Array.isArray(v.steps) ? v.steps : [])
    .map((step) => {
      const s = (step && typeof step === 'object' ? step : {}) as Record<string, unknown>;
      return {
        id: typeof s.id === 'string' && s.id ? s.id.slice(0, 40) : '',
        title: typeof s.title === 'string' ? s.title.trim().slice(0, ROUTINE_TITLE_MAX) : '',
      };
    })
    .filter((step) => step.id && step.title)
    .slice(0, ROUTINE_STEPS_MAX);
  const plan_ref = typeof v.plan_ref === 'string' && PLAN_REF_RE.test(v.plan_ref) ? v.plan_ref : null;
  const order = Math.round(Number(v.sort_order));
  return {
    ok: true,
    block: {
      id,
      title,
      icon,
      tone,
      kind,
      start_time,
      duration_min,
      weekdays,
      once_date,
      reminder,
      steps,
      sort_order: Number.isFinite(order) ? order : 0,
      plan_ref,
    },
  };
}
