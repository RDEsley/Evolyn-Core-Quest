import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  GoogleApiError,
  activityScheduleFromGoogleEvent,
  addMinutesToLocalDateTime,
  buildGoogleCalendarEvent,
  buildGoogleCalendarSources,
  deterministicGoogleEventId,
  googleRequest,
  googleAutoSyncBlockReason,
  isGoogleAuthError,
  isGoogleCalendarConfigured,
  isMissingGoogleEventError,
  isTransientGoogleError,
  shouldSyncGoogleSource,
} from '../src/services/google-calendar.js';

const root = resolve(import.meta.dirname, '../..');

function readSrc(relativePath: string): string {
  return readFileSync(resolve(root, relativePath), 'utf8');
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('gift-code and auth hardening', () => {
  it('keeps former debug operations out of the public redemption path', () => {
    const service = readSrc('server/src/services/shop.ts');
    const route = readSrc('server/src/routes/shop.ts');
    const forbidden = ['violadearco', 'levelup', 'streak0'];
    for (const value of forbidden) {
      expect(service.toLowerCase()).not.toContain(value);
      expect(route.toLowerCase()).not.toContain(value);
    }
    expect(service).not.toMatch(/MASTER_UNLOCK_CODE|LEVEL_UP_CODE|STREAK_TEST_CODE/);
  });

  it('keeps full unlock behind an explicit admin role check', () => {
    const users = readSrc('server/src/routes/users.ts');
    const admin = readSrc('server/src/routes/admin.ts');
    expect(users).toContain("if (user.role !== 'admin') return false");
    expect(admin).toContain("if (roleOf(actorOf(res)) !== 'admin')");
  });

  it('removes and revokes the Calendar connection before account deletion', () => {
    const users = readSrc('server/src/routes/users.ts');
    expect(users).toMatch(/disconnectGoogleCalendar\(user\.id\)[\s\S]*User\.deleteById\(user\.id\)/);
  });

  it('uses distributed throttling and a non-enumerating recovery response', () => {
    const auth = readSrc('server/src/routes/auth.ts');
    expect(auth).toContain('consumeAuthRateLimit');
    expect(auth).toContain('recuperação automática ainda não está disponível');
    expect(auth).not.toMatch(/forgot-password[\s\S]*Usuário não encontrado/);
    expect(auth).toContain('password.length < 8');
  });
});

describe('Google Calendar mapping', () => {
  it('keeps recurring start and end in the same civil timezone even when CI runs in UTC', () => {
    const previousTz = process.env.TZ;
    process.env.TZ = 'UTC';
    try {
      const event = buildGoogleCalendarEvent(
        'Treino noturno',
        { kind: 'weekdays', times: ['19:00'], weekdays: [2, 4] },
        'workout',
        'core-plan',
      )!;
      expect(event.start.timeZone).toBe('America/Sao_Paulo');
      expect(event.end.timeZone).toBe('America/Sao_Paulo');
      expect(event.start.dateTime).toMatch(/T19:00:00$/);
      expect(event.end.dateTime).toMatch(/T19:30:00$/);
      const startInstant = Date.parse(`${event.start.dateTime}-03:00`);
      const endInstant = Date.parse(`${event.end.dateTime}-03:00`);
      expect(endInstant - startInstant).toBe(30 * 60_000);
      expect(endInstant).toBeGreaterThan(startInstant);
      expect(event.recurrence).toEqual(['RRULE:FREQ=WEEKLY;BYDAY=TU,TH']);
      expect(addMinutesToLocalDateTime('2026-09-09T23:50:00', 30)).toBe('2026-09-10T00:20:00');
    } finally {
      process.env.TZ = previousTz;
    }
  });

  it('keeps one-off offsets semantic and requires explicit export selection', () => {
    const once = buildGoogleCalendarEvent(
      'Consulta',
      {
        kind: 'once',
        once_at: '2026-09-09T19:00:00-03:00',
        times: [],
        weekdays: [],
      },
      'activity',
      'a1',
    )!;
    expect(Date.parse(once.end.dateTime!) - Date.parse(once.start.dateTime!)).toBe(30 * 60_000);
    const conservative = {
      auto_sync: false,
      activities: false,
      routines: false,
      workout: false,
      reminders: false,
    };
    expect(shouldSyncGoogleSource(conservative, 'activity')).toBe(false);
    expect(shouldSyncGoogleSource({ ...conservative, routines: true }, 'routine')).toBe(true);
  });

  it('preserves auto-sync preference while pausing work that requires reconnection', () => {
    expect(
      googleAutoSyncBlockReason({
        sync_enabled: true,
        selected_calendar_id: 'primary',
        reauthorization_required: true,
      }),
    ).toBe('reconnect_required');
    expect(
      googleAutoSyncBlockReason({
        sync_enabled: true,
        selected_calendar_id: 'primary',
        reauthorization_required: false,
      }),
    ).toBeNull();

    const service = readSrc('server/src/services/google-calendar.ts');
    const reconnectUpdate = service.match(/async function markReconnectRequired[\s\S]*?^}/m)?.[0] ?? '';
    expect(reconnectUpdate).toContain('reauthorization_required: true');
    expect(reconnectUpdate).not.toContain('sync_enabled');
  });

  it('rejects an invalid token-encryption key before exposing Calendar as available', () => {
    const previous = {
      id: process.env.GOOGLE_OAUTH_CLIENT_ID,
      secret: process.env.GOOGLE_OAUTH_CLIENT_SECRET,
      redirect: process.env.GOOGLE_OAUTH_REDIRECT_URI,
      key: process.env.GOOGLE_TOKEN_ENCRYPTION_KEY,
    };
    process.env.GOOGLE_OAUTH_CLIENT_ID = 'client';
    process.env.GOOGLE_OAUTH_CLIENT_SECRET = 'secret';
    process.env.GOOGLE_OAUTH_REDIRECT_URI = 'https://example.test/callback';
    process.env.GOOGLE_TOKEN_ENCRYPTION_KEY = Buffer.alloc(12).toString('base64');
    expect(isGoogleCalendarConfigured()).toBe(false);
    process.env.GOOGLE_TOKEN_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString('base64');
    expect(isGoogleCalendarConfigured()).toBe(true);
    for (const [name, value] of Object.entries({
      GOOGLE_OAUTH_CLIENT_ID: previous.id,
      GOOGLE_OAUTH_CLIENT_SECRET: previous.secret,
      GOOGLE_OAUTH_REDIRECT_URI: previous.redirect,
      GOOGLE_TOKEN_ENCRYPTION_KEY: previous.key,
    })) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  });
  it('uses stable valid event IDs so a retry cannot create a second event', () => {
    const source = {
      sourceType: 'activity' as const,
      sourceId: 'activity-42',
      body: buildGoogleCalendarEvent(
        'Alongamento',
        { kind: 'daily', times: ['08:30'], weekdays: [] },
        'activity',
        'activity-42',
      )!,
    };
    const first = deterministicGoogleEventId('user-1', 'primary', source);
    expect(deterministicGoogleEventId('user-1', 'primary', source)).toBe(first);
    expect(first).toMatch(/^[0-9a-v]{5,1024}$/);
    expect(deterministicGoogleEventId('user-2', 'primary', source)).not.toBe(first);
    expect(deterministicGoogleEventId('user-1', 'primary', source, 1)).not.toBe(first);
  });

  it('preserves Google error details without treating quota or organizer errors as revoked OAuth', () => {
    const quota = new GoogleApiError(403, {
      error: {
        code: 403,
        message: 'Rate Limit Exceeded',
        errors: [{ domain: 'usageLimits', reason: 'userRateLimitExceeded' }],
      },
    });
    expect(quota.status).toBe(403);
    expect(quota.code).toBe(403);
    expect(quota.reasons).toEqual(['userRateLimitExceeded']);
    expect(quota.domains).toEqual(['usageLimits']);
    expect(isTransientGoogleError(quota)).toBe(true);
    expect(isGoogleAuthError(quota)).toBe(false);

    const nonOrganizer = new GoogleApiError(403, {
      error: { errors: [{ reason: 'forbiddenForNonOrganizer' }] },
    });
    expect(nonOrganizer.message).toContain('organizador');
    expect(isTransientGoogleError(nonOrganizer)).toBe(false);
    expect(isGoogleAuthError(nonOrganizer)).toBe(false);
    expect(isGoogleAuthError(new GoogleApiError(401))).toBe(true);
    expect(isMissingGoogleEventError(new GoogleApiError(410))).toBe(true);
  });

  it('retries transient Google failures with a bounded backoff', async () => {
    vi.useFakeTimers();
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: {
              code: 403,
              errors: [{ domain: 'usageLimits', reason: 'rateLimitExceeded' }],
            },
          }),
          { status: 403, headers: { 'Content-Type': 'application/json' } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ id: 'event-1' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );
    vi.stubGlobal('fetch', fetchMock);

    const request = googleRequest<{ id: string }>('/calendar/v3/test', 'token');
    await vi.advanceTimersByTimeAsync(220);
    await expect(request).resolves.toEqual({ id: 'event-1' });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('maps one-off and recurring schedules with Evolyn ownership metadata', () => {
    const once = buildGoogleCalendarEvent(
      'Consulta',
      {
        kind: 'once',
        once_at: '2026-09-10T15:00:00-03:00',
        times: [],
        weekdays: [],
      },
      'reminder',
      'reminder-1',
    );
    expect(once?.start.dateTime).toBe('2026-09-10T18:00:00.000Z');
    expect(once?.extendedProperties.private).toMatchObject({
      evolyn: '1',
      sourceType: 'reminder',
    });

    const weekly = buildGoogleCalendarEvent(
      'Treino',
      { kind: 'weekdays', times: ['19:00'], weekdays: [1, 3, 5] },
      'workout',
      'core-plan',
    );
    expect(weekly?.recurrence).toEqual(['RRULE:FREQ=WEEKLY;BYDAY=MO,WE,FR']);
    expect(weekly?.description).toContain('não concede XP ou streak');

    const multipleTimes = buildGoogleCalendarSources(
      'Água',
      { kind: 'daily', times: ['08:00', '17:30', '17:30'], weekdays: [] },
      'reminder',
      'hydrate',
    );
    expect(multipleTimes).toHaveLength(2);
    expect(multipleTimes.map((entry) => entry.sourceId)).toEqual(['hydrate', 'hydrate:time:1730']);
    expect(multipleTimes[1]?.body.start.dateTime).toContain('T17:30:00');
  });

  it('keeps OAuth tokens server-only and imported events non-rewarding', () => {
    const service = readSrc('server/src/services/google-calendar.ts');
    const client = readSrc('client/src/lib/api/calendar.ts');
    expect(service).toContain('aes-256-gcm');
    expect(service).toContain('calendar.events.owned');
    expect(service).not.toContain('calendar.events.readonly');
    expect(service).toContain("'/oauth2/v3/userinfo'");
    expect(service).toContain('next_sync_token');
    expect(service).toMatch(/["']convert_google_calendar_import["']/);
    expect(service).toMatch(/previousStatus === ["']converted["']/);
    expect(client).not.toMatch(/refresh_token|access_token|GOOGLE_OAUTH_CLIENT_SECRET/);
    expect(service).not.toMatch(/grantXp|addXp|streak_atual/);
  });

  it('preserves Google recurrence when an event becomes Evolyn planning', () => {
    expect(
      activityScheduleFromGoogleEvent('2026-09-14T11:30:00.000Z', null, ['RRULE:FREQ=WEEKLY;BYDAY=MO,WE,FR']),
    ).toEqual({ kind: 'weekdays', times: ['08:30'], weekdays: [1, 3, 5] });
    expect(activityScheduleFromGoogleEvent(null, '2026-09-20', ['RRULE:FREQ=DAILY'])).toEqual({
      kind: 'daily',
      times: ['09:00'],
      weekdays: [],
    });
  });
});

describe('consolidation migration', () => {
  it('isolates Calendar credentials, removes AFK relic and adds integrity indexes', () => {
    const sql = readSrc('supabase/migrations/20260909182447_consolidation_calendar_security_nutrition.sql');
    expect(sql).toContain('revoke all on table public.google_calendar_connections from anon, authenticated');
    expect(sql).toContain('disconnect_google_calendar');
    expect(sql).toContain('drop table if exists public.user_afk_state');
    expect(sql).toContain('daily_reward_claims_pkey primary key');
    expect(sql).toContain('food_logs_food_id_idx');
    expect(sql).toContain("'usda_fdc'");
    expect(sql).toContain("'CC0 1.0 / domínio público'");
  });

  it('converts imported events atomically and idempotently', () => {
    const sql = readSrc('supabase/migrations/20260909195800_calendar_conversion_idempotency.sql');
    expect(sql).toContain('for update');
    expect(sql).toContain("if imported.status = 'converted'");
    expect(sql).toContain('insert into public.activities');
    expect(sql).toContain('insert into public.routines');
    expect(sql).toContain('to service_role');
    expect(sql).toContain('from public, anon, authenticated');
  });

  it('adds conservative sync preferences and idempotent reminder conversion', () => {
    const sql = readSrc('supabase/migrations/20260910013514_calendar_sync_preferences_and_reminders.sql');
    expect(sql).toContain('alter column sync_enabled set default false');
    expect(sql).toContain('sync_activities boolean not null default false');
    expect(sql).toContain("p_target not in ('activity', 'routine', 'reminder')");
    expect(sql).toContain("'{lembretes_personalizados}'");
    expect(sql).toContain('for update');
    expect(sql).toContain("if imported.status = 'converted'");
    expect(sql).toContain('to service_role');
  });

  it('tracks Google identity changes and event tombstone generations', () => {
    const sql = readSrc('supabase/migrations/20260910181715_harden_google_calendar_identity_and_events.sql');
    expect(sql).toContain('google_account_sub text');
    expect(sql).toContain('event_generation integer not null default 0');
    expect(sql).toContain('replace_google_calendar_connection_identity');
    expect(sql).toContain('for update');
    expect(sql).toContain('delete from public.google_calendar_imports');
    expect(sql).toContain('delete from public.google_calendar_event_links');
    expect(sql).toContain('to service_role');

    const service = readSrc('server/src/services/google-calendar.ts');
    expect(service).toContain('isMissingGoogleEventError');
    expect(service).toContain('event_generation');
    expect(service).not.toMatch(/status\s*===\s*403\s*\|\|\s*error instanceof GoogleReconnectRequiredError/);
  });

  it('retires Jackknife without changing completed workout history', () => {
    const sql = readSrc('supabase/migrations/20260911024618_retire_jackknife_exercise.sql');
    expect(sql).toContain("where slug = 'jackknife-sit-up'");
    expect(sql).toContain('set ativo = false');
    expect(sql).toContain("jsonb_set(exercise.value, '{slug}', to_jsonb('v-ups'::text))");
    expect(sql).not.toContain('workout_history');
  });

  it('blocks Calendar controls while reconnection is required', () => {
    const section = readSrc('client/src/components/settings/GoogleCalendarSection.tsx');
    expect(section).toMatch(/disabled=\{Boolean\(busy\) \|\| status\.reconnect_required\}/);
    expect(section).toContain('status.reconnect_required');
  });
});
