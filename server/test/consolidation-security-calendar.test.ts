import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  activityScheduleFromGoogleEvent,
  buildGoogleCalendarEvent,
  buildGoogleCalendarSources,
  deterministicGoogleEventId,
} from '../src/services/google-calendar.js';

const root = resolve(import.meta.dirname, '../..');

function readSrc(relativePath: string): string {
  return readFileSync(resolve(root, relativePath), 'utf8');
}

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
    expect(auth).toContain('Se a conta existir');
    expect(auth).not.toMatch(/forgot-password[\s\S]*Usuário não encontrado/);
    expect(auth).toContain('password.length < 8');
  });
});

describe('Google Calendar mapping', () => {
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
  });

  it('maps one-off and recurring schedules with Evolyn ownership metadata', () => {
    const once = buildGoogleCalendarEvent(
      'Consulta',
      { kind: 'once', once_at: '2026-09-10T15:00:00-03:00', times: [], weekdays: [] },
      'reminder',
      'reminder-1',
    );
    expect(once?.start.dateTime).toBe('2026-09-10T18:00:00.000Z');
    expect(once?.extendedProperties.private).toMatchObject({ evolyn: '1', sourceType: 'reminder' });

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
    expect(service).toContain('next_sync_token');
    expect(service).toContain("'convert_google_calendar_import'");
    expect(service).toContain("previousStatus === 'converted'");
    expect(client).not.toMatch(/refresh_token|access_token|GOOGLE_OAUTH_CLIENT_SECRET/);
    expect(service).not.toMatch(/grantXp|addXp|streak_atual/);
  });

  it('preserves Google recurrence when an event becomes Evolyn planning', () => {
    expect(
      activityScheduleFromGoogleEvent(
        '2026-09-14T11:30:00.000Z',
        null,
        ['RRULE:FREQ=WEEKLY;BYDAY=MO,WE,FR'],
      ),
    ).toEqual({ kind: 'weekdays', times: ['08:30'], weekdays: [1, 3, 5] });
    expect(
      activityScheduleFromGoogleEvent(null, '2026-09-20', ['RRULE:FREQ=DAILY']),
    ).toEqual({ kind: 'daily', times: ['09:00'], weekdays: [] });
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
});
