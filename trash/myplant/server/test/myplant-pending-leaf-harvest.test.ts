import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = resolve(import.meta.dirname, '../..');
const read = (path: string) => readFileSync(resolve(root, path), 'utf8');
const migration = read('supabase/migrations/20260929173423_myplant_passive_leaf_rake.sql');
const service = read('server/src/services/myplant.ts');
const route = read('server/src/routes/plant.ts');

describe('MyPlant persistent passive leaves', () => {
  it('converts the old whole balance one-for-one and retains only fractional progress', () => {
    expect(migration).toContain('insert into public.plant_pending_leaves (user_id, user_plant_id, tone, created_at)');
    expect(migration).toContain('floor(w.accrued_leaves)::integer');
    expect(migration).toContain('accrued_leaves = accrued_leaves - floor(accrued_leaves)');
    expect(migration).toContain('accrued_golden_leaves = 0');
  });

  it('keeps the previous daily cap and 3x boost rate with a server-side 1% golden roll', () => {
    expect(migration).toContain("case when pg_catalog.random() < 0.01 then 'golden' else 'common' end");
    expect(migration).toContain('v_species.passive_cap_leaves - v_pending_total');
    expect(migration).toContain('v_boost_elapsed / 86400) * v_species.passive_leaves_per_day * 2');
    expect(migration).toContain("'golden_bonus_pp', 0");
  });

  it('claims only selected owned pending IDs, locks them, and stores an idempotent receipt', () => {
    expect(migration).toContain('primary key (user_id, idempotency_key)');
    expect(migration).toContain('plant_passive_harvest_executions');
    expect(migration).toContain('pg_advisory_xact_lock');
    expect(migration).toContain('where user_id = p_user_id and user_plant_id = v_plant.id and id = any(p_leaf_ids)');
    expect(migration).toContain('for update');
    expect(migration).toContain('delete from public.plant_pending_leaves');
    expect(migration).toContain('pending_leaf_unavailable');
    expect(migration).toContain("from public, anon, authenticated");
  });

  it('keeps one batch endpoint and rejects malformed, duplicate, or oversized selections', () => {
    expect(route).toContain("plantRouter.post('/passive/harvest'");
    expect(route).toContain('ids.length < 1 || ids.length > 100');
    expect(route).toContain('new Set(ids).size === ids.length');
    expect(service).toContain("target ? 'harvest_myplant_pending_leaves_v2_atomic' : 'harvest_myplant_pending_leaves_atomic'");
    expect(service).toContain('...activeRpcArgs(target)');
  });
});
