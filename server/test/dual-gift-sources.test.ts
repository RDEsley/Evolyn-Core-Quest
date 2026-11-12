import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = resolve(import.meta.dirname, '../..');

function readSrc(relativePath: string): string {
  return readFileSync(resolve(root, relativePath), 'utf8');
}

describe('dual gift sources (daily_goal vs nutrition_day)', () => {
  it('DailyGiftOverlay accepts nutrition_day and daily_goal claim paths', () => {
    const overlay = readSrc('client/src/components/effects/DailyGiftOverlay.tsx');
    const ui = readSrc('client/src/lib/daily-gift-ui.ts');
    expect(ui).toContain("requestGiftOpen");
    expect(ui).toContain("'nutrition_day'");
    expect(ui).toContain('NUTRITION_GIFT_CLAIMED_EVENT');
    expect(overlay).toContain("claimNutritionMealReward");
    expect(overlay).toContain("claimDailyGift");
    expect(overlay).toContain("nutrition_day");
    expect(overlay).toContain('FloatingRewardAmount');
    expect(overlay).toContain('rewardNumericAmount');
    const floating = readSrc('client/src/components/effects/FloatingRewardAmount.tsx');
    expect(floating).toMatch(/useCountUp|COUNT_MS/);
    expect(floating).toContain('reduceMotion');
  });


  it('NutritionMealProgress uses shared gift open + independent claimed event', () => {
    const progress = readSrc('client/src/features/nutrition/NutritionMealProgress.tsx');
    const service = readSrc('server/src/services/nutrition-meal-reward.ts');
    expect(progress).toContain("requestGiftOpen('nutrition_day')");
    expect(progress).toContain('NUTRITION_GIFT_CLAIMED_EVENT');
    expect(progress).toContain('XpBar');
    expect(progress).not.toContain('100 Folhas');
    expect(service).toContain('rollDailyGiftRewardPair');
    expect(service).toContain("rpc('claim_nutrition_meal_reward_atomic'");
    expect(service).toContain('nutrition_daily_meal_claims');
    expect(service).not.toContain('applyDailyGiftReward');
  });

  it('claim tables remain independent by source', () => {
    const daily = readSrc('server/src/services/daily-gift.ts');
    const nutrition = readSrc('server/src/services/nutrition-meal-reward.ts');
    expect(daily).toContain('daily_reward_claims');
    expect(nutrition).toContain('nutrition_daily_meal_claims');
    expect(nutrition).not.toContain('daily_reward_claims');
  });

  it('migration for nutrition gift payload exists locally', () => {
    const migration = readSrc(
      'supabase/migrations/20260914170000_nutrition_gift_reward_payload.sql',
    );
    expect(migration).toContain('reward_payload');
    expect(migration).toContain('nutrition_daily_meal_claims');
    expect(migration).toContain('claim_nutrition_meal_reward_atomic');
    expect(migration).toContain('evolyn_apply_economy_delta');
  });

  it('nutrition gift migration keeps legacy 3-arg RPC and adds 4-arg overload', () => {
    const migration = readSrc(
      'supabase/migrations/20260914170000_nutrition_gift_reward_payload.sql',
    );
    // Backward-compatible rollout: never drop the old signature here.
    expect(migration).not.toMatch(
      /drop\s+function\s+if\s+exists\s+public\.claim_nutrition_meal_reward_atomic\s*\(\s*uuid\s*,\s*date\s*,\s*jsonb\s*\)/i,
    );
    expect(migration).not.toMatch(
      /drop\s+function\s+public\.claim_nutrition_meal_reward_atomic\s*\(\s*uuid\s*,\s*date\s*,\s*jsonb\s*\)/i,
    );
    // New overload (p_user_id, p_day_key, p_reward, p_slots_snapshot) — 4 required args.
    expect(migration).toMatch(
      /create\s+or\s+replace\s+function\s+public\.claim_nutrition_meal_reward_atomic\s*\(\s*p_user_id\s+uuid\s*,\s*p_day_key\s+date\s*,\s*p_reward\s+jsonb\s*,\s*p_slots_snapshot\s+jsonb\s*\)/i,
    );
    expect(migration).not.toMatch(/p_slots_snapshot\s+jsonb\s+default/i);
    expect(migration).toMatch(
      /claim_nutrition_meal_reward_atomic\s*\(\s*uuid\s*,\s*date\s*,\s*jsonb\s*,\s*jsonb\s*\)/i,
    );
    expect(migration).toMatch(/future migration|fully deployed|deploy overlap/i);
  });

  it('nutrition claim service uses atomic RPC (not insert-then-apply)', () => {
    const service = readSrc('server/src/services/nutrition-meal-reward.ts');
    expect(service).toContain("rpc('claim_nutrition_meal_reward_atomic'");
    expect(service).toContain('p_reward');
    expect(service).not.toContain('applyDailyGiftReward');
    expect(service).toContain('rollDailyGiftRewardPair');
  });


  it('AbTraining wizard no longer sells or switches sound packs', () => {
    const wizard = readSrc('client/src/components/training/AbTrainingProfileWizard.tsx');
    expect(wizard).not.toContain('setSfxPack');
    expect(wizard).not.toContain('purchaseShopItem');
    expect(wizard).toContain('const TOTAL_STEPS = 4;');
  });
});
