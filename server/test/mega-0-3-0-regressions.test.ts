import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  PERSONAL_NOTIFICATION_MAX_REQUESTS,
  packNativeSchedulesFairly,
} from '../../shared/reminders.js';

const root = resolve(import.meta.dirname, '../..');
const read = (path: string) => readFileSync(resolve(root, path), 'utf8');

describe('push endpoint ownership', () => {
  it('migration torna endpoint único global e deduplica', () => {
    const sql = read('supabase/migrations/20260911163123_push_endpoint_global_unique.sql');
    expect(sql).toMatch(/push_subscriptions_endpoint_uidx|unique index.*endpoint/i);
    expect(sql).toMatch(/delete from public\.push_subscriptions/i);
  });

  it('repository faz upsert atômico via RPC', () => {
    const source = read('server/src/repositories/push-subscription-repository.ts');
    expect(source).toContain('upsert_push_subscription_atomic');
    expect(source).not.toMatch(/existing\.user_id !== userId/);
  });

  it('logout e unauthorized limpam web push / schedules nativos', () => {
    const auth = read('client/src/context/AuthContext.tsx');
    expect(auth).toContain('removeWebPushSubscription');
    expect(auth).toContain('clearDeliveredSystemNotifications');
    expect(auth).toContain('notificationScheduler.sync([], { optOut: true })');
    expect(auth).toContain('abdoria:unauthorized');
    expect(auth).toMatch(/unauthorized[\s\S]*unsubscribe|unauthorized[\s\S]*optOut/);
  });
});

describe('native reminder schedule packing', () => {
  it('distribui o teto de 64 de forma justa entre lembretes', () => {
    const planned = [
      ...Array.from({ length: 80 }, (_, i) => ({ reminderId: 'a', slot: i })),
      ...Array.from({ length: 10 }, (_, i) => ({ reminderId: 'b', slot: i })),
      ...Array.from({ length: 5 }, (_, i) => ({ reminderId: 'c', slot: i })),
    ];
    const packed = packNativeSchedulesFairly(planned, PERSONAL_NOTIFICATION_MAX_REQUESTS);
    expect(packed).toHaveLength(PERSONAL_NOTIFICATION_MAX_REQUESTS);
    const counts = Object.fromEntries(
      ['a', 'b', 'c'].map((id) => [id, packed.filter((item) => item.reminderId === id).length]),
    );
    expect(counts.b).toBe(10);
    expect(counts.c).toBe(5);
    expect(counts.a).toBe(PERSONAL_NOTIFICATION_MAX_REQUESTS - 15);
  });
});

describe('activity xp 20 / cap 100', () => {
  it('shared e migration usam 20 XP full e teto 100', () => {
    expect(read('shared/economy/activity-xp.ts')).toContain('ACTIVITY_XP_FULL = 20');
    expect(read('shared/economy/activity-xp.ts')).toContain('ACTIVITY_DAILY_XP_CAP = 100');
    expect(read('supabase/migrations/20260911163250_activity_xp_full_30_recorded.sql')).toMatch(
      /else 30 end/,
    );
    expect(read('supabase/migrations/20260915171654_activity_xp_20_cap_100.sql')).toMatch(
      /else 20 end/,
    );
    expect(read('supabase/migrations/20260915171654_activity_xp_20_cap_100.sql')).toContain(
      '100 - v_used',
    );
  });
});
