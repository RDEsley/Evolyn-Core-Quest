import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ADMIN_TEST_CODES } from '../src/services/admin-test-codes.js';
import { MAX_ACCOUNT_LEVEL, xpFloorForLevel, xpLevelFromTotal } from '../../shared/types/xp-level.js';

const root = resolve(import.meta.dirname, '../..');
const read = (path: string) => readFileSync(resolve(root, path), 'utf8');
const migration = read('supabase/migrations/20260913012908_admin_qa_test_codes.sql');

describe('admin-only QA test codes', () => {
  it('keeps the exact QA catalog and unified redeem entrypoint', () => {
    expect(ADMIN_TEST_CODES).toEqual([
      'levelup', 'streak', 'frozen', 'reset', 'evolucao', 'meta', 'missao', 'folhas', 'dourada',
    ]);
    expect(read('server/src/routes/shop.ts')).not.toContain('redeem-code');
    expect(read('server/src/services/shop.ts')).not.toContain('redeemGiftCode');
    expect(read('client/src/pages/SettingsPage.tsx')).not.toContain('GiftCodeSection');
    expect(read('client/src/pages/SettingsPage.tsx')).toContain('RedeemCodeSection');
    expect(read('server/src/routes/admin.ts')).toContain("adminRouter.post('/test-code'");
  });

  it('enforces admin ownership, idempotency, throttling and private RPCs', () => {
    const route = read('server/src/routes/admin.ts');
    expect(route).toContain("adminRouter.post('/test-code'");
    expect(route).toContain('redeemCode');
    expect(route).toContain('if (!requireAdmin(res)) return');
    expect(route).toContain("bucket: 'admin-test-code'");
    expect(route).not.toMatch(/target_user|user_id.*req\.body/);
    expect(migration).toContain("coalesce(v_profile.role, 'user') <> 'admin'");
    expect(migration).toContain('primary key (user_id, execution_id)');
    expect(migration).toContain("return v_existing || jsonb_build_object('replayed', true)");
    expect(migration).toContain('from public, anon, authenticated');
    expect(migration).toContain('to service_role');
  });

  it('uses the canonical next-level floor and respects level 250', () => {
    for (const level of [1, 9, 24, 49, 249]) {
      const target = xpFloorForLevel(level + 1);
      expect(xpLevelFromTotal(target)).toBe(level + 1);
      expect(target).toBeGreaterThan(xpFloorForLevel(level));
    }
    expect(xpLevelFromTotal(xpFloorForLevel(MAX_ACCOUNT_LEVEL) + 1_000_000)).toBe(250);
    expect(migration).toContain('admin_test_state_changed');
  });

  it('resets only current-day records and preserves permanent economy', () => {
    for (const table of [
      'activity_logs', 'active_days', 'daily_reward_claims', 'daily_workout_rewards',
      'nutrition_daily_meal_claims', 'food_logs', 'workout_history',
    ]) expect(migration).toContain(`delete from public.${table}`);
    expect(migration).toContain('period_key = p_today::text');
    expect(migration).not.toMatch(/delete from public\.level_reward_claims/);
    expect(migration).not.toMatch(/delete from public\.google_calendar/);
    expect(migration).not.toMatch(/set\s+gems\s*=\s*0/i);
  });

  it('keeps Frozen, evolution and mission previews outside permanent reward ledgers', () => {
    const frozen = migration.slice(migration.indexOf("p_code = 'frozen'"), migration.indexOf("p_code = 'folhas'"));
    expect(frozen).not.toContain('update public.profiles');
    expect(migration).toContain('evolution_preview_enabled');
    expect(migration).toContain('mission_preview_id');
    expect(read('server/src/services/level-rewards.ts')).toContain('claimPreviewRewards');
    expect(read('server/src/services/quests.ts')).toContain('consumeAdminMissionPreview');
  });
});
