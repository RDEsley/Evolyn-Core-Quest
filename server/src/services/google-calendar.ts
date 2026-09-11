import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { getSupabase } from '../db.js';
import { User } from '../domain/User.js';
import { Activities, Routines } from '../repositories/activities-repository.js';
import { normalizePersonalizedReminders } from '../../../shared/reminders.js';
import type { ActivitySchedule } from '../../../shared/activities/index.js';

const GOOGLE_AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const GOOGLE_API = 'https://www.googleapis.com';
const GOOGLE_SCOPES = [
  'openid',
  'email',
  'https://www.googleapis.com/auth/calendar.calendarlist.readonly',
  'https://www.googleapis.com/auth/calendar.events.owned',
] as const;
const APP_TIME_ZONE = 'America/Sao_Paulo';
const WEEKDAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'] as const;

interface GoogleConnectionRow {
  user_id: string;
  google_account_sub: string | null;
  google_account_email: string;
  encrypted_refresh_token: string;
  selected_calendar_id: string | null;
  selected_calendar_name: string | null;
  next_sync_token: string | null;
  sync_enabled: boolean;
  sync_activities: boolean;
  sync_routines: boolean;
  sync_workout: boolean;
  sync_reminders: boolean;
  reauthorization_required: boolean;
  connected_at: string;
  last_synced_at: string | null;
}

export interface GoogleCalendarPreferences {
  auto_sync: boolean;
  activities: boolean;
  routines: boolean;
  workout: boolean;
  reminders: boolean;
}

export function shouldSyncGoogleSource(
  preferences: GoogleCalendarPreferences,
  sourceType: EvolynCalendarSource['sourceType'],
): boolean {
  if (sourceType === 'activity') return preferences.activities;
  if (sourceType === 'routine') return preferences.routines;
  if (sourceType === 'workout') return preferences.workout;
  return preferences.reminders;
}

function preferencesOf(connection: GoogleConnectionRow): GoogleCalendarPreferences {
  return {
    auto_sync: connection.sync_enabled,
    activities: connection.sync_activities,
    routines: connection.sync_routines,
    workout: connection.sync_workout,
    reminders: connection.sync_reminders,
  };
}

const AUTO_SYNC_COOLDOWN_MS = 15 * 60_000;

type GoogleAutoSyncConnection = Pick<
  GoogleConnectionRow,
  'sync_enabled' | 'selected_calendar_id' | 'reauthorization_required'
>;

export function googleAutoSyncBlockReason(
  connection: GoogleAutoSyncConnection | null,
): 'disabled' | 'reconnect_required' | null {
  if (connection?.reauthorization_required) return 'reconnect_required';
  if (!connection?.sync_enabled || !connection.selected_calendar_id) return 'disabled';
  return null;
}

export class GoogleReconnectRequiredError extends Error {
  readonly code = 'GOOGLE_RECONNECT_REQUIRED';

  constructor() {
    super('O acesso ao Google Agenda expirou. Reconecte sua conta.');
  }
}

export interface GoogleErrorDetail {
  domain?: string;
  reason?: string;
  message?: string;
}

export interface GoogleErrorPayload {
  error?: {
    code?: number;
    message?: string;
    errors?: GoogleErrorDetail[];
  };
}

export class GoogleApiError extends Error {
  readonly status: number;
  readonly code: number;
  readonly reasons: string[];
  readonly domains: string[];

  constructor(status: number, payload?: GoogleErrorPayload) {
    const details = payload?.error?.errors ?? [];
    const reasons = details.flatMap((item) => (item.reason ? [item.reason] : []));
    const googleMessage = payload?.error?.message ?? details[0]?.message;
    const friendlyMessage = reasons.includes('forbiddenForNonOrganizer')
      ? 'Este evento só pode ser alterado pelo organizador no Google Agenda.'
      : reasons.some((reason) => ['userRateLimitExceeded', 'rateLimitExceeded', 'quotaExceeded'].includes(reason))
        ? 'O Google Agenda está temporariamente ocupado. Tente novamente em instantes.'
        : status === 403
          ? 'A conta não tem acesso suficiente a esta agenda.'
          : googleMessage || `Google Calendar respondeu ${status}.`;
    super(friendlyMessage);
    this.name = 'GoogleApiError';
    this.status = status;
    this.code = payload?.error?.code ?? status;
    this.reasons = reasons;
    this.domains = details.flatMap((item) => (item.domain ? [item.domain] : []));
  }
}

const TRANSIENT_GOOGLE_REASONS = new Set([
  'userRateLimitExceeded',
  'rateLimitExceeded',
  'quotaExceeded',
  'backendError',
  'internalError',
]);
const GOOGLE_AUTH_REASONS = new Set([
  'authError',
  'invalidCredentials',
  'unauthorized',
]);

export function isTransientGoogleError(error: unknown): boolean {
  if (!(error instanceof GoogleApiError)) return false;
  return error.status === 429 || error.status >= 500 || error.reasons.some((reason) => TRANSIENT_GOOGLE_REASONS.has(reason));
}

export function isGoogleAuthError(error: unknown): boolean {
  if (error instanceof GoogleReconnectRequiredError) return true;
  if (!(error instanceof GoogleApiError)) return false;
  return error.status === 401 || error.reasons.some((reason) => GOOGLE_AUTH_REASONS.has(reason));
}

export function isMissingGoogleEventError(error: unknown): boolean {
  if (!(error instanceof GoogleApiError)) return false;
  return error.status === 404 || error.status === 410 || error.reasons.some((reason) => ['notFound', 'deleted'].includes(reason));
}

interface GoogleTokenResponse {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
  scope?: string;
  error?: string;
  error_description?: string;
}

interface GoogleCalendarListItem {
  id: string;
  summary?: string;
  primary?: boolean;
  accessRole?: string;
  timeZone?: string;
}

interface GoogleEvent {
  id: string;
  status?: string;
  summary?: string;
  description?: string;
  etag?: string;
  start?: { dateTime?: string; date?: string; timeZone?: string };
  end?: { dateTime?: string; date?: string; timeZone?: string };
  recurrence?: string[];
  extendedProperties?: { private?: Record<string, string> };
}

interface CalendarEventBody {
  summary: string;
  description: string;
  start: { dateTime?: string; date?: string; timeZone?: string };
  end: { dateTime?: string; date?: string; timeZone?: string };
  recurrence?: string[];
  extendedProperties: { private: Record<string, string> };
}

interface EvolynCalendarSource {
  sourceType: 'activity' | 'routine' | 'workout' | 'reminder';
  sourceId: string;
  body: CalendarEventBody;
}

function requiredEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} não configurado.`);
  return value;
}

export function isGoogleCalendarConfigured(): boolean {
  const configured = Boolean(
    process.env.GOOGLE_OAUTH_CLIENT_ID?.trim() &&
    process.env.GOOGLE_OAUTH_CLIENT_SECRET?.trim() &&
    process.env.GOOGLE_OAUTH_REDIRECT_URI?.trim() &&
    process.env.GOOGLE_TOKEN_ENCRYPTION_KEY?.trim(),
  );
  if (!configured) return false;
  try {
    encryptionKey();
    return true;
  } catch {
    return false;
  }
}

function encryptionKey(): Buffer {
  const raw = requiredEnv('GOOGLE_TOKEN_ENCRYPTION_KEY');
  const decoded = Buffer.from(raw, 'base64');
  if (decoded.length !== 32 || decoded.toString('base64').replace(/=+$/, '') !== raw.replace(/=+$/, '')) {
    throw new Error('GOOGLE_TOKEN_ENCRYPTION_KEY deve ser uma chave base64 de 32 bytes.');
  }
  return decoded;
}

function encryptToken(value: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', encryptionKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return ['v1', iv.toString('base64url'), tag.toString('base64url'), ciphertext.toString('base64url')].join('.');
}

function decryptToken(value: string): string {
  const [version, ivRaw, tagRaw, ciphertextRaw] = value.split('.');
  if (version !== 'v1' || !ivRaw || !tagRaw || !ciphertextRaw) throw new Error('Token cifrado inválido.');
  const decipher = createDecipheriv('aes-256-gcm', encryptionKey(), Buffer.from(ivRaw, 'base64url'));
  decipher.setAuthTag(Buffer.from(tagRaw, 'base64url'));
  return Buffer.concat([decipher.update(Buffer.from(ciphertextRaw, 'base64url')), decipher.final()]).toString('utf8');
}

function hashState(state: string): string {
  return createHash('sha256').update(state).digest('hex');
}

const GOOGLE_REQUEST_ATTEMPTS = 3;

function retryDelayMs(attempt: number): number {
  return 220 * 2 ** attempt + Math.floor(Math.random() * 180);
}

async function readGoogleError(response: Response): Promise<GoogleApiError> {
  let payload: GoogleErrorPayload | undefined;
  try {
    payload = (await response.json()) as GoogleErrorPayload;
  } catch {
    payload = undefined;
  }
  return new GoogleApiError(response.status, payload);
}

export async function googleRequest<T>(
  path: string,
  accessToken: string,
  init: RequestInit = {},
): Promise<T> {
  for (let attempt = 0; attempt < GOOGLE_REQUEST_ATTEMPTS; attempt += 1) {
    let response: Response;
    try {
      response = await fetch(`${GOOGLE_API}${path}`, {
        ...init,
        headers: {
          Authorization: `Bearer ${accessToken}`,
          Accept: 'application/json',
          ...(init.body ? { 'Content-Type': 'application/json' } : {}),
          ...init.headers,
        },
      });
    } catch (error) {
      if (attempt === GOOGLE_REQUEST_ATTEMPTS - 1) throw error;
      await new Promise((resolve) => setTimeout(resolve, retryDelayMs(attempt)));
      continue;
    }
    if (response.ok) {
      if (response.status === 204) return undefined as T;
      return response.json() as Promise<T>;
    }

    const error = await readGoogleError(response);
    if (!isTransientGoogleError(error) || attempt === GOOGLE_REQUEST_ATTEMPTS - 1) throw error;
    await new Promise((resolve) => setTimeout(resolve, retryDelayMs(attempt)));
  }
  throw new Error('Google Agenda indisponível.');
}

async function exchangeToken(params: URLSearchParams): Promise<GoogleTokenResponse> {
  const response = await fetch(GOOGLE_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: params,
  });
  const body = (await response.json()) as GoogleTokenResponse;
  if (!response.ok || body.error) {
    const error = new Error(body.error_description || 'Não foi possível autenticar com o Google.') as Error & {
      code?: string;
      status?: number;
    };
    error.code = body.error;
    error.status = response.status;
    throw error;
  }
  return body;
}

async function loadConnection(userId: string): Promise<GoogleConnectionRow | null> {
  const { data, error } = await getSupabase()
    .from('google_calendar_connections')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw error;
  return data as GoogleConnectionRow | null;
}

async function accessTokenFor(connection: GoogleConnectionRow): Promise<string> {
  if (connection.reauthorization_required) throw new GoogleReconnectRequiredError();
  let token: GoogleTokenResponse;
  try {
    token = await exchangeToken(
      new URLSearchParams({
        client_id: requiredEnv('GOOGLE_OAUTH_CLIENT_ID'),
        client_secret: requiredEnv('GOOGLE_OAUTH_CLIENT_SECRET'),
        refresh_token: decryptToken(connection.encrypted_refresh_token),
        grant_type: 'refresh_token',
      }),
    );
  } catch (error) {
    if ((error as { code?: string }).code === 'invalid_grant') {
      await markReconnectRequired(connection.user_id);
      throw new GoogleReconnectRequiredError();
    }
    throw error;
  }
  if (!token.access_token) throw new Error('Google não retornou um access token.');
  return token.access_token;
}

async function markReconnectRequired(userId: string): Promise<void> {
  await getSupabase()
    .from('google_calendar_connections')
    .update({
      reauthorization_required: true,
      updated_at: new Date().toISOString(),
    })
    .eq('user_id', userId);
}

async function withReconnectHandling<T>(userId: string, operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    if (isGoogleAuthError(error)) {
      await markReconnectRequired(userId);
      throw new GoogleReconnectRequiredError();
    }
    throw error;
  }
}

export async function createGoogleAuthorization(userId: string): Promise<string> {
  if (!isGoogleCalendarConfigured()) throw new Error('Integração Google Agenda indisponível.');
  const state = randomBytes(32).toString('base64url');
  const stateHash = hashState(state);
  const sb = getSupabase();
  const { error: cleanupError } = await sb.from('google_calendar_oauth_states').delete().eq('user_id', userId);
  if (cleanupError) throw cleanupError;
  const { error } = await sb.from('google_calendar_oauth_states').insert({
    state_hash: stateHash,
    user_id: userId,
    expires_at: new Date(Date.now() + 10 * 60_000).toISOString(),
  });
  if (error) throw error;
  const params = new URLSearchParams({
    client_id: requiredEnv('GOOGLE_OAUTH_CLIENT_ID'),
    redirect_uri: requiredEnv('GOOGLE_OAUTH_REDIRECT_URI'),
    response_type: 'code',
    access_type: 'offline',
    prompt: 'consent',
    include_granted_scopes: 'true',
    scope: GOOGLE_SCOPES.join(' '),
    state,
  });
  return `${GOOGLE_AUTH_URL}?${params}`;
}

export async function finishGoogleAuthorization(code: string, state: string): Promise<string> {
  if (!code || !state || state.length > 256) throw new Error('Retorno OAuth inválido.');
  const stateHash = hashState(state);
  const sb = getSupabase();
  const { data: consumed, error: stateError } = await sb
    .from('google_calendar_oauth_states')
    .delete()
    .eq('state_hash', stateHash)
    .gt('expires_at', new Date().toISOString())
    .select('user_id')
    .maybeSingle();
  if (stateError) throw stateError;
  if (!consumed?.user_id) throw new Error('Autorização expirada ou inválida.');

  const token = await exchangeToken(
    new URLSearchParams({
      client_id: requiredEnv('GOOGLE_OAUTH_CLIENT_ID'),
      client_secret: requiredEnv('GOOGLE_OAUTH_CLIENT_SECRET'),
      redirect_uri: requiredEnv('GOOGLE_OAUTH_REDIRECT_URI'),
      code,
      grant_type: 'authorization_code',
    }),
  );
  if (!token.access_token || !token.refresh_token) {
    throw new Error('O Google não retornou permissão offline. Reconecte a conta.');
  }
  const identity = await googleRequest<{ sub?: string; email?: string }>(
    '/oauth2/v3/userinfo',
    token.access_token,
  );
  if (!identity.sub || !identity.email) throw new Error('Não foi possível identificar a conta Google.');

  const { error } = await sb.rpc('replace_google_calendar_connection_identity', {
    p_user_id: String(consumed.user_id),
    p_google_account_sub: identity.sub,
    p_google_account_email: identity.email,
    p_encrypted_refresh_token: encryptToken(token.refresh_token),
  });
  if (error) throw error;
  return String(consumed.user_id);
}

export async function googleCalendarStatus(userId: string) {
  if (!isGoogleCalendarConfigured()) {
    return {
      available: false,
      connected: false,
      account: null,
      calendar_id: null,
      calendar_name: null,
      last_synced_at: null,
      reconnect_required: false,
      preferences: {
        auto_sync: false,
        activities: false,
        routines: false,
        workout: false,
        reminders: false,
      },
    };
  }
  const connection = await loadConnection(userId);
  return {
    available: isGoogleCalendarConfigured(),
    connected: Boolean(connection),
    account: connection?.google_account_email ?? null,
    calendar_id: connection?.selected_calendar_id ?? null,
    calendar_name: connection?.selected_calendar_name ?? null,
    last_synced_at: connection?.last_synced_at ?? null,
    reconnect_required: connection?.reauthorization_required ?? false,
    preferences: connection
      ? preferencesOf(connection)
      : {
          auto_sync: false,
          activities: false,
          routines: false,
          workout: false,
          reminders: false,
        },
  };
}

export async function updateGoogleCalendarPreferences(userId: string, preferences: GoogleCalendarPreferences) {
  const connection = await loadConnection(userId);
  if (!connection) throw new Error('Google Agenda não conectado.');
  if (connection.reauthorization_required) throw new GoogleReconnectRequiredError();
  const now = new Date().toISOString();
  const { error } = await getSupabase()
    .from('google_calendar_connections')
    .update({
      sync_enabled: preferences.auto_sync,
      sync_activities: preferences.activities,
      sync_routines: preferences.routines,
      sync_workout: preferences.workout,
      sync_reminders: preferences.reminders,
      updated_at: now,
    })
    .eq('user_id', userId);
  if (error) throw error;
  return googleCalendarStatus(userId);
}

export async function listGoogleCalendars(userId: string) {
  const connection = await loadConnection(userId);
  if (!connection) throw new Error('Google Agenda não conectado.');
  const accessToken = await accessTokenFor(connection);
  const response = await withReconnectHandling(userId, () =>
    googleRequest<{ items?: GoogleCalendarListItem[] }>(
      '/calendar/v3/users/me/calendarList?minAccessRole=writer&showHidden=false',
      accessToken,
    ),
  );
  return (response.items ?? [])
    .filter((item) => item.id && item.accessRole === 'owner')
    .map((item) => ({
      id: item.id,
      name: item.summary || item.id,
      primary: item.primary === true,
      time_zone: item.timeZone ?? APP_TIME_ZONE,
    }));
}

export async function selectGoogleCalendar(userId: string, calendarId: string) {
  const connection = await loadConnection(userId);
  if (!connection) throw new Error('Google Agenda não conectado.');
  if (connection.reauthorization_required) throw new GoogleReconnectRequiredError();
  const calendars = await listGoogleCalendars(userId);
  const selected = calendars.find((calendar) => calendar.id === calendarId);
  if (!selected) throw new Error('Agenda sem permissão de escrita ou inexistente.');
  const sb = getSupabase();
  if (connection.selected_calendar_id && connection.selected_calendar_id !== selected.id) {
    const accessToken = await accessTokenFor(connection);
    const { data: oldLinks, error: linksError } = await sb
      .from('google_calendar_event_links')
      .select('id,calendar_id,google_event_id')
      .eq('user_id', userId)
      .is('deleted_at', null);
    if (linksError) throw linksError;
    for (const link of oldLinks ?? []) {
      try {
        await withReconnectHandling(userId, () =>
          googleRequest<void>(
            `/calendar/v3/calendars/${encodeURIComponent(String(link.calendar_id))}/events/${encodeURIComponent(String(link.google_event_id))}`,
            accessToken,
            { method: 'DELETE' },
          ),
        );
      } catch (error) {
        if (!isMissingGoogleEventError(error)) throw error;
      }
    }
    const movedAt = new Date().toISOString();
    const { error: cleanupError } = await sb
      .from('google_calendar_event_links')
      .update({ deleted_at: movedAt, updated_at: movedAt })
      .eq('user_id', userId)
      .is('deleted_at', null);
    if (cleanupError) throw cleanupError;
    const { error: importsError } = await sb
      .from('google_calendar_imports')
      .delete()
      .eq('user_id', userId)
      .neq('calendar_id', selected.id);
    if (importsError) throw importsError;
  }
  const { error } = await sb
    .from('google_calendar_connections')
    .update({
      selected_calendar_id: selected.id,
      selected_calendar_name: selected.name,
      next_sync_token: null,
      updated_at: new Date().toISOString(),
    })
    .eq('user_id', userId);
  if (error) throw error;
  return selected;
}

function appDate(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: APP_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export function deterministicGoogleEventId(
  userId: string,
  calendarId: string,
  source: EvolynCalendarSource,
  generation = 0,
): string {
  // Google accepts lower-case base32hex IDs; a SHA-256 hex prefix is stable and valid.
  return createHash('sha256')
    .update(`${userId}:${calendarId}:${source.sourceType}:${source.sourceId}:${generation}`)
    .digest('hex')
    .slice(0, 32);
}

export function addMinutesToLocalDateTime(localDateTime: string, minutes: number): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(localDateTime);
  if (!match) throw new Error('Data local inválida.');
  const [, year, month, day, hour, minute, second = '00'] = match;
  const civilTime = new Date(Date.UTC(+year, +month - 1, +day, +hour, +minute + minutes, +second));
  return civilTime.toISOString().slice(0, 19);
}

export function buildGoogleCalendarEvent(
  name: string,
  schedule: ActivitySchedule,
  sourceType: EvolynCalendarSource['sourceType'],
  sourceId: string,
): CalendarEventBody | null {
  const times = schedule.times?.length ? schedule.times : [];
  if (schedule.kind === 'once' && schedule.once_at) {
    const start = new Date(schedule.once_at);
    if (!Number.isFinite(start.getTime())) return null;
    return {
      summary: `Evolyn · ${name}`,
      description: 'Planejado no Evolyn. Concluir este evento no Google não concede XP ou streak.',
      start: { dateTime: start.toISOString(), timeZone: APP_TIME_ZONE },
      end: {
        dateTime: new Date(start.getTime() + 30 * 60_000).toISOString(),
        timeZone: APP_TIME_ZONE,
      },
      extendedProperties: { private: { evolyn: '1', sourceType, sourceId } },
    };
  }
  if (!['daily', 'weekdays'].includes(schedule.kind) || times.length === 0) return null;
  const time = times[0];
  const localStart = `${appDate()}T${time}:00`;
  const weekdays = schedule.kind === 'daily' ? WEEKDAYS : (schedule.weekdays ?? []).map((day) => WEEKDAYS[day]);
  if (weekdays.length === 0) return null;
  return {
    summary: `Evolyn · ${name}`,
    description: 'Planejado no Evolyn. Concluir este evento no Google não concede XP ou streak.',
    start: { dateTime: localStart, timeZone: APP_TIME_ZONE },
    end: {
      dateTime: addMinutesToLocalDateTime(localStart, 30),
      timeZone: APP_TIME_ZONE,
    },
    recurrence: [`RRULE:FREQ=WEEKLY;BYDAY=${weekdays.join(',')}`],
    extendedProperties: { private: { evolyn: '1', sourceType, sourceId } },
  };
}

export function buildGoogleCalendarSources(
  name: string,
  schedule: ActivitySchedule,
  sourceType: EvolynCalendarSource['sourceType'],
  sourceId: string,
): EvolynCalendarSource[] {
  if (schedule.kind === 'once') {
    const body = buildGoogleCalendarEvent(name, schedule, sourceType, sourceId);
    return body ? [{ sourceType, sourceId, body }] : [];
  }
  const uniqueTimes = [...new Set(schedule.times ?? [])];
  return uniqueTimes.flatMap((time, index) => {
    const occurrenceId = index === 0 ? sourceId : `${sourceId}:time:${time.replace(':', '')}`;
    const body = buildGoogleCalendarEvent(name, { ...schedule, times: [time] }, sourceType, occurrenceId);
    return body ? [{ sourceType, sourceId: occurrenceId, body }] : [];
  });
}

async function evolynSources(userId: string, connection: GoogleConnectionRow): Promise<EvolynCalendarSource[]> {
  const [activities, routines, user] = await Promise.all([
    Activities.list(userId),
    Routines.list(userId),
    User.findById(userId),
  ]);
  const sources: EvolynCalendarSource[] = [];
  const selected = preferencesOf(connection);
  if (shouldSyncGoogleSource(selected, 'activity'))
    for (const activity of activities) {
      sources.push(...buildGoogleCalendarSources(activity.name, activity.schedule, 'activity', activity.id));
    }
  if (shouldSyncGoogleSource(selected, 'routine'))
    for (const routine of routines) {
      sources.push(...buildGoogleCalendarSources(routine.name, routine.schedule, 'routine', routine.id));
    }
  if (!user) return sources;
  const training = user.ab_training_profile_v2;
  if (
    shouldSyncGoogleSource(selected, 'workout') &&
    training?.training_reminder?.enabled &&
    training.training_days.length > 0
  ) {
    sources.push(
      ...buildGoogleCalendarSources(
        'Treino de core',
        {
          kind: 'weekdays',
          weekdays: training.training_days,
          times: [training.training_reminder.time],
        },
        'workout',
        'core-plan',
      ),
    );
  }
  if (shouldSyncGoogleSource(selected, 'reminder'))
    for (const reminder of normalizePersonalizedReminders(user.preferencias.lembretes_personalizados)) {
      if (!reminder.enabled) continue;
      const schedule: ActivitySchedule =
        reminder.schedule.kind === 'once'
          ? {
              kind: 'once',
              once_at: reminder.schedule.at,
              times: [],
              weekdays: [],
            }
          : {
              kind: 'weekdays',
              times: reminder.schedule.times,
              weekdays: reminder.schedule.weekdays,
            };
      sources.push(...buildGoogleCalendarSources(reminder.title, schedule, 'reminder', reminder.id));
    }
  return sources;
}

export async function syncEvolynToGoogle(userId: string) {
  const connection = await loadConnection(userId);
  if (!connection?.selected_calendar_id) throw new Error('Escolha uma agenda primeiro.');
  const token = await accessTokenFor(connection);
  const calendarId = connection.selected_calendar_id;
  const sb = getSupabase();
  const sources = await evolynSources(userId, connection);
  const { data: currentLinks, error: linksError } = await sb
    .from('google_calendar_event_links')
    .select('*')
    .eq('user_id', userId)
    .eq('calendar_id', calendarId);
  if (linksError) throw linksError;
  const links = new Map(
    (currentLinks ?? []).map((link) => [`${link.source_type}:${link.source_id}`, link as Record<string, unknown>]),
  );
  let created = 0;
  let updated = 0;

  const reserveLink = async (
    source: EvolynCalendarSource,
    eventId: string,
    generation: number,
  ) => {
    const now = new Date().toISOString();
    const { error } = await sb.from('google_calendar_event_links').upsert(
      {
        user_id: userId,
        source_type: source.sourceType,
        source_id: source.sourceId,
        calendar_id: calendarId,
        google_event_id: eventId,
        google_etag: null,
        event_generation: generation,
        deleted_at: null,
        updated_at: now,
      },
      { onConflict: 'user_id,source_type,source_id,calendar_id' },
    );
    if (error) throw error;
  };

  const createOrRecoverEvent = async (
    source: EvolynCalendarSource,
    initialGeneration: number,
  ): Promise<{ event: GoogleEvent; generation: number }> => {
    const pathBase = `/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events`;
    for (let generation = initialGeneration; generation < initialGeneration + 3; generation += 1) {
      const eventId = deterministicGoogleEventId(userId, calendarId, source, generation);
      await reserveLink(source, eventId, generation);
      try {
        const event = await googleRequest<GoogleEvent>(pathBase, token, {
          method: 'POST',
          body: JSON.stringify({ ...source.body, id: eventId }),
        });
        return { event, generation };
      } catch (error) {
        if (!(error instanceof GoogleApiError) || error.status !== 409) throw error;
        try {
          const existing = await googleRequest<GoogleEvent>(
            `${pathBase}/${encodeURIComponent(eventId)}`,
            token,
          );
          if (existing.status === 'cancelled') continue;
          const event = await googleRequest<GoogleEvent>(
            `${pathBase}/${encodeURIComponent(eventId)}`,
            token,
            { method: 'PATCH', body: JSON.stringify(source.body) },
          );
          return { event, generation };
        } catch (readError) {
          if (isMissingGoogleEventError(readError)) continue;
          throw readError;
        }
      }
    }
    throw new Error('Não foi possível recriar o evento no Google Agenda.');
  };

  for (const source of sources) {
    const key = `${source.sourceType}:${source.sourceId}`;
    const link = links.get(key);
    const pathBase = `/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events`;
    let event: GoogleEvent;
    let eventGeneration = Number(link?.event_generation ?? 0);
    const activeLink = link && !link.deleted_at ? link : null;
    if (activeLink) {
      try {
        event = await googleRequest<GoogleEvent>(
          `${pathBase}/${encodeURIComponent(String(activeLink.google_event_id))}`,
          token,
          { method: 'PATCH', body: JSON.stringify(source.body) },
        );
      } catch (error) {
        if (!isMissingGoogleEventError(error)) throw error;
        const recreated = await createOrRecoverEvent(
          source,
          Number(activeLink.event_generation ?? 0) + 1,
        );
        event = recreated.event;
        eventGeneration = recreated.generation;
        created += 1;
      }
    } else {
      const recreated = await createOrRecoverEvent(
        source,
        link ? Number(link.event_generation ?? 0) + 1 : 0,
      );
      event = recreated.event;
      eventGeneration = recreated.generation;
      created += 1;
    }
    const { error: linkError } = await sb.from('google_calendar_event_links').upsert(
      {
        user_id: userId,
        source_type: source.sourceType,
        source_id: source.sourceId,
        calendar_id: calendarId,
        google_event_id: event.id,
        google_etag: event.etag ?? null,
        event_generation: eventGeneration,
        deleted_at: null,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id,source_type,source_id,calendar_id' },
    );
    if (linkError) throw linkError;
    if (activeLink && event.id === activeLink.google_event_id) updated += 1;
    links.delete(key);
  }
  let removed = 0;
  for (const link of links.values()) {
    if (link.deleted_at) continue;
    try {
      await googleRequest<void>(
        `/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(String(link.google_event_id))}`,
        token,
        { method: 'DELETE' },
      );
    } catch (error) {
      if (!isMissingGoogleEventError(error)) throw error;
    }
    const { error: removeLinkError } = await sb
      .from('google_calendar_event_links')
      .update({
        deleted_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq('id', String(link.id))
      .eq('user_id', userId);
    if (removeLinkError) throw removeLinkError;
    removed += 1;
  }
  return { created, updated, removed, skipped: 0 };
}

async function importGoogleEvents(userId: string, allowReset = true) {
  const connection = await loadConnection(userId);
  if (!connection?.selected_calendar_id) throw new Error('Escolha uma agenda primeiro.');
  const accessToken = await accessTokenFor(connection);
  const calendarId = connection.selected_calendar_id;
  const sb = getSupabase();
  const { data: existingImports, error: existingError } = await sb
    .from('google_calendar_imports')
    .select('google_event_id,status')
    .eq('user_id', userId)
    .eq('calendar_id', calendarId);
  if (existingError) throw existingError;
  const existingStatus = new Map(
    (existingImports ?? []).map((item) => [String(item.google_event_id), String(item.status)]),
  );
  let pageToken: string | undefined;
  let nextSyncToken: string | undefined;
  let imported = 0;
  let pages = 0;
  try {
    do {
      pages += 1;
      if (pages > 20) throw new Error('Agenda grande demais para uma sincronização.');
      const query = new URLSearchParams({
        showDeleted: 'true',
        singleEvents: 'false',
        maxResults: '2500',
      });
      if (connection.next_sync_token) query.set('syncToken', connection.next_sync_token);
      if (pageToken) query.set('pageToken', pageToken);
      const response = await googleRequest<{
        items?: GoogleEvent[];
        nextPageToken?: string;
        nextSyncToken?: string;
      }>(`/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events?${query}`, accessToken);
      for (const event of response.items ?? []) {
        if (!event.id || event.extendedProperties?.private?.evolyn === '1') continue;
        const cancelled = event.status === 'cancelled';
        const previousStatus = existingStatus.get(event.id);
        const retainedStatus = previousStatus === 'converted' || previousStatus === 'dismissed';
        const startsAt = event.start?.dateTime ?? null;
        const allDay = event.start?.date ?? null;
        const { error } = await sb.from('google_calendar_imports').upsert(
          {
            user_id: userId,
            calendar_id: calendarId,
            google_event_id: event.id,
            title: event.summary?.trim().slice(0, 120) || 'Evento sem título',
            description: event.description?.trim().slice(0, 1000) || null,
            starts_at: startsAt,
            ends_at: event.end?.dateTime ?? null,
            all_day_date: allDay,
            recurrence: event.recurrence ?? [],
            status: retainedStatus ? previousStatus : cancelled ? 'cancelled' : 'suggested',
            updated_at: new Date().toISOString(),
          },
          {
            onConflict: 'user_id,calendar_id,google_event_id',
            ignoreDuplicates: false,
          },
        );
        if (error) throw error;
        imported += 1;
      }
      pageToken = response.nextPageToken;
      nextSyncToken = response.nextSyncToken ?? nextSyncToken;
    } while (pageToken);
  } catch (error) {
    if (allowReset && connection.next_sync_token && (error as { status?: number }).status === 410) {
      await getSupabase().from('google_calendar_connections').update({ next_sync_token: null }).eq('user_id', userId);
      return importGoogleEvents(userId, false);
    }
    throw error;
  }
  const syncedAt = new Date().toISOString();
  const { error } = await getSupabase()
    .from('google_calendar_connections')
    .update({
      next_sync_token: nextSyncToken ?? connection.next_sync_token,
      last_synced_at: syncedAt,
      updated_at: syncedAt,
    })
    .eq('user_id', userId);
  if (error) throw error;
  return {
    imported,
    incremental: Boolean(connection.next_sync_token),
    synced_at: syncedAt,
  };
}

export async function syncGoogleCalendar(userId: string) {
  const connection = await loadConnection(userId);
  if (!connection) throw new Error('Google Agenda não conectado.');
  if (connection.reauthorization_required) throw new GoogleReconnectRequiredError();
  return withReconnectHandling(userId, async () => {
    const [exported, imported] = await Promise.all([syncEvolynToGoogle(userId), importGoogleEvents(userId)]);
    return { exported, imported };
  });
}

export async function syncGoogleCalendarIfStale(userId: string) {
  const connection = await loadConnection(userId);
  if (!connection) return { skipped: true, reason: 'disabled' as const };
  const blocked = googleAutoSyncBlockReason(connection);
  if (blocked) return { skipped: true, reason: blocked };
  const lastSync = connection.last_synced_at ? new Date(connection.last_synced_at).getTime() : 0;
  if (Number.isFinite(lastSync) && Date.now() - lastSync < AUTO_SYNC_COOLDOWN_MS) {
    return { skipped: true, reason: 'cooldown' as const };
  }
  return { skipped: false, result: await syncGoogleCalendar(userId) };
}

export async function listGoogleSuggestions(userId: string) {
  const { data, error } = await getSupabase()
    .from('google_calendar_imports')
    .select('id,title,description,starts_at,ends_at,all_day_date,recurrence,status')
    .eq('user_id', userId)
    .eq('status', 'suggested')
    .or(`starts_at.gte.${new Date(Date.now() - 24 * 60 * 60_000).toISOString()},all_day_date.gte.${appDate()}`)
    .order('starts_at', { ascending: true, nullsFirst: false })
    .limit(50);
  if (error) throw error;
  return data ?? [];
}

const GOOGLE_WEEKDAY_TO_INDEX: Record<string, number> = {
  SU: 0,
  MO: 1,
  TU: 2,
  WE: 3,
  TH: 4,
  FR: 5,
  SA: 6,
};

export function activityScheduleFromGoogleEvent(
  startsAt: string | null,
  allDayDate: string | null,
  recurrence: unknown,
): ActivitySchedule | undefined {
  const rules = Array.isArray(recurrence) ? recurrence.filter((item): item is string => typeof item === 'string') : [];
  const rrule = rules.find((item) => item.toUpperCase().startsWith('RRULE:'))?.toUpperCase();
  const date = startsAt ? new Date(startsAt) : null;
  const validDate = date && Number.isFinite(date.getTime()) ? date : null;
  const time = validDate
    ? new Intl.DateTimeFormat('en-GB', {
        timeZone: APP_TIME_ZONE,
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
      }).format(validDate)
    : '09:00';
  if (rrule?.includes('FREQ=DAILY')) {
    return { kind: 'daily', times: [time], weekdays: [] };
  }
  if (rrule?.includes('FREQ=WEEKLY')) {
    const byDay = rrule.match(/(?:^|;)BYDAY=([^;]+)/)?.[1] ?? '';
    const weekdays = byDay
      .split(',')
      .map((day) => GOOGLE_WEEKDAY_TO_INDEX[day.slice(-2)])
      .filter((day): day is number => day !== undefined);
    if (weekdays.length > 0) return { kind: 'weekdays', times: [time], weekdays };
  }
  const onceAt = startsAt || (allDayDate ? `${allDayDate}T09:00:00-03:00` : null);
  return onceAt ? { kind: 'once', once_at: onceAt, times: [], weekdays: [] } : undefined;
}

export async function dismissGoogleSuggestion(userId: string, id: string) {
  const { data, error } = await getSupabase()
    .from('google_calendar_imports')
    .update({ status: 'dismissed', updated_at: new Date().toISOString() })
    .eq('id', id)
    .eq('user_id', userId)
    .eq('status', 'suggested')
    .select('id')
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error('Sugestão não encontrada.');
}

export async function convertGoogleSuggestion(userId: string, id: string, target: 'activity' | 'routine' | 'reminder') {
  const sb = getSupabase();
  const { data: item, error } = await sb
    .from('google_calendar_imports')
    .select('starts_at,all_day_date,recurrence,status,converted_type,converted_id')
    .eq('id', id)
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw error;
  if (!item) throw new Error('Sugestão não encontrada.');
  if (item.status === 'converted') {
    return {
      type: item.converted_type,
      id: item.converted_id,
      already_converted: true,
    };
  }
  if (item.status !== 'suggested') throw new Error('Sugestão indisponível para conversão.');

  const schedule = activityScheduleFromGoogleEvent(item.starts_at, item.all_day_date, item.recurrence);
  const { data: converted, error: conversionError } = await sb.rpc('convert_google_calendar_import', {
    p_user_id: userId,
    p_import_id: id,
    p_target: target,
    p_schedule: schedule ?? { kind: 'unscheduled', weekdays: [], times: [] },
  });
  if (conversionError) throw conversionError;
  return converted;
}

export async function disconnectGoogleCalendar(userId: string) {
  const connection = await loadConnection(userId);
  if (connection) {
    try {
      const refreshToken = decryptToken(connection.encrypted_refresh_token);
      await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(refreshToken)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      });
    } catch {
      // A remoção local é obrigatória mesmo se o Google estiver indisponível.
    }
  }
  const { error } = await getSupabase().rpc('disconnect_google_calendar', {
    p_user_id: userId,
  });
  if (error) throw error;
}
