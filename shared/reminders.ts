import { type PersonalNotificationIcon } from './notification-catalog.js';
import type {
  ActivityRecord,
  ActivitySchedule,
  RoutineItemRecord,
  RoutineRecord,
} from './activities/types.js';
import type { AbTrainingProfileV2 } from './types/index.js';
import { minutesToTime, timeToMinutes, type RoutineBlock } from './routine/types.js';
import { normalizeWeightReminder, type NutritionWeightReminder } from './nutrition/index.js';
import { normalizeTrainingReminder } from './ab-training-profile.js';
import { normalizeActivitySchedule } from './activities/schedule.js';
import { isRoutineFullyRunnable, resolveRoutineHealth } from './activities/routine-health.js';
import {
  DEFAULT_REMINDER_SOUND,
  normalizeReminderSound,
  type ReminderSoundId,
} from './reminder-sounds.js';

export const PERSONAL_NOTIFICATION_VERSION = 2 as const;
export const PERSONAL_NOTIFICATION_MAX_REQUESTS = 64;

/**
 * Saved routine notifications are temporarily hidden from delivery while the
 * Activities routine editor is being retired. Routine records remain intact.
 * Flip this single flag only when the complete routine reminder UX returns.
 */
export const ROUTINE_REMINDER_DELIVERY_ENABLED = false;

/** Central delivery guard shared by native, web and server dispatchers. */
export function filterRoutineRemindersForDelivery<T extends { id: string }>(
  reminders: T[],
): T[] {
  if (ROUTINE_REMINDER_DELIVERY_ENABLED) return reminders;
  return reminders.filter(
    (reminder) =>
      !reminder.id.startsWith('routine:') &&
      !reminder.id.startsWith('routine-item:') &&
      !reminder.id.startsWith('routine-followup:'),
  );
}

/**
 * Distribui o teto de slots nativos de forma justa entre lembretes (round-robin).
 * Impede que um único reminder com muitas combinações consuma todos os 64.
 */
export function packNativeSchedulesFairly<T extends { reminderId: string }>(
  planned: T[],
  max = PERSONAL_NOTIFICATION_MAX_REQUESTS,
): T[] {
  if (planned.length <= max) return planned;
  const buckets = new Map<string, T[]>();
  for (const item of planned) {
    const list = buckets.get(item.reminderId) ?? [];
    list.push(item);
    buckets.set(item.reminderId, list);
  }
  const keys = [...buckets.keys()];
  const cursors = Object.fromEntries(keys.map((key) => [key, 0]));
  const packed: T[] = [];
  while (packed.length < max) {
    let progressed = false;
    for (const key of keys) {
      const list = buckets.get(key)!;
      const index = cursors[key]!;
      if (index >= list.length) continue;
      packed.push(list[index]!);
      cursors[key] = index + 1;
      progressed = true;
      if (packed.length >= max) break;
    }
    if (!progressed) break;
  }
  return packed;
}

export type { PersonalNotificationIcon } from './notification-catalog.js';
export type PersonalNotificationColor =
  'neutral' | 'emerald' | 'sky' | 'indigo' | 'violet' | 'amber' | 'coral' | 'rose';

export type PersonalNotificationSchedule =
  | { kind: 'once'; at: string }
  | {
      kind: 'recurring';
      times: string[];
      weekdays: number[];
      interval?: { minutes: number; start: string; end: string };
    };

export function generateReminderIntervalTimes(
  start: string,
  end: string,
  minutes: number,
): string[] {
  const validTime = (value: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
  if (!validTime(start) || !validTime(end) || !Number.isInteger(minutes) || minutes < 15 || minutes > 240) {
    return [];
  }
  const [startHour, startMinute] = start.split(':').map(Number);
  const [endHour, endMinute] = end.split(':').map(Number);
  const startAt = startHour! * 60 + startMinute!;
  const endAt = endHour! * 60 + endMinute!;
  if (endAt <= startAt) return [];
  const result: string[] = [];
  for (let current = startAt; current < endAt; current += minutes) {
    result.push(`${String(Math.floor(current / 60)).padStart(2, '0')}:${String(current % 60).padStart(2, '0')}`);
  }
  return result;
}

export interface PersonalizedReminder {
  version: typeof PERSONAL_NOTIFICATION_VERSION;
  id: string;
  title: string;
  message: string;
  icon: PersonalNotificationIcon;
  color: PersonalNotificationColor;
  /** Som nativo; lembretes antigos sem o campo usam o padrão do app. */
  sound: ReminderSoundId;
  /** Volume configurada do copo; usada somente na ação contextual do MyPlant. */
  waterAmountMl?: number;
  schedule: PersonalNotificationSchedule;
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
}

interface LegacyPersonalizedReminder {
  id?: unknown;
  title?: unknown;
  message?: unknown;
  time?: unknown;
  weekdays?: unknown;
  skin?: unknown;
  enabled?: unknown;
  createdAt?: unknown;
}

export interface NativeNotificationScheduleDescriptor {
  occurrenceKey: string;
  at?: string;
  on?: { weekday?: number; hour: number; minute: number };
}

export const PERSONAL_NOTIFICATION_ICONS: ReadonlyArray<{
  id: PersonalNotificationIcon;
  label: string;
}> = [
  { id: 'neutral', label: 'Geral' },
  { id: 'water', label: 'Água' },
  { id: 'leaf', label: 'Folha' },
  { id: 'workout', label: 'Treino' },
  { id: 'study', label: 'Estudo' },
  { id: 'health', label: 'Saúde' },
  { id: 'alarm', label: 'Alarme' },
  { id: 'heart', label: 'Coração' },
  { id: 'star', label: 'Estrela' },
  { id: 'moon', label: 'Noite' },
  { id: 'coffee', label: 'Café' },
  { id: 'brain', label: 'Foco' },
  { id: 'meal', label: 'Refeição' },
  { id: 'apple', label: 'Alimentação' },
  { id: 'calendar', label: 'Agenda' },
  { id: 'checklist', label: 'Lista' },
  { id: 'medication', label: 'Medicamento' },
] as const;

export const PERSONAL_NOTIFICATION_COLORS: ReadonlyArray<{
  id: PersonalNotificationColor;
  label: string;
  hex: string;
}> = [
  { id: 'neutral', label: 'Neutro', hex: '#64748b' },
  { id: 'emerald', label: 'Verde', hex: '#059669' },
  { id: 'sky', label: 'Azul', hex: '#0284c7' },
  { id: 'indigo', label: 'Índigo', hex: '#4f46e5' },
  { id: 'violet', label: 'Violeta', hex: '#7c3aed' },
  { id: 'amber', label: 'Âmbar', hex: '#d97706' },
  { id: 'coral', label: 'Coral', hex: '#e85d4a' },
  { id: 'rose', label: 'Rosa', hex: '#e11d48' },
] as const;

const ICONS = new Set(PERSONAL_NOTIFICATION_ICONS.map(({ id }) => id));
const COLORS = new Set(PERSONAL_NOTIFICATION_COLORS.map(({ id }) => id));
const ALL_WEEKDAYS = [0, 1, 2, 3, 4, 5, 6] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function isTime(value: unknown): value is string {
  return typeof value === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);
}

function validIso(value: unknown): string | null {
  if (typeof value !== 'string' || !Number.isFinite(new Date(value).getTime())) return null;
  return value;
}

export function normalizeReminderWeekdays(days: unknown): number[] {
  if (!Array.isArray(days)) return [];
  return [
    ...new Set(days.filter((day) => Number.isInteger(day) && Number(day) >= 0 && Number(day) <= 6)),
  ]
    .map(Number)
    .sort((a, b) => a - b);
}

export function normalizeReminderTimes(times: unknown): string[] {
  if (!Array.isArray(times)) return [];
  return [...new Set(times.filter(isTime))].sort();
}

function migrateLegacyReminder(value: LegacyPersonalizedReminder): PersonalizedReminder | null {
  const id = typeof value.id === 'string' ? value.id.trim() : '';
  const title = typeof value.title === 'string' ? value.title.trim().slice(0, 60) : '';
  const time = isTime(value.time) ? value.time : null;
  const weekdays = normalizeReminderWeekdays(value.weekdays);
  if (!id || !title || !time || weekdays.length === 0) return null;
  const createdAt = validIso(value.createdAt) ?? new Date(0).toISOString();
  const legacySkin = typeof value.skin === 'string' ? value.skin : '';
  const colorBySkin: Record<string, PersonalNotificationColor> = {
    calm: 'sky',
    energy: 'amber',
    focus: 'violet',
    nature: 'emerald',
    minimal: 'neutral',
  };
  return {
    version: PERSONAL_NOTIFICATION_VERSION,
    id,
    title,
    message: typeof value.message === 'string' ? value.message.trim().slice(0, 160) : '',
    icon: 'neutral',
    color: colorBySkin[legacySkin] ?? 'neutral',
    sound: DEFAULT_REMINDER_SOUND,
    schedule: { kind: 'recurring', times: [time], weekdays },
    enabled: value.enabled !== false,
    createdAt,
    updatedAt: createdAt,
  };
}

export function normalizePersonalizedReminder(raw: unknown): PersonalizedReminder | null {
  if (!isRecord(raw)) return null;
  if (raw.version !== PERSONAL_NOTIFICATION_VERSION) {
    return migrateLegacyReminder(raw as LegacyPersonalizedReminder);
  }

  const id = typeof raw.id === 'string' ? raw.id.trim() : '';
  const title = typeof raw.title === 'string' ? raw.title.trim().slice(0, 60) : '';
  if (!id || !title || !isRecord(raw.schedule)) return null;

  let schedule: PersonalNotificationSchedule | null = null;
  if (raw.schedule.kind === 'once') {
    const at = validIso(raw.schedule.at);
    if (at) schedule = { kind: 'once', at };
  } else if (raw.schedule.kind === 'recurring') {
    const times = normalizeReminderTimes(raw.schedule.times);
    const weekdays = normalizeReminderWeekdays(raw.schedule.weekdays);
    const rawInterval = isRecord(raw.schedule.interval) ? raw.schedule.interval : null;
    const interval = rawInterval &&
      typeof rawInterval.start === 'string' &&
      typeof rawInterval.end === 'string' &&
      Number.isInteger(rawInterval.minutes)
      ? {
          start: rawInterval.start,
          end: rawInterval.end,
          minutes: Number(rawInterval.minutes),
        }
      : null;
    const intervalTimes = interval
      ? generateReminderIntervalTimes(interval.start, interval.end, interval.minutes)
      : [];
    if (
      times.length > 0 &&
      weekdays.length > 0 &&
      (!rawInterval || (intervalTimes.length > 0 && times.join(',') === intervalTimes.join(',')))
    ) {
      schedule = {
        kind: 'recurring',
        times,
        weekdays,
        ...(interval ? { interval } : {}),
      };
    }
  }
  if (!schedule) return null;

  const createdAt = validIso(raw.createdAt) ?? new Date(0).toISOString();
  return {
    version: PERSONAL_NOTIFICATION_VERSION,
    id,
    title,
    message: typeof raw.message === 'string' ? raw.message.trim().slice(0, 160) : '',
    icon: ICONS.has(raw.icon as PersonalNotificationIcon)
      ? (raw.icon as PersonalNotificationIcon)
      : 'neutral',
    color: COLORS.has(raw.color as PersonalNotificationColor)
      ? (raw.color as PersonalNotificationColor)
      : 'neutral',
    sound: normalizeReminderSound(raw.sound),
    schedule,
    enabled: raw.enabled !== false,
    createdAt,
    updatedAt: validIso(raw.updatedAt) ?? createdAt,
  };
}

export function normalizePersonalizedReminders(raw: unknown): PersonalizedReminder[] {
  if (!Array.isArray(raw)) return [];
  const ids = new Set<string>();
  const result: PersonalizedReminder[] = [];
  for (const entry of raw) {
    const reminder = normalizePersonalizedReminder(entry);
    if (!reminder || ids.has(reminder.id)) continue;
    ids.add(reminder.id);
    result.push(reminder);
  }
  return result;
}

/**
 * Converte o modelo em regras recorrentes nativas. Dias específicos geram
 * uma regra semanal por combinação; "todos os dias" usa uma única regra
 * diária por horário. Não existe janela artificial de datas.
 */
export function buildNativeNotificationSchedules(
  reminder: PersonalizedReminder,
): NativeNotificationScheduleDescriptor[] {
  if (!reminder.enabled) return [];
  if (reminder.schedule.kind === 'once') {
    return [{ occurrenceKey: 'once', at: reminder.schedule.at }];
  }

  const { times, weekdays } = reminder.schedule;
  const everyDay =
    weekdays.length === ALL_WEEKDAYS.length &&
    ALL_WEEKDAYS.every((weekday) => weekdays.includes(weekday));
  return times.flatMap((time) => {
    const [hour, minute] = time.split(':').map(Number);
    if (everyDay) return [{ occurrenceKey: `daily-${time}`, on: { hour, minute } }];
    return weekdays.map((weekday) => ({
      occurrenceKey: `weekly-${weekday}-${time}`,
      // Capacitor usa 1=domingo ... 7=sábado; o modelo web usa 0...6.
      on: { weekday: weekday + 1, hour, minute },
    }));
  });
}

export interface ReminderClockParts {
  dateKey: string;
  weekday: number;
  hour: number;
  minute: number;
}

/** Partes do relógio civil em um fuso IANA (para checagem server-side de lembretes). */
export function getReminderClockParts(date: Date, timeZone: string): ReminderClockParts {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    weekday: 'short',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: 'numeric',
    minute: 'numeric',
    hour12: false,
  }).formatToParts(date);

  const value = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? '';

  let hour = Number(value('hour'));
  if (hour === 24) hour = 0;

  const weekdayMap: Record<string, number> = {
    Sun: 0,
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
  };

  return {
    dateKey: `${value('year')}-${value('month')}-${value('day')}`,
    weekday: weekdayMap[value('weekday')] ?? 0,
    hour,
    minute: Number(value('minute')),
  };
}

export function formatReminderMinuteKey(parts: ReminderClockParts): string {
  return `${parts.dateKey}T${String(parts.hour).padStart(2, '0')}:${String(parts.minute).padStart(2, '0')}`;
}

export function isReminderDueInTimeZone(
  reminder: PersonalizedReminder,
  date: Date,
  timeZone: string,
): boolean {
  if (!reminder.enabled) return false;
  const now = getReminderClockParts(date, timeZone);
  const time = `${String(now.hour).padStart(2, '0')}:${String(now.minute).padStart(2, '0')}`;

  if (reminder.schedule.kind === 'once') {
    const at = getReminderClockParts(new Date(reminder.schedule.at), timeZone);
    return at.dateKey === now.dateKey && at.hour === now.hour && at.minute === now.minute;
  }

  return reminder.schedule.weekdays.includes(now.weekday) && reminder.schedule.times.includes(time);
}

export function buildReminderOccurrenceKey(
  reminder: PersonalizedReminder,
  minuteKey: string,
): string {
  if (reminder.schedule.kind === 'once') return `${reminder.id}:once:${minuteKey}`;
  const time = minuteKey.slice(11);
  return `${reminder.id}:recurring:${time}:${minuteKey}`;
}

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

/** `HH:MM` local do instante. */
export function localTimeKey(date = new Date()): string {
  return `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

/** `YYYY-MM-DD` local do instante. */
export function localDateKey(date = new Date()): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

/**
 * Próximo disparo único a partir de um horário civil (sem data).
 * Se o horário de hoje já passou, usa amanhã.
 */
export function resolveNextOnceAt(timeHHMM: string, from = new Date()): Date {
  const [hours, minutes] = timeHHMM.split(':').map(Number);
  const candidate = new Date(from);
  candidate.setSeconds(0, 0);
  candidate.setMilliseconds(0);
  candidate.setHours(hours, minutes, 0, 0);
  if (candidate.getTime() <= from.getTime()) {
    candidate.setDate(candidate.getDate() + 1);
  }
  return candidate;
}

/**
 * Menor data selecionável para "uma vez" dado o horário.
 * Se hoje + horário já passou, o mínimo é amanhã.
 */
export function minOnceDateKeyForTime(timeHHMM: string, from = new Date()): string {
  if (!isTime(timeHHMM)) return localDateKey(from);
  const [hours, minutes] = timeHHMM.split(':').map(Number);
  const todayAt = new Date(from);
  todayAt.setSeconds(0, 0);
  todayAt.setMilliseconds(0);
  todayAt.setHours(hours, minutes, 0, 0);
  if (todayAt.getTime() > from.getTime()) return localDateKey(from);
  const tomorrow = new Date(from);
  tomorrow.setDate(tomorrow.getDate() + 1);
  return localDateKey(tomorrow);
}

/**
 * Monta o `at` de um lembrete único.
 * Sem data → próximo horário marcado; com data → data + horário (deve ser futuro).
 */
export function buildOnceScheduleAt(
  onceDate: string,
  timeHHMM: string,
  from = new Date(),
): Date | null {
  if (!isTime(timeHHMM)) return null;
  if (!onceDate) return resolveNextOnceAt(timeHHMM, from);
  const at = new Date(`${onceDate}T${timeHHMM}:00`);
  if (!Number.isFinite(at.getTime()) || at.getTime() <= from.getTime()) return null;
  return at;
}

/** Lembrete pessoal (não derivado de atividade/rotina/alimentação). */
export function isPersonalReminderId(id: string): boolean {
  return !/^(activity|routine|routine-item|routine-followup|nutrition|system|block|block-notice):/.test(id);
}

/**
 * Desliga lembretes "uma vez" cujo horário absoluto já passou.
 * Usado após o disparo (ou no resume) para auto-desativar o toggle.
 */
export function withSpentOnceRemindersDisabled(
  reminders: PersonalizedReminder[],
  now = new Date(),
): { reminders: PersonalizedReminder[]; changed: boolean } {
  const nowMs = now.getTime();
  let changed = false;
  const next = reminders.map((reminder) => {
    if (!reminder.enabled || reminder.schedule.kind !== 'once') return reminder;
    if (new Date(reminder.schedule.at).getTime() > nowMs) return reminder;
    changed = true;
    return { ...reminder, enabled: false, updatedAt: now.toISOString() };
  });
  return { reminders: next, changed };
}

/**
 * Ao reativar um "uma vez" já gasto, agenda o próximo horário civil equivalente.
 */
export function rescheduleOnceReminderIfSpent(
  reminder: PersonalizedReminder,
  now = new Date(),
): PersonalizedReminder {
  if (reminder.schedule.kind !== 'once') return reminder;
  const at = new Date(reminder.schedule.at);
  if (at.getTime() > now.getTime()) {
    return { ...reminder, enabled: true, updatedAt: now.toISOString() };
  }
  const time = `${pad2(at.getHours())}:${pad2(at.getMinutes())}`;
  return {
    ...reminder,
    enabled: true,
    schedule: { kind: 'once', at: resolveNextOnceAt(time, now).toISOString() },
    updatedAt: now.toISOString(),
  };
}

export interface ReminderOccurrence {
  reminder: PersonalizedReminder;
  occurrenceKey: string;
  minuteKey: string;
}

export const DEFAULT_REMINDER_PUSH_LOOKBACK_MINUTES = 15;

/**
 * Lista ocorrências agendadas dentro de uma janela retroativa a partir de `now`.
 * Permite recuperar lembretes quando o worker atrasa alguns minutos.
 */
export function listReminderOccurrencesInLookback(
  reminders: PersonalizedReminder[],
  now: Date,
  timeZone: string,
  lookbackMinutes: number,
): ReminderOccurrence[] {
  const lookback = Math.max(0, Math.floor(lookbackMinutes));
  const byKey = new Map<string, ReminderOccurrence>();

  for (let delay = 0; delay <= lookback; delay += 1) {
    const instant = new Date(now.getTime() - delay * 60_000);
    for (const reminder of reminders) {
      if (!reminder.enabled) continue;
      if (!isReminderDueInTimeZone(reminder, instant, timeZone)) continue;
      const minuteKey = formatReminderMinuteKey(getReminderClockParts(instant, timeZone));
      const occurrenceKey = buildReminderOccurrenceKey(reminder, minuteKey);
      if (!byKey.has(occurrenceKey)) {
        byKey.set(occurrenceKey, { reminder, occurrenceKey, minuteKey });
      }
    }
  }

  return [...byKey.values()];
}

/** Checagem no relógio local do dispositivo/navegador (Capacitor e fallback web). */
export function isReminderDue(reminder: PersonalizedReminder, date: Date): boolean {
  return isReminderDueInTimeZone(
    reminder,
    date,
    Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
  );
}

function isTimeValue(value: string): boolean {
  return /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);
}

function shiftTime(time: string, deltaMin: number): string {
  const [hours, minutes] = time.split(':').map(Number);
  const total = (((hours * 60 + minutes + deltaMin) % 1440) + 1440) % 1440;
  const nextHours = Math.floor(total / 60);
  const nextMinutes = total % 60;
  return `${String(nextHours).padStart(2, '0')}:${String(nextMinutes).padStart(2, '0')}`;
}

function mapActivityIcon(icon: string): PersonalNotificationIcon {
  const map: Record<string, PersonalNotificationIcon> = {
    droplet: 'water',
    star: 'star',
    heart: 'heart',
    dumbbell: 'workout',
    target: 'study',
    flame: 'alarm',
    sun: 'leaf',
    moon: 'health',
    sparkles: 'star',
    calendar: 'alarm',
    zap: 'workout',
  };
  return map[icon] ?? 'leaf';
}

function mapActivityColor(color: string): PersonalNotificationColor {
  const allowed = new Set(PERSONAL_NOTIFICATION_COLORS.map((entry) => entry.id));
  return allowed.has(color as PersonalNotificationColor)
    ? (color as PersonalNotificationColor)
    : 'emerald';
}

function reminderScheduleFromActivity(
  schedule: ActivitySchedule,
): PersonalNotificationSchedule | null {
  const times = (schedule.times ?? []).filter(isTimeValue);
  if (times.length === 0 && schedule.kind !== 'once') return null;
  if (schedule.kind === 'once') {
    if (!schedule.once_at) return null;
    return { kind: 'once', at: schedule.once_at };
  }
  const weekdays =
    schedule.kind === 'weekdays' && (schedule.weekdays ?? []).length > 0
      ? [...schedule.weekdays!]
      : [0, 1, 2, 3, 4, 5, 6];
  return { kind: 'recurring', times, weekdays };
}

/**
 * Agenda de lembrete para um item de rotina: usa os dias da agenda da
 * rotina (semanal/diária/data única), mas o horário específico do item.
 */
function reminderScheduleForRoutineItem(
  routineSchedule: ActivitySchedule,
  time: string,
): PersonalNotificationSchedule | null {
  if (!isTimeValue(time)) return null;
  if (routineSchedule.kind === 'once') {
    if (!routineSchedule.once_at) return null;
    const datePart = routineSchedule.once_at.slice(0, 10);
    return { kind: 'once', at: `${datePart}T${time}:00` };
  }
  const weekdays =
    routineSchedule.kind === 'weekdays' && (routineSchedule.weekdays ?? []).length > 0
      ? [...routineSchedule.weekdays!]
      : [0, 1, 2, 3, 4, 5, 6];
  return { kind: 'recurring', times: [time], weekdays };
}

function personalNotificationSchedulesEqual(
  a: PersonalNotificationSchedule,
  b: PersonalNotificationSchedule,
): boolean {
  if (a.kind === 'once' && b.kind === 'once') return a.at === b.at;
  if (a.kind === 'recurring' && b.kind === 'recurring') {
    return (
      a.times.length === b.times.length &&
      a.times.every((time) => b.times.includes(time)) &&
      a.weekdays.length === b.weekdays.length &&
      a.weekdays.every((day) => b.weekdays.includes(day))
    );
  }
  return false;
}

export function isDerivedActivityReminderId(id: string): boolean {
  return (
    id.startsWith('activity:') ||
    id.startsWith('routine:') ||
    id.startsWith('routine-item:') ||
    id.startsWith('nutrition:') ||
    id.startsWith('system:training:')
  );
}

export type ReminderSourceKind = 'personal' | 'activity' | 'routine' | 'block' | 'nutrition' | 'system';

/** Classifica a origem de um lembrete pelo id (derivado ou pessoal). */
export function normalizeReminderSource(id: string): ReminderSourceKind {
  if (id.startsWith('nutrition:')) return 'nutrition';
  if (id.startsWith('block:') || id.startsWith('block-notice:')) return 'block';
  if (id.startsWith('activity:') || id.startsWith('routine-item:')) return 'activity';
  if (id.startsWith('routine:')) return 'routine';
  if (id.startsWith('system:')) return 'system';
  return 'personal';
}

/** Deep link in-app para lembretes derivados (web push / nativo). */
export function reminderDeepLinkUrl(reminderId: string): string | undefined {
  const source = normalizeReminderSource(reminderId);
  if (source === 'nutrition') {
    if (reminderId === 'nutrition:weight') return '/alimentacao?tab=progresso&acao=registrar-peso';
    const parts = reminderId.split(':');
    const meal = parts[2];
    if (meal && meal !== 'custom') {
      return `/alimentacao?acao=registrar&refeicao=${encodeURIComponent(meal)}`;
    }
    return '/alimentacao?acao=registrar';
  }
  if (source === 'block') {
    const blockId = routineBlockIdFromReminderId(reminderId);
    return blockId ? `/rotina?bloco=${blockId}` : '/rotina';
  }
  if (source === 'activity' || source === 'routine') {
    return '/rotina';
  }
  if (reminderId.startsWith('system:training:')) return '/treino';
  return undefined;
}

function startOfWeekKey(dateKey: string): string {
  const date = new Date(`${dateKey}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
  return date.toISOString().slice(0, 10);
}

function monthlyReminderAt(dayOfMonth: number, time: string, fromIso: string): string {
  const from = new Date(fromIso);
  const sp = getReminderClockParts(from, 'America/Sao_Paulo');
  let year = Number(sp.dateKey.slice(0, 4));
  let month = Number(sp.dateKey.slice(5, 7));
  const today = Number(sp.dateKey.slice(8, 10));
  const [hour, minute] = time.split(':').map(Number);
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  let day = Math.min(dayOfMonth, lastDay);
  if (today > day || (today === day && (sp.hour > hour || (sp.hour === hour && sp.minute >= minute)))) {
    month += 1;
    if (month === 13) {
      month = 1;
      year += 1;
    }
    day = Math.min(dayOfMonth, new Date(Date.UTC(year, month, 0)).getUTCDate());
  }
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}T${time}:00-03:00`;
}

/** Prefixos dos avisos dos blocos: tarefa tem "Concluir"; bloco só de aviso não. */
export const ROUTINE_TASK_REMINDER_PREFIX = 'block:';
export const ROUTINE_NOTICE_REMINDER_PREFIX = 'block-notice:';

/** Id do bloco dono de um aviso derivado, ou null. */
export function routineBlockIdFromReminderId(id: string): string | null {
  const prefix = id.startsWith(ROUTINE_TASK_REMINDER_PREFIX)
    ? ROUTINE_TASK_REMINDER_PREFIX
    : id.startsWith(ROUTINE_NOTICE_REMINDER_PREFIX)
      ? ROUTINE_NOTICE_REMINDER_PREFIX
      : null;
  if (!prefix) return null;
  return id.slice(prefix.length).split(':')[0] || null;
}

const START_LINES = ['Hora de começar.', 'Bora, é agora.', 'Seu bloco começou.', 'Chegou a hora.'];

function pickLine(seed: string, lines: readonly string[]): string {
  let hash = 0;
  for (const char of seed) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return lines[hash % lines.length]!;
}

/**
 * Avisos dos blocos da Rotina. Não materializar em preferências: o agendador e o
 * dispatcher derivam na hora. `doneToday` (ids) suprime o "lembrar de novo" de hoje.
 */
export function deriveRoutineBlockReminders(
  blocks: ReadonlyArray<Pick<RoutineBlock, 'id' | 'title' | 'kind' | 'start_time' | 'duration_min' | 'weekdays' | 'once_date' | 'reminder' | 'archived_at'>>,
  options: { doneToday?: ReadonlySet<string>; nowIso?: string } = {},
): PersonalizedReminder[] {
  const nowIso = options.nowIso ?? new Date().toISOString();
  const result: PersonalizedReminder[] = [];
  for (const block of blocks) {
    if (block.archived_at || !block.start_time || !block.reminder?.enabled) continue;
    const prefix = block.kind === 'task' ? ROUTINE_TASK_REMINDER_PREFIX : ROUTINE_NOTICE_REMINDER_PREFIX;
    const startMin = timeToMinutes(block.start_time);
    const endMin = startMin + block.duration_min;
    const scheduleAt = (minutes: number): PersonalNotificationSchedule | null => {
      // Horário que passa da meia-noite não vira aviso (evita cair no dia errado).
      if (minutes < 0 || minutes >= 1440) return null;
      const time = minutesToTime(minutes);
      if (block.once_date) return { kind: 'once', at: `${block.once_date}T${time}:00-03:00` };
      if (block.weekdays.length === 0) return null;
      return { kind: 'recurring', times: [time], weekdays: [...block.weekdays] };
    };
    const push = (suffix: string, minutes: number, message: string, title = block.title) => {
      const schedule = scheduleAt(minutes);
      if (!schedule) return;
      result.push({
        version: PERSONAL_NOTIFICATION_VERSION,
        id: `${prefix}${block.id}:${suffix}`,
        title,
        message,
        icon: 'calendar',
        color: 'sky',
        sound: DEFAULT_REMINDER_SOUND,
        schedule,
        enabled: true,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
    };
    const offset = block.reminder.offset_min;
    push('start', startMin - offset, offset > 0 ? `Começa em ${offset} min (${block.start_time}).` : pickLine(block.id, START_LINES));
    if (block.reminder.at_end) push('end', endMin, `${block.title} terminou.`, `Fim: ${block.title}`);
    if (block.kind === 'task' && block.reminder.follow_up && !options.doneToday?.has(block.id)) {
      push('follow', endMin + 15, 'Ainda dá tempo de concluir.');
    }
  }
  return result;
}

/**
 * A Rotina já avisa os horários deste plano (blocos criados a partir dele)? Então o lembrete próprio
 * do plano fica de fora, para a pessoa não receber o mesmo aviso duas vezes.
 */
export function routineCoversPlanReminders(
  blocks: ReadonlyArray<Pick<RoutineBlock, 'plan_ref' | 'start_time' | 'reminder' | 'archived_at'>>,
  scope: 'nutrition' | 'training',
): boolean {
  return blocks.some(
    (block) => !block.archived_at && block.reminder?.enabled === true && block.start_time != null && block.plan_ref?.startsWith(scope),
  );
}

/** Lembrete de pesagem derivado do perfil nutricional, sem tabela/scheduler paralelo. */
export function deriveWeightReminder(
  raw: NutritionWeightReminder | null | undefined,
  latestDayKey: string | null,
  todayKey: string,
  nowIso = new Date().toISOString(),
): PersonalizedReminder[] {
  const config = normalizeWeightReminder(raw);
  if (config.cadence === 'off') return [];
  const alreadyDone =
    latestDayKey === todayKey ||
    (config.cadence === 'weekly' && latestDayKey != null && startOfWeekKey(latestDayKey) === startOfWeekKey(todayKey)) ||
    (config.cadence === 'monthly' && latestDayKey?.slice(0, 7) === todayKey.slice(0, 7));
  if (alreadyDone) return [];

  const schedule: PersonalNotificationSchedule =
    config.cadence === 'monthly'
      ? { kind: 'once', at: monthlyReminderAt(config.day_of_month, config.time, nowIso) }
      : {
          kind: 'recurring',
          times: [config.time],
          weekdays:
            config.cadence === 'daily'
              ? [...ALL_WEEKDAYS]
              : config.cadence === 'weekly'
                ? [config.weekdays[0] ?? 1]
                : config.weekdays,
        };
  return [{
    version: PERSONAL_NOTIFICATION_VERSION,
    id: 'nutrition:weight',
    title: 'Registrar Peso',
    message: 'Registre a medida de hoje para acompanhar sua evolução.',
    icon: 'health',
    color: 'emerald',
    sound: DEFAULT_REMINDER_SOUND,
    schedule,
    enabled: true,
    createdAt: nowIso,
    updatedAt: nowIso,
  }];
}

/** Lembrete do plano de treino, sem materializar uma Activity recompensável. */
export function deriveTrainingReminder(
  profile: Pick<AbTrainingProfileV2, 'training_days' | 'training_reminder'> | null | undefined,
  nowIso = new Date().toISOString(),
): PersonalizedReminder[] {
  if (!profile) return [];
  const config = normalizeTrainingReminder(profile.training_reminder);
  const weekdays = normalizeReminderWeekdays(profile.training_days);
  if (!config.enabled || weekdays.length === 0) return [];
  return [
    {
      version: PERSONAL_NOTIFICATION_VERSION,
      id: `system:training:${config.time}`,
      title: 'Hora de Treinar',
      message: 'Seu treino de hoje está esperando por você.',
      icon: 'workout',
      color: 'emerald',
      sound: DEFAULT_REMINDER_SOUND,
      schedule: { kind: 'recurring', times: [config.time], weekdays },
      enabled: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];
}

/** Entidade de origem de um lembrete derivado (activity/routine), se houver. */
export function derivedReminderSource(
  id: string,
): { kind: 'activity' | 'routine'; id: string } | null {
  const parts = id.split(':');
  if (parts.length < 2) return null;
  if (parts[0] !== 'activity' && parts[0] !== 'routine') return null;
  const sourceId = parts[1];
  if (!sourceId) return null;
  return { kind: parts[0], id: sourceId };
}

export function derivedReminderSourceId(id: string): string | null {
  return derivedReminderSource(id)?.id ?? null;
}

export function isFollowUpReminderId(id: string): boolean {
  return id.endsWith(':followup');
}

/**
 * Lembretes derivados de activities/routines. Não materializar em
 * `preferencias.lembretes_personalizados` — dispatcher e scheduler nativo
 * unem `personal ∪ derivados` na hora da entrega.
 */
type ReminderRoutineItem = Pick<
  RoutineItemRecord,
  'routine_id' | 'activity_id' | 'position' | 'scheduled_time' | 'reminder_enabled'
>;

export function deriveActivityReminders(
  activities: Array<
    Pick<ActivityRecord, 'id' | 'name' | 'icon' | 'color' | 'archived_at' | 'schedule' | 'reminder'>
  >,
  routines: Array<
    Pick<
      RoutineRecord,
      'id' | 'name' | 'icon' | 'color' | 'archived_at' | 'schedule' | 'reminder'
    > & { items?: ReminderRoutineItem[] }
  > = [],
  nowIso = new Date().toISOString(),
): PersonalizedReminder[] {
  const derived: PersonalizedReminder[] = [];
  const liveActivityIds = new Set(
    activities.filter((activity) => !activity.archived_at).map((activity) => activity.id),
  );
  const runnableRoutineIds = new Set(
    routines
      .filter(
        (routine) =>
          !routine.archived_at &&
          isRoutineFullyRunnable(resolveRoutineHealth(routine, liveActivityIds)),
      )
      .map((routine) => routine.id),
  );
  const sources = [
    ...activities.map((item) => ({ kind: 'activity' as const, item })),
    ...routines
      .filter((item) => runnableRoutineIds.has(item.id))
      .map((item) => ({ kind: 'routine' as const, item })),
  ];

  for (const source of sources) {
    const entity = source.item;
    if (entity.archived_at) continue;
    if (!entity.reminder?.enabled) continue;
    const reminder = entity.reminder;
    const schedule = normalizeActivitySchedule(entity.schedule);
    if (schedule.kind === 'unscheduled') continue;
    const personalSchedule = reminderScheduleFromActivity(schedule);
    if (!personalSchedule) continue;

    const times =
      personalSchedule.kind === 'recurring'
        ? personalSchedule.times.map((time) => shiftTime(time, -(reminder.offset_min || 0)))
        : [];
    const adjusted: PersonalNotificationSchedule =
      personalSchedule.kind === 'once'
        ? personalSchedule
        : { kind: 'recurring', times, weekdays: personalSchedule.weekdays };

    const timeKey =
      personalSchedule.kind === 'once'
        ? personalSchedule.at.slice(0, 16)
        : (personalSchedule.times[0] ?? 'none');
    const baseId = `${source.kind}:${entity.id}:${timeKey}`;
    derived.push({
      version: PERSONAL_NOTIFICATION_VERSION,
      id: baseId,
      title: entity.name,
      message:
        source.kind === 'routine' ? 'Hora da sua rotina.' : 'Um passo da sua rotina te espera.',
      icon: mapActivityIcon(entity.icon),
      color: mapActivityColor(entity.color),
      sound: DEFAULT_REMINDER_SOUND,
      schedule: adjusted,
      enabled: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    if (reminder.follow_up && personalSchedule.kind === 'recurring') {
      derived.push({
        version: PERSONAL_NOTIFICATION_VERSION,
        id: `${baseId}:followup`,
        title: entity.name,
        message: 'Ainda dá tempo de registrar hoje.',
        icon: mapActivityIcon(entity.icon),
        color: mapActivityColor(entity.color),
        sound: DEFAULT_REMINDER_SOUND,
        schedule: {
          kind: 'recurring',
          times: personalSchedule.times.map((time) => shiftTime(time, 30)),
          weekdays: personalSchedule.weekdays,
        },
        enabled: true,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
    }
  }

  // Lembretes por item de rotina: opt-in independente do lembrete geral da
  // rotina, reaproveitando os dias da agenda da rotina + horário do item.
  for (const routine of routines) {
    if (routine.archived_at || !runnableRoutineIds.has(routine.id)) continue;
    const items = routine.items ?? [];
    if (items.length === 0) continue;
    const routineSchedule = normalizeActivitySchedule(routine.schedule);
    if (routineSchedule.kind === 'unscheduled') continue;

    for (const item of items) {
      if (!item.reminder_enabled || !item.scheduled_time) continue;
      const activity = activities.find((entry) => entry.id === item.activity_id);
      if (!activity || activity.archived_at) continue;

      const itemSchedule = reminderScheduleForRoutineItem(routineSchedule, item.scheduled_time);
      if (!itemSchedule) continue;

      // Dedupe: se a própria atividade já dispara um lembrete idêntico
      // (mesmos dias/horário), não duplica a notificação.
      const duplicatesExisting = derived.some(
        (existing) =>
          existing.id.startsWith(`activity:${activity.id}:`) &&
          personalNotificationSchedulesEqual(existing.schedule, itemSchedule),
      );
      if (duplicatesExisting) continue;

      derived.push({
        version: PERSONAL_NOTIFICATION_VERSION,
        id: `routine-item:${routine.id}:${item.activity_id}:${item.scheduled_time}`,
        title: activity.name,
        message: `Hora de ${activity.name} na rotina ${routine.name}.`,
        icon: mapActivityIcon(activity.icon),
        color: mapActivityColor(activity.color),
        sound: DEFAULT_REMINDER_SOUND,
        schedule: itemSchedule,
        enabled: true,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
    }
  }

  return derived;
}

const WEEKDAY_SHORT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'] as const;

function formatTimesCompact(times: string[]): string {
  if (times.length === 0) return '—';
  const shown = times.slice(0, 2).join(', ');
  if (times.length <= 2) return shown;
  return `${shown} +${times.length - 2}`;
}

/** Descrição completa (diagnóstico / usos que aceitam texto longo). */
export function describePersonalNotificationSchedule(reminder: PersonalizedReminder): string {
  if (reminder.schedule.kind === 'once') {
    return new Date(reminder.schedule.at).toLocaleString('pt-BR', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  }
  const times = reminder.schedule.times.join(', ');
  if (reminder.schedule.weekdays.length === 7) return `Todos os dias · ${times}`;
  return `${reminder.schedule.weekdays.length} dias/semana · ${times}`;
}

/**
 * Resumo estável para cards da lista: no máximo 2 horários + `+N`.
 * Não altera dados — só apresentação.
 */
export function summarizePersonalNotificationSchedule(reminder: PersonalizedReminder): string {
  if (reminder.schedule.kind === 'once') {
    return new Date(reminder.schedule.at).toLocaleString('pt-BR', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  }
  const dayPart =
    reminder.schedule.weekdays.length === 7
      ? 'Todos os dias'
      : reminder.schedule.weekdays.map((day) => WEEKDAY_SHORT[day] ?? '?').join(', ');
  if (reminder.schedule.interval) {
    const { minutes, start, end } = reminder.schedule.interval;
    return `${dayPart} · A cada ${minutes} min, ${start}–${end} (último horário antes do fim)`;
  }
  return `${dayPart} · ${formatTimesCompact(reminder.schedule.times)}`;
}

/** Epoch for the next scheduled occurrence, used to keep lists actionable. */
export function getNextReminderAt(reminder: PersonalizedReminder, from = new Date()): number {
  if (reminder.schedule.kind === 'once') return new Date(reminder.schedule.at).getTime();
  const { weekdays, interval } = reminder.schedule;
  const times = interval
    ? generateReminderIntervalTimes(interval.start, interval.end, interval.minutes)
    : reminder.schedule.times;
  let next = Number.POSITIVE_INFINITY;
  for (let offset = 0; offset <= 7; offset += 1) {
    const date = new Date(from);
    date.setDate(from.getDate() + offset);
    if (!weekdays.includes(date.getDay())) continue;
    for (const time of times) {
      const [hour, minute] = time.split(':').map(Number);
      const candidate = new Date(date);
      candidate.setHours(hour, minute, 0, 0);
      if (candidate.getTime() >= from.getTime() && candidate.getTime() < next) {
        next = candidate.getTime();
      }
    }
  }
  return next;
}

export function sortRemindersByPriority<T extends PersonalizedReminder>(items: T[]): T[] {
  return [...items].sort((a, b) => {
    if (a.enabled !== b.enabled) return a.enabled ? -1 : 1;
    return getNextReminderAt(a) - getNextReminderAt(b) || a.title.localeCompare(b.title, 'pt-BR');
  });
}

/**
 * Lembretes derivados de `nutrition_profiles.preferences.meal_reminders`.
 * Ids estáveis: `nutrition:meal:<meal_type>` (ou `:custom:<labelFold>`).
 */
export function deriveNutritionReminders(
  mealReminders:
    | Array<{
        meal_type: string;
        label: string;
        time: string;
        weekdays: number[];
        enabled: boolean;
      }>
    | null
    | undefined,
  nowIso = new Date().toISOString(),
  skippedMealTypesToday?: readonly string[],
): PersonalizedReminder[] {
  if (!mealReminders?.length) return [];
  const skippedToday = new Set(skippedMealTypesToday ?? []);
  const derived: PersonalizedReminder[] = [];
  for (const entry of mealReminders) {
    if (!entry.enabled) continue;
    const mealType = String(entry.meal_type || 'custom');
    if (mealType !== 'custom' && skippedToday.has(mealType)) continue;
    const time = String(entry.time ?? '').trim();
    if (!/^\d{2}:\d{2}$/.test(time)) continue;
    const weekdays = normalizeReminderWeekdays(entry.weekdays);
    if (weekdays.length === 0) continue;
    const label = String(entry.label || mealType).trim() || 'Refeição';
    const id =
      mealType === 'custom'
        ? `nutrition:meal:custom:${label.toLowerCase().replace(/\s+/g, '-').slice(0, 40)}`
        : `nutrition:meal:${mealType}`;
    derived.push({
      version: PERSONAL_NOTIFICATION_VERSION,
      id,
      title: label,
      message: 'Hora de registrar sua refeição no Evolyn.',
      icon: 'meal',
      color: 'emerald',
      sound: DEFAULT_REMINDER_SOUND,
      schedule: { kind: 'recurring', times: [time], weekdays },
      enabled: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
  }
  return derived;
}
