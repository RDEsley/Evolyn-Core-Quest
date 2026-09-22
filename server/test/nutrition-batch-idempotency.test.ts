import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const migration = readFileSync(
  fileURLToPath(
    new URL('../../supabase/migrations/20260922130000_nutrition_log_batch_idempotency.sql', import.meta.url),
  ),
  'utf8',
);
const route = readFileSync(
  fileURLToPath(new URL('../src/routes/nutrition.ts', import.meta.url)),
  'utf8',
);

describe('nutrition batch idempotency contract', () => {
  it('uses a per-user key with a request hash and terminal response', () => {
    expect(migration).toContain('primary key (user_id, idempotency_key)');
    expect(migration).toContain('request_hash text not null');
    expect(migration).toContain("status text not null default 'pending'");
    expect(migration).toContain('response jsonb');
  });

  it('reserves before inserting and replays completed requests', () => {
    expect(route.indexOf('NutritionBatchIdempotency.reserve')).toBeGreaterThan(-1);
    expect(route.indexOf('NutritionBatchIdempotency.reserve')).toBeLessThan(
      route.indexOf('const logs = await FoodLogs.createBatch'),
    );
    expect(route).toContain("reservation.record.status === 'completed'");
    expect(route).toContain('NutritionBatchIdempotency.complete');
  });

  it('does not silently register unresolved imported food lines', () => {
    const component = readFileSync(
      fileURLToPath(new URL('../../client/src/features/nutrition/NutritionRecommendedPlan.tsx', import.meta.url)),
      'utf8',
    );
    expect(component).toContain('items.length !== resolved.length');
    expect(component).toContain('Resolva todos os alimentos antes de registrar a refeição.');
  });
});
