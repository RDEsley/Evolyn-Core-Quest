import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const migration = readFileSync(resolve(process.cwd(), '../supabase/migrations/20260916100000_myplant_boost_economy_v6.sql'), 'utf8');
const reproducibilityMigration = readFileSync(resolve(process.cwd(), '../supabase/migrations/20261001053000_myplant_boost_v_home_reproducibility.sql'), 'utf8');
const sourceMultiplierMigration = readFileSync(resolve(process.cwd(), '../supabase/migrations/20261001171819_myplant_boost_source_multiplier.sql'), 'utf8');
const routes = readFileSync(resolve(process.cwd(), 'src/routes/plant.ts'), 'utf8');

describe('MyPlant V6 server-authoritative economy', () => {
  it('stores boost state and idempotent executions server-side', () => {
    expect(migration).toContain('create table if not exists public.plant_boost_state');
    expect(migration).toContain('create table if not exists public.plant_boost_executions');
    expect(migration).toContain('primary key (user_id, idempotency_key)');
    expect(migration).toContain("p_action not in ('free', 'butterfly')");
  });

  it('keeps passive generation and golden rolls inside the atomic home/claim RPCs', () => {
    expect(migration).toContain('v_boost_equivalent');
    expect(migration).toContain("then 3 else 1 end");
    expect(migration).toContain('least(0.03');
    expect(migration).toContain('golden_leaves_awarded');
    expect(migration).toContain('evolyn_apply_economy_delta(p_user_id, p_day_key, 0, 0, 0, v_common, v_golden');
  });

  it('does not expose the pending boost tables to browser roles', () => {
    expect(migration).toContain('revoke all on table public.plant_boost_state, public.plant_boost_executions from public, anon, authenticated');
    expect(migration).toContain('grant all on table public.plant_boost_state, public.plant_boost_executions to service_role');
  });

  it('repairs v_home in the forward migration without changing the immutable V6 migration', () => {
    const activation = reproducibilityMigration.match(/create or replace function public\.activate_myplant_boost_atomic[\s\S]*?\$\$;/i)?.[0];
    const originalActivation = migration.match(/create or replace function public\.activate_myplant_boost_atomic[\s\S]*?\$\$;/i)?.[0];
    expect(activation).toBeDefined();
    expect(originalActivation).toBeDefined();
    expect(activation).toMatch(/declare[\s\S]*?v_home jsonb;/i);
    expect(activation).toContain("if p_action not in ('free', 'butterfly')");
    expect(activation).toContain("v_home := public.myplant_home_atomic(p_user_id");
    expect(reproducibilityMigration).toContain('grant execute on function public.activate_myplant_boost_atomic(uuid, text, uuid) to service_role');
    expect(originalActivation).not.toContain('v_home jsonb;');
  });
});

describe('MyPlant source-specific boosts', () => {
  it('preserves already-awarded 3x boosts and defines new free boosts as 2x for 15 minutes', () => {
    expect(sourceMultiplierMigration).toMatch(/boost_multiplier smallint not null default 3/);
    expect(sourceMultiplierMigration).toMatch(/boost_multiplier between 1 and 3/);
    expect(sourceMultiplierMigration).toContain("v_duration := case when p_action = 'free' then 900 else 300 end");
    expect(sourceMultiplierMigration).toContain("boost_multiplier = case when p_action = 'free' then 2 else 3 end");
    expect(sourceMultiplierMigration).toContain("p_action = 'free' and v_boost.free_used");
  });

  it('limits service-only rewarded boosts to three 3x windows of five minutes', () => {
    expect(sourceMultiplierMigration).toContain("p_action = 'rewarded' and v_boost.rewarded_ads_used >= 3");
    expect(sourceMultiplierMigration).toContain("v_status := 'rewarded_limit_reached'");
    expect(sourceMultiplierMigration).toContain("rewarded_ads_used = rewarded_ads_used + case when p_action = 'rewarded' then 1 else 0 end");
    expect(sourceMultiplierMigration).toContain("'rewarded_ads_available', false");
    expect(routes).toContain("plantRouter.post('/boost/rewarded'");
    expect(routes).toContain("code: 'rewarded_ads_unavailable'");
    expect(routes).toContain("action !== 'free' && action !== 'butterfly'");
    expect(sourceMultiplierMigration).toContain('revoke all on function public.activate_myplant_boost_atomic(uuid, text, uuid) from public, anon, authenticated');
    expect(sourceMultiplierMigration).toContain('grant execute on function public.activate_myplant_boost_atomic(uuid, text, uuid) to service_role');
  });

  it('settles elapsed generation with the awarded multiplier and only its overlap window', () => {
    expect(sourceMultiplierMigration).toContain('least(now(), v_boost.boost_until) - v_wallet.last_generation_at');
    expect(sourceMultiplierMigration).toContain('v_species.passive_leaves_per_day * (v_boost.boost_multiplier - 1)');
    expect(sourceMultiplierMigration).toContain('v_wallet.accrued_leaves + v_normal_equivalent + v_boost_equivalent');
    expect(sourceMultiplierMigration).toContain('greatest(0, v_species.passive_cap_leaves - v_pending_total)');
  });

  it('keeps the butterfly unavailable guard, consumed availability and five-minute window', () => {
    expect(sourceMultiplierMigration).toContain("p_action = 'butterfly' and not v_boost.butterfly_available");
    expect(sourceMultiplierMigration).toContain("butterfly_available = case when p_action = 'butterfly' then false else butterfly_available end");
    expect(sourceMultiplierMigration).toContain("butterfly_next_check_at = case when p_action = 'butterfly' then now() + interval '15 hours'");
    const retry = sourceMultiplierMigration.indexOf("if found then return v_existing.result_snapshot || jsonb_build_object('status', 'already_applied')");
    const home = sourceMultiplierMigration.indexOf('v_home := public.myplant_home_atomic');
    expect(retry).toBeGreaterThan(-1);
    expect(retry).toBeLessThan(home);
    expect(sourceMultiplierMigration).toContain("v_status := 'already_active'");
    expect(sourceMultiplierMigration).toContain('pg_advisory_xact_lock');
  });
});
