import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  MEGA_PLANT_DROP_POOL,
  MEGA_PLANT_MAX_SLOTS,
  MEGA_PLANT_SLOT_CHANCES,
  resolveLevelReward,
  resolveMegaPlantReward,
} from '../src/data/level-reward-track.js';
import { isMegaPlantLevel } from '../../shared/progression/level-reward-types.js';

const validDropTypes = new Set(['leaves', 'golden_leaves', 'frozen_streak']);

describe('Mega Plant server-authoritative packs', () => {
  it('marks only positive multiples of five as Mega Plant levels', () => {
    expect([1, 4, 6, 9, 11, 249].some(isMegaPlantLevel)).toBe(false);
    expect([5, 10, 25, 50, 100, 250].every(isMegaPlantLevel)).toBe(true);
    expect(isMegaPlantLevel(0)).toBe(false);
  });

  it('keeps the weighted pool and optional slots centralized', () => {
    expect(MEGA_PLANT_MAX_SLOTS).toBe(5);
    expect(MEGA_PLANT_SLOT_CHANCES).toEqual([1, 1, 1, 0.55, 0.25]);
    expect(MEGA_PLANT_DROP_POOL.map(({ id, weight, rarity }) => ({ id, weight, rarity }))).toEqual([
      { id: 'leaves_common', weight: 58, rarity: 'common' },
      { id: 'leaves_uncommon', weight: 25, rarity: 'uncommon' },
      { id: 'golden_rare', weight: 12, rarity: 'rare' },
      { id: 'frozen_very_rare', weight: 5, rarity: 'very_rare' },
    ]);
  });

  it('resolves between three and five valid drops and aggregates grants', () => {
    const reward = resolveLevelReward(5)!;
    const sequence = [0, 0.1, 0, 0.7, 0, 0.9, 0.2, 0.95, 0.9];
    let cursor = 0;
    const resolved = resolveMegaPlantReward(reward, () => sequence[cursor++] ?? 0);

    expect(resolved.megaPlant?.resolved).toBe(true);
    expect(resolved.megaPlant?.drops).toHaveLength(4);
    expect(resolved.megaPlant?.drops.every((drop) => validDropTypes.has(drop.item.type))).toBe(true);
    expect(resolved.megaPlant?.drops.every((drop) => drop.slot >= 1 && drop.slot <= 5)).toBe(true);
    expect(
      resolved.items.every(
        (item) => item.type === 'cosmetic' || item.type === 'xp' || validDropTypes.has(item.type),
      ),
    ).toBe(true);
  });

  it('preserves fixed level economy when resolving Mega Plant', () => {
    const reward = resolveLevelReward(5)!;
    const baseEconomy = reward.items.filter((item) => item.type !== 'cosmetic');
    const resolved = resolveMegaPlantReward(reward, () => 0);
    for (const item of baseEconomy) {
      expect(resolved.items).toEqual(expect.arrayContaining([item]));
    }
  });

  it('never resolves a Mega payload for a normal level', () => {
    const reward = resolveLevelReward(6)!;
    expect(resolveMegaPlantReward(reward, () => 0)).toBe(reward);
    expect(reward.megaPlant).toBeUndefined();
  });

  it('survives the exact JSON serialization used by the RPC payload', () => {
    const resolved = resolveMegaPlantReward(resolveLevelReward(250)!, () => 0.9);
    const roundTrip = JSON.parse(JSON.stringify(resolved)) as typeof resolved;
    expect(roundTrip.megaPlant?.resolved).toBe(true);
    expect(roundTrip.megaPlant?.drops).toHaveLength(3);
    expect(roundTrip.megaPlant?.drops).toEqual(resolved.megaPlant?.drops);
  });

  it('relies on the existing atomic receipt and row lock for retry/concurrency safety', () => {
    const migration = readFileSync(
      new URL('../../supabase/migrations/20260907172044_level_reward_track_v1.sql', import.meta.url),
      'utf8',
    );
    expect(migration).toContain('primary key (user_id, level, track_version)');
    expect(migration).toContain('for update');
    expect(migration).toContain('on conflict (user_id, level, track_version) do nothing');
    expect(migration).toContain('reward_snapshot = v_effective_reward');
    expect(migration).toContain("'already_claimed'");
  });

  it('has a client reveal for every persisted drop without client-side RNG', () => {
    const page = readFileSync(new URL('../../client/src/pages/LevelPathPage.tsx', import.meta.url), 'utf8');
    expect(page).toContain('reward.megaPlant?.drops.map');
    expect(page).toContain('Drops recebidos no Mega Plant');
    expect(page).not.toMatch(/Math\.random|crypto\.getRandomValues/);
  });
});
