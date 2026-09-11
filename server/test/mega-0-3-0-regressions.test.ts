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
    const sql = read('supabase/migrations/20260911180000_push_endpoint_global_unique.sql');
    expect(sql).toMatch(/push_subscriptions_endpoint_uidx|unique index.*endpoint/i);
    expect(sql).toMatch(/delete from public\.push_subscriptions/i);
  });

  it('repository transfere ownership e limpa dono anterior', () => {
    const source = read('server/src/repositories/push-subscription-repository.ts');
    expect(source).toContain("onConflict: 'endpoint'");
    expect(source).toMatch(/existing\.user_id !== userId/);
    expect(source).toMatch(/\.delete\(\)[\s\S]*\.eq\('endpoint'/);
  });

  it('logout limpa web push / schedules nativos antes do token', () => {
    const auth = read('client/src/context/AuthContext.tsx');
    expect(auth).toContain('removeWebPushSubscription');
    expect(auth).toContain('clearDeliveredSystemNotifications');
    expect(auth).toContain('notificationScheduler.sync([], { optOut: true })');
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

describe('activity xp 30', () => {
  it('shared e migration usam 30 XP full', () => {
    expect(read('shared/economy/activity-xp.ts')).toContain('ACTIVITY_XP_FULL = 30');
    expect(read('supabase/migrations/20260911180100_activity_xp_full_30.sql')).toMatch(
      /else 30 end/,
    );
  });
});
