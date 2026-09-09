import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from 'node:crypto';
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
  google_account_email: string;
  encrypted_refresh_token: string;
  selected_calendar_id: string | null;
  selected_calendar_name: string | null;
  next_sync_token: string | null;
  sync_enabled: boolean;
  connected_at: string;
  last_synced_at: string | null;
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
  return Boolean(
    process.env.GOOGLE_OAUTH_CLIENT_ID?.trim() &&
      process.env.GOOGLE_OAUTH_CLIENT_SECRET?.trim() &&
      process.env.GOOGLE_OAUTH_REDIRECT_URI?.trim() &&
      process.env.GOOGLE_TOKEN_ENCRYPTION_KEY?.trim(),
  );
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
  return Buffer.concat([
    decipher.update(Buffer.from(ciphertextRaw, 'base64url')),
    decipher.final(),
  ]).toString('utf8');
}

function hashState(state: string): string {
  return createHash('sha256').update(state).digest('hex');
}

async function googleRequest<T>(
  path: string,
  accessToken: string,
  init: RequestInit = {},
): Promise<T> {
  const response = await fetch(`${GOOGLE_API}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: 'application/json',
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      ...init.headers,
    },
  });
  if (!response.ok) {
    const error = new Error(`Google Calendar respondeu ${response.status}.`) as Error & {
      status?: number;
    };
    error.status = response.status;
    throw error;
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

async function exchangeToken(params: URLSearchParams): Promise<GoogleTokenResponse> {
  const response = await fetch(GOOGLE_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: params,
  });
  const body = (await response.json()) as GoogleTokenResponse;
  if (!response.ok || body.error) {
    throw new Error(body.error_description || 'Não foi possível autenticar com o Google.');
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
  const token = await exchangeToken(
    new URLSearchParams({
      client_id: requiredEnv('GOOGLE_OAUTH_CLIENT_ID'),
      client_secret: requiredEnv('GOOGLE_OAUTH_CLIENT_SECRET'),
      refresh_token: decryptToken(connection.encrypted_refresh_token),
      grant_type: 'refresh_token',
    }),
  );
  if (!token.access_token) throw new Error('Google não retornou um access token.');
  return token.access_token;
}

export async function createGoogleAuthorization(userId: string): Promise<string> {
  if (!isGoogleCalendarConfigured()) throw new Error('Integração Google Agenda indisponível.');
  const state = randomBytes(32).toString('base64url');
  const stateHash = hashState(state);
  const sb = getSupabase();
  const { error: cleanupError } = await sb
    .from('google_calendar_oauth_states')
    .delete()
    .eq('user_id', userId);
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
  const identity = await googleRequest<{ email?: string }>('/oauth2/v2/userinfo', token.access_token);
  if (!identity.email) throw new Error('Não foi possível identificar a conta Google.');

  const { error } = await sb.from('google_calendar_connections').upsert({
    user_id: String(consumed.user_id),
    google_account_email: identity.email,
    encrypted_refresh_token: encryptToken(token.refresh_token),
    selected_calendar_id: null,
    selected_calendar_name: null,
    next_sync_token: null,
    sync_enabled: true,
    connected_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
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
  };
}

export async function listGoogleCalendars(userId: string) {
  const connection = await loadConnection(userId);
  if (!connection) throw new Error('Google Agenda não conectado.');
  const accessToken = await accessTokenFor(connection);
  const response = await googleRequest<{ items?: GoogleCalendarListItem[] }>(
    '/calendar/v3/users/me/calendarList?minAccessRole=writer&showHidden=false',
    accessToken,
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
        await googleRequest<void>(
          `/calendar/v3/calendars/${encodeURIComponent(String(link.calendar_id))}/events/${encodeURIComponent(String(link.google_event_id))}`,
          accessToken,
          { method: 'DELETE' },
        );
      } catch (error) {
        if ((error as { status?: number }).status !== 404) throw error;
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
): string {
  // Google accepts lower-case base32hex IDs; a SHA-256 hex prefix is stable and valid.
  return createHash('sha256')
    .update(`${userId}:${calendarId}:${source.sourceType}:${source.sourceId}`)
    .digest('hex')
    .slice(0, 32);
}

function addMinutes(localDateTime: string, minutes: number): string {
  const date = new Date(localDateTime);
  if (Number.isFinite(date.getTime())) return new Date(date.getTime() + minutes * 60_000).toISOString();
  const [datePart, timePart] = localDateTime.split('T');
  const [hour, minute] = (timePart ?? '09:00').split(':').map(Number);
  const total = hour * 60 + minute + minutes;
  return `${datePart}T${String(Math.floor(total / 60) % 24).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}:00`;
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
      end: { dateTime: new Date(start.getTime() + 30 * 60_000).toISOString(), timeZone: APP_TIME_ZONE },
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
    end: { dateTime: addMinutes(localStart, 30), timeZone: APP_TIME_ZONE },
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
    const body = buildGoogleCalendarEvent(
      name,
      { ...schedule, times: [time] },
      sourceType,
      occurrenceId,
    );
    return body ? [{ sourceType, sourceId: occurrenceId, body }] : [];
  });
}

async function evolynSources(userId: string): Promise<EvolynCalendarSource[]> {
  const [activities, routines, user] = await Promise.all([
    Activities.list(userId),
    Routines.list(userId),
    User.findById(userId),
  ]);
  const sources: EvolynCalendarSource[] = [];
  for (const activity of activities) {
    sources.push(...buildGoogleCalendarSources(activity.name, activity.schedule, 'activity', activity.id));
  }
  for (const routine of routines) {
    sources.push(...buildGoogleCalendarSources(routine.name, routine.schedule, 'routine', routine.id));
  }
  if (!user) return sources;
  const training = user.ab_training_profile_v2;
  if (training?.training_reminder?.enabled && training.training_days.length > 0) {
    sources.push(...buildGoogleCalendarSources(
      'Treino de core',
      {
        kind: 'weekdays',
        weekdays: training.training_days,
        times: [training.training_reminder.time],
      },
      'workout',
      'core-plan',
    ));
  }
  for (const reminder of normalizePersonalizedReminders(user.preferencias.lembretes_personalizados)) {
    if (!reminder.enabled) continue;
    const schedule: ActivitySchedule =
      reminder.schedule.kind === 'once'
        ? { kind: 'once', once_at: reminder.schedule.at, times: [], weekdays: [] }
        : { kind: 'weekdays', times: reminder.schedule.times, weekdays: reminder.schedule.weekdays };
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
  const sources = await evolynSources(userId);
  const { data: currentLinks, error: linksError } = await sb
    .from('google_calendar_event_links')
    .select('*')
    .eq('user_id', userId)
    .eq('calendar_id', calendarId)
    .is('deleted_at', null);
  if (linksError) throw linksError;
  const links = new Map(
    (currentLinks ?? []).map((link) => [`${link.source_type}:${link.source_id}`, link as Record<string, unknown>]),
  );
  let created = 0;
  let updated = 0;
  for (const source of sources) {
    const key = `${source.sourceType}:${source.sourceId}`;
    const link = links.get(key);
    const pathBase = `/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events`;
    let event: GoogleEvent;
    if (link) {
      event = await googleRequest<GoogleEvent>(
        `${pathBase}/${encodeURIComponent(String(link.google_event_id))}`,
        token,
        { method: 'PATCH', body: JSON.stringify(source.body) },
      );
    } else {
      const eventId = deterministicGoogleEventId(userId, calendarId, source);
      try {
        event = await googleRequest<GoogleEvent>(pathBase, token, {
          method: 'POST',
          body: JSON.stringify({ ...source.body, id: eventId }),
        });
      } catch (error) {
        if ((error as { status?: number }).status !== 409) throw error;
        // A primeira tentativa pode ter sido aceita pelo Google e perdido a resposta.
        event = await googleRequest<GoogleEvent>(
          `${pathBase}/${encodeURIComponent(eventId)}`,
          token,
        );
      }
    }
    const { error: linkError } = await sb.from('google_calendar_event_links').upsert(
      {
        user_id: userId,
        source_type: source.sourceType,
        source_id: source.sourceId,
        calendar_id: calendarId,
        google_event_id: event.id,
        google_etag: event.etag ?? null,
        deleted_at: null,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id,source_type,source_id,calendar_id' },
    );
    if (linkError) throw linkError;
    if (link) updated += 1;
    else created += 1;
    links.delete(key);
  }
  let removed = 0;
  for (const link of links.values()) {
    try {
      await googleRequest<void>(
        `/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(String(link.google_event_id))}`,
        token,
        { method: 'DELETE' },
      );
    } catch (error) {
      if ((error as { status?: number }).status !== 404) throw error;
    }
    const { error: removeLinkError } = await sb
      .from('google_calendar_event_links')
      .update({ deleted_at: new Date().toISOString(), updated_at: new Date().toISOString() })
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
      const query = new URLSearchParams({ showDeleted: 'true', singleEvents: 'false', maxResults: '2500' });
      if (connection.next_sync_token) query.set('syncToken', connection.next_sync_token);
      if (pageToken) query.set('pageToken', pageToken);
      const response = await googleRequest<{
        items?: GoogleEvent[];
        nextPageToken?: string;
        nextSyncToken?: string;
      }>(
        `/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events?${query}`,
        accessToken,
      );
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
          { onConflict: 'user_id,calendar_id,google_event_id', ignoreDuplicates: false },
        );
        if (error) throw error;
        imported += 1;
      }
      pageToken = response.nextPageToken;
      nextSyncToken = response.nextSyncToken ?? nextSyncToken;
    } while (pageToken);
  } catch (error) {
    if (allowReset && connection.next_sync_token && (error as { status?: number }).status === 410) {
      await getSupabase()
        .from('google_calendar_connections')
        .update({ next_sync_token: null })
        .eq('user_id', userId);
      return importGoogleEvents(userId, false);
    }
    throw error;
  }
  const syncedAt = new Date().toISOString();
  const { error } = await getSupabase()
    .from('google_calendar_connections')
    .update({ next_sync_token: nextSyncToken ?? connection.next_sync_token, last_synced_at: syncedAt, updated_at: syncedAt })
    .eq('user_id', userId);
  if (error) throw error;
  return { imported, incremental: Boolean(connection.next_sync_token), synced_at: syncedAt };
}

export async function syncGoogleCalendar(userId: string) {
  const [exported, imported] = await Promise.all([
    syncEvolynToGoogle(userId),
    importGoogleEvents(userId),
  ]);
  return { exported, imported };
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

export async function convertGoogleSuggestion(
  userId: string,
  id: string,
  target: 'activity' | 'routine',
) {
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
    return { type: item.converted_type, id: item.converted_id, already_converted: true };
  }
  if (item.status !== 'suggested') throw new Error('Sugestão indisponível para conversão.');

  const schedule = activityScheduleFromGoogleEvent(item.starts_at, item.all_day_date, item.recurrence);
  const { data: converted, error: conversionError } = await sb.rpc(
    'convert_google_calendar_import',
    {
      p_user_id: userId,
      p_import_id: id,
      p_target: target,
      p_schedule: schedule ?? { kind: 'unscheduled', weekdays: [], times: [] },
    },
  );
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
  const { error } = await getSupabase().rpc('disconnect_google_calendar', { p_user_id: userId });
  if (error) throw error;
}
