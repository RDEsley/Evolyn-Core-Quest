import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const migration = readFileSync(resolve(process.cwd(), '../supabase/migrations/20260916100000_myplant_boost_economy_v6.sql'), 'utf8');
const reproducibilityMigration = readFileSync(resolve(process.cwd(), '../supabase/migrations/20261001053000_myplant_boost_v_home_reproducibility.sql'), 'utf8');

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
