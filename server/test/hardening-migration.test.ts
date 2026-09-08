import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const migration = readFileSync(
  fileURLToPath(
    new URL(
      '../../supabase/migrations/20260908121846_harden_atomic_economy_and_nutrition.sql',
      import.meta.url,
    ),
  ),
  'utf8',
).toLowerCase();

describe('security and atomicity hardening migration', () => {
  it('keeps every sensitive RPC private to service_role', () => {
    for (const fn of [
      'write_user_nutrition_recipe',
      'merge_gamification_derived_state',
      'claim_daily_gift_atomic',
      'finalize_daily_workout_reward',
      'complete_activity_atomic',
    ]) {
      expect(migration).toContain(`revoke all on function public.${fn}`);
      expect(migration).toContain(`grant execute on function public.${fn}`);
    }
    expect(migration).toContain("set search_path = ''");
    expect(migration).not.toContain('references auth.users');
  });

  it('owns and validates recipe plus item foods inside one transaction', () => {
    expect(migration).toContain("owner_user_id = p_user_id and source = 'user'");
    expect(migration).toContain("f.source = 'global'");
    expect(migration).toContain('f.owner_user_id = p_user_id');
    expect(migration).toMatch(/delete from public\.nutrition_recipe_items[\s\S]+insert into public\.nutrition_recipe_items/);
  });

  it('serializes gift, workout and activity mutations on the profile', () => {
    expect(migration.match(/from public\.profiles[\s\S]{0,120}for update/g)?.length).toBeGreaterThanOrEqual(3);
    expect(migration).toContain('on conflict (user_id, day_key) do nothing');
    expect(migration).toContain("'status', 'already_claimed'");
    expect(migration).toContain("'status', 'duplicate'");
    expect(migration).toContain('least(v_base + v_bonus, greatest(0, 250 - v_used))');
    expect(migration).toContain('v_gam := v_gam || coalesce(p_gamification_patch');
    expect(migration).toContain("coalesce(p_xp_diario, '{}'::jsonb) || v_xp_day");
  });

  it('makes workout retries resumable without rerolling persisted XP', () => {
    expect(migration).toContain('add column if not exists applied_at');
    expect(migration).toContain('add column if not exists reward_finalized_at');
    expect(migration).toContain('v_reward.xp_awarded');
    expect(migration).toContain('v_history.reward_finalized_at is not null');
  });
});
