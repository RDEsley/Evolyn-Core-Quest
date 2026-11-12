import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const sql = readFileSync(
  fileURLToPath(
    new URL(
      '../../supabase/migrations/20260907172044_level_reward_track_v1.sql',
      import.meta.url,
    ),
  ),
  'utf8',
).toLowerCase();

describe('level reward migration hardening', () => {
  it('enforces a unique versioned claim per user and level', () => {
    expect(sql).toContain('primary key (user_id, level, track_version)');
    expect(sql).toContain('on conflict (user_id, level, track_version) do nothing');
  });

  it('serializes concurrent grants behind the profile lock', () => {
    expect(sql).toMatch(/from public\.profiles[\s\S]+for update/);
    expect(sql).toContain('get diagnostics v_inserted_count = row_count');
  });

  it('validates lifetime XP and never trusts client reward fields directly', () => {
    expect(sql).toContain("v_lifetime_xp < v_xp_floor");
    expect(sql).toContain("message = 'level_reward_locked'");
  });

  it('is private to the service role and preserves inventory caps with fallback', () => {
    expect(sql).toContain('enable row level security');
    expect(sql).toContain('from public, anon, authenticated');
    expect(sql).toContain('to service_role');
    expect(sql).toContain('99 - v_frozen_current');
    expect(sql).toContain('v_reward_fallback');
  });
});
