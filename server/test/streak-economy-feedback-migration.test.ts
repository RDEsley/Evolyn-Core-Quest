import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { COSMETICS } from '../../shared/cosmetics.js';
import { GIFT_CODE_BY_KEY } from '../src/data/gift-codes.js';

const migration = readFileSync(
  join(
    import.meta.dirname,
    '../../supabase/migrations/20260908164206_atomic_streak_and_shop_feedback.sql',
  ),
  'utf8',
);

describe('atomic streak and shop migration', () => {
  it('records whether the active day and source were newly inserted', () => {
    expect(migration).toContain('record_valid_daily_action_with_status');
    expect(migration).toContain("'created_day', v_created");
    expect(migration).toContain("'source_added', v_source_added");
    expect(migration).toContain('on conflict (user_id, day_key) do nothing');
  });

  it('serializes Frozen decisions and never applies a partial bridge', () => {
    const frozenFunction = migration.slice(
      migration.indexOf('apply_streak_freeze_protection_atomic'),
      migration.indexOf('create or replace function public.purchase_shop_item_atomic'),
    );
    expect(frozenFunction).toContain('for update');
    expect(frozenFunction).toContain("'status', 'insufficient'");
    expect(frozenFunction).toContain('cardinality(v_missing_dates) > v_inventory_count');
    expect(frozenFunction).toContain("'frozen_streak', 'energy_drink'");
  });

  it('validates and purchases shop items under the profile lock', () => {
    const purchaseFunction = migration.slice(
      migration.indexOf('purchase_shop_item_atomic'),
      migration.indexOf('-- Report only the portion'),
    );
    expect(purchaseFunction).toContain('for update');
    expect(purchaseFunction).toContain("'status', 'already_owned'");
    expect(purchaseFunction).toContain("message = 'insufficient_leaves'");
    expect(purchaseFunction).toContain("'balance_after', v_balance");
  });

  it('keeps the authoritative SQL shop catalog in parity with paid sounds', () => {
    const purchaseFunction = migration.slice(
      migration.indexOf('purchase_shop_item_atomic'),
      migration.indexOf('-- Report only the portion'),
    );
    const sqlPrices = new Map(
      [...purchaseFunction.matchAll(/when '([^']+)' then (\d+)/g)].map((match) => [
        match[1],
        Number(match[2]),
      ]),
    );
    const catalogPrices = new Map(
      COSMETICS.filter(
        (item) => item.kind === 'som' && item.unlock.tipo === 'moedas',
      ).map((item) => [item.id, item.unlock.preco_moedas ?? 0]),
    );
    expect(sqlPrices).toEqual(catalogPrices);
  });

  it('keeps public gift-code identifiers and grants in parity with the TS catalog', () => {
    const codeFunction = migration.slice(
      migration.indexOf('redeem_public_gift_code_atomic'),
      migration.indexOf('create or replace function public.recover_streak_atomic'),
    );
    expect(Object.keys(GIFT_CODE_BY_KEY).sort()).toEqual(['abdoria', 'discord', 'hexa2026']);
    expect(codeFunction).toContain("v_code not in ('abdoria', 'discord', 'hexa2026')");
    expect(codeFunction).toContain(`0, ${GIFT_CODE_BY_KEY.abdoria.abdoria}, 0, 0, null`);
    expect(codeFunction).toContain(
      `0, ${GIFT_CODE_BY_KEY.discord.abdoria}, ${GIFT_CODE_BY_KEY.discord.gems}, ${GIFT_CODE_BY_KEY.discord.frozen_streaks}, '${GIFT_CODE_BY_KEY.discord.desbloqueia[0]}'`,
    );
    expect(codeFunction).toContain(`0, 0, 0, 0, '${GIFT_CODE_BY_KEY.hexa2026.desbloqueia[0]}'`);
  });

  it('reports only routine bonus XP that fits under the daily cap', () => {
    expect(migration).toContain(
      'v_bonus := least(v_bonus, greatest(0, v_awarded - v_base))',
    );
    expect(migration).toContain("v_metrics := v_metrics - 'routine_bonus_xp'");
  });

  it('keeps all new RPCs private to the backend role', () => {
    for (const signature of [
      'record_valid_daily_action_with_status(uuid, text, timestamptz)',
      'apply_streak_freeze_protection_atomic(uuid, date)',
      'purchase_shop_item_atomic(uuid, text)',
      'redeem_public_gift_code_atomic(uuid, text)',
      'recover_streak_atomic(uuid, date)',
      'match_streak_record_atomic(uuid, date)',
    ]) {
      expect(migration).toContain(`revoke all on function public.${signature}`);
      expect(migration).toContain(`grant execute on function public.${signature} to service_role`);
    }
  });
});
