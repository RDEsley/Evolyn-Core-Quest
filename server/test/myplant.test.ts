import { describe, expect, it, vi } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  calculatePassiveLeaves,
  formatPlantAgeLabel,
  isPlantDailyWaterComplete,
  normalizePlantPhrases,
  plantWaterDisplayPercent,
  PLANT_WATER_DOSE_ML,
  resolveGardenTime,
  resolvePlantAgeDays,
  resolvePlantLevel,
  resolvePlantStage,
} from '../../shared/myplant.js';
import { deriveMyPlantReminder, reminderDeepLinkUrl } from '../../shared/reminders.js';
import { activateMyPlantBoost, getMyPlantHome, normalizePlantName, normalizePlantProduction } from '../src/services/myplant.js';

const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock('../src/db.js', () => ({
  getSupabase: () => ({
    rpc,
    from: (table: string) => {
      const result = {
        data: table === 'user_plants' ? { display_name: 'QA Tree', plant_species: { name: 'Broto Evolyn', passive_leaves_per_day: '100.000000' } } : table === 'user_plant_settings' ? {} : [],
        error: null,
        count: 0,
      };
      const query = {
        select: () => query,
        eq: () => query,
        order: () => query,
        maybeSingle: () => Promise.resolve(result),
        then: (resolve: (value: typeof result) => unknown) => Promise.resolve(result).then(resolve),
      };
      return query;
    },
  }),
}));

const migration = readFileSync(
  resolve(process.cwd(), '../supabase/migrations/20260914141228_myplant_vertical_slice.sql'),
  'utf8',
);
const visualManifest = readFileSync(
  resolve(process.cwd(), '../client/src/features/myplant/myplant-assets.ts'),
  'utf8',
);
const treeGrowthModel = readFileSync(
  resolve(process.cwd(), '../client/src/features/myplant/tree3d/tree-growth-model.ts'),
  'utf8',
);
const treeGenerator = readFileSync(
  resolve(process.cwd(), '../client/src/features/myplant/tree3d/tree-generator.ts'),
  'utf8',
);
const voxelTree = readFileSync(
  resolve(process.cwd(), '../client/src/features/myplant/tree3d/EvolynVoxelTree.tsx'),
  'utf8',
);
const myPlantScene = readFileSync(
  resolve(process.cwd(), '../client/src/features/myplant/MyPlantScene.tsx'),
  'utf8',
);
const v4Migration = readFileSync(
  resolve(process.cwd(), '../supabase/migrations/20260914192945_myplant_v4_experience.sql'),
  'utf8',
);
const customizationMigration = readFileSync(
  resolve(process.cwd(), '../supabase/migrations/20260928232228_myplant_v4_personalization.sql'),
  'utf8',
);
const giftsMigration = readFileSync(
  resolve(process.cwd(), '../supabase/migrations/20260929182656_myplant_persistent_gifts.sql'),
  'utf8',
);
const plantRoutes = readFileSync(resolve(process.cwd(), 'src/routes/plant.ts'), 'utf8');
const plantClient = readFileSync(resolve(process.cwd(), '../client/src/lib/api/plant.ts'), 'utf8');

describe('MyPlant stage resolver', () => {
  it.each([
    [0, 'd0'], [1, 'd1'], [2, 'd2'], [3, 'd3'], [4, 'd4'], [9, 'd4'],
    [10, 'd5'], [19, 'd5'], [20, 'd6'], [29, 'd6'], [30, 'd7'], [80, 'd7'],
  ] as const)('resolve growth_day %s as %s', (day, expected) => {
    expect(resolvePlantStage(day)).toBe(expected);
  });

  it('normaliza entradas inválidas sem produzir estágio impossível', () => {
    expect(resolvePlantStage(Number.NaN)).toBe('d0');
    expect(resolvePlantStage(-3)).toBe('d0');
  });
});

describe('MyPlant conceptual levels', () => {
  it.each([
    [0, 1, 'Nível 1'],
    [3, 1, 'Nível 1'],
    [4, 2, 'Nível 2'],
    [10, 2, 'Nível 2'],
    [11, 3, 'Nível 3'],
    [20, 3, 'Nível 3'],
    [21, 4, 'Nível 4'],
    [29, 4, 'Nível 4'],
    [30, 5, 'Fase Adulta'],
  ] as const)(
    'maps growth day %s to level %s (%s)',
    (day, level, label) => {
      const resolved = resolvePlantLevel(day);
      expect(resolved.level).toBe(level);
      expect(resolved.label).toBe(label);
    },
  );
});

describe('MyPlant chronological age', () => {
  it('conta o dia do plantio como 1 dia de vida (calendário SP)', () => {
    const planted = '2026-09-18T15:00:00.000Z';
    const sameCivilDay = new Date('2026-09-18T20:00:00.000Z');
    expect(resolvePlantAgeDays(planted, sameCivilDay)).toBe(1);
    expect(formatPlantAgeLabel(1)).toBe('1 dia de vida');
  });

  it('avança para 2 no dia civil seguinte em America/Sao_Paulo', () => {
    const planted = '2026-09-18T15:00:00.000Z'; // 18/09 12:00 SP
    const nextSpDay = new Date('2026-09-19T15:00:00.000Z'); // 19/09 12:00 SP
    expect(resolvePlantAgeDays(planted, nextSpDay)).toBe(2);
    expect(formatPlantAgeLabel(2)).toBe('2 dias de vida');
  });
});

describe('MyPlant garden clock', () => {
  it.each([
    ['2026-09-14T08:00:00Z', 'morning'],
    ['2026-09-14T15:00:00Z', 'day'],
    ['2026-09-14T20:30:00Z', 'sunset'],
    ['2026-09-15T02:00:00Z', 'night'],
  ] as const)('resolves %s in Sao Paulo as %s', (iso, expected) => {
    expect(resolveGardenTime(new Date(iso))).toBe(expected);
  });
});

describe('MyPlant passive economy', () => {
  it('gera linearmente e respeita o teto de 100 Folhas', () => {
    expect(calculatePassiveLeaves(0, 43_200)).toBe(50);
    expect(calculatePassiveLeaves(50, 86_400)).toBe(100);
    expect(calculatePassiveLeaves(100, 500_000)).toBe(100);
  });
});

describe('MyPlant boost snapshot contract', () => {
  it.each([2, 3])('keeps the server-confirmed active multiplier %sx in Home', async (multiplier) => {
    rpc.mockResolvedValueOnce({ data: {
      plant_id: 'qa-plant', species: 'sprout_01', pot: 'default', growth_day: 0, total_water_ml: 0,
      planted_at: '2026-10-01T12:00:00Z', today: { water_ml: 0, goal_ml: 2000, percent: 0 },
      passive: { accrued_leaves: 0, cap: 100 },
      boost: { active: true, multiplier, boost_until: '2026-10-01T12:15:00Z', free_used_today: true, rewarded_ads_remaining: 3 },
    }, error: null });
    const home = await getMyPlantHome('qa-user');
    expect(home.production).toEqual({ species_name: 'Broto Evolyn', base_leaves_per_day: 100 });
    expect(home.boost.multiplier).toBe(multiplier);
    expect(home.boost.active).toBe(true);
    expect(home.boost.rewarded_ads_remaining).toBe(3);
  });

  it('forwards the action and idempotency key without overriding the confirmed multiplier', async () => {
    const result = { status: 'activated', active: true, multiplier: 2, boost_until: '2026-10-01T12:15:00Z' };
    rpc.mockResolvedValueOnce({ data: result, error: null });
    expect(await activateMyPlantBoost('qa-user', 'free', 'qa-execution')).toEqual(result);
    expect(rpc).toHaveBeenLastCalledWith('activate_myplant_boost_atomic', {
      p_user_id: 'qa-user', p_action: 'free', p_idempotency_key: 'qa-execution',
    });
  });
});

describe('MyPlant species production metadata', () => {
  it('uses catalog rates for future species, including zero production', () => {
    expect(normalizePlantProduction({ name: '  Future tree  ', passive_leaves_per_day: '172800' }))
      .toEqual({ species_name: 'Future tree', base_leaves_per_day: 172800 });
    expect(normalizePlantProduction({ name: 'Dormant', passive_leaves_per_day: 0 }))
      .toEqual({ species_name: 'Dormant', base_leaves_per_day: 0 });
  });
  it.each([null, undefined, {}, { name: 'Tree' }, { name: 'Tree', passive_leaves_per_day: null },
    { name: 'Tree', passive_leaves_per_day: '' }, { name: 'Tree', passive_leaves_per_day: -1 },
    { name: 'Tree', passive_leaves_per_day: 'invalid' }, { name: '', passive_leaves_per_day: 100 }])('does not invent a rate for invalid metadata %j', (raw) => {
    expect(normalizePlantProduction(raw)).toBeUndefined();
  });
});

describe('MyPlant migration invariants', () => {
  it('mantém uma planta equipada e uma linha diária por planta/dia', () => {
    expect(migration).toContain('user_plants_one_equipped_idx');
    expect(migration).toContain('primary key (user_plant_id, day_key)');
    expect(migration).toContain('pg_advisory_xact_lock');
  });

  it('aceita somente a dose canônica e limita o crescimento a uma vez ao dia', () => {
    expect(PLANT_WATER_DOSE_ML).toBe(250);
    expect(migration).toContain('check (amount_ml = 250)');
    expect(migration).toContain('not v_daily.growth_awarded');
    expect(migration).toContain('v_plant.growth_day < 30');
  });

  it('protege retries de rega e claims passivos', () => {
    expect(migration).toContain('unique (user_id, idempotency_key)');
    expect(migration).toContain('primary key (user_id, idempotency_key)');
    expect(migration).toContain("'already_applied'");
    expect(migration).toContain("'already_claimed'");
  });

  it('mantém todas as tabelas e RPCs fora do acesso direto do client', () => {
    expect(migration).toContain('from public, anon, authenticated');
    expect(migration).toContain('to service_role');
    expect(migration).toContain('security invoker');
  });
});

describe('MyPlant visual contract', () => {
  it('uses a lazy 3D tree with deterministic gameplay growth from day zero to 30', () => {
    expect(treeGrowthModel).toContain('MAX_PLANT_GROWTH_DAY = 30');
    expect(treeGrowthModel).toContain('Math.min(MAX_PLANT_GROWTH_DAY, sourceDay)');
    expect(treeGrowthModel).toContain('const TREE_HEIGHT_MILESTONES = [');
    expect(treeGrowthModel).toContain('[0, 0.78]');
    expect(treeGrowthModel).toContain('[30, MAX_TREE_HEIGHT]');
    expect(treeGenerator).toContain('seededRandom');
    expect(treeGenerator).toContain('unlockDay');
    expect(voxelTree).toContain('generatePlantTree');
    expect(voxelTree).toContain('useMemo');
    expect(myPlantScene).toContain("lazyWithRecovery<MyPlantWorldProps>('MyPlantWorld'");
    expect(myPlantScene).toContain("import('./tree3d/MyPlantWorld')");
    expect(existsSync(resolve(process.cwd(), '../client/src/features/myplant/plant-tree/EvolynPlantTree.tsx'))).toBe(false);
  });

  it('mantém a playlist histórica do MyPlant íntegra e explícita', () => {
    const matches = visualManifest.match(/\.mp3'/g) ?? [];
    expect(matches).toHaveLength(13);
    expect(visualManifest).toContain('MYPLANT_MUSIC_FILENAMES');
    expect(visualManifest).toContain('the-mountain-love.mp3');
  });
});

describe('MyPlant V4 rewards and settings', () => {
  it('defines all 30 currency-only rewards without unlock catalog fields', () => {
    const values = v4Migration.match(/\(\d+, \d+, \d+\)/g) ?? [];
    expect(values).toHaveLength(30);
    expect(v4Migration).not.toMatch(/species_unlock|pot_unlock|skin_unlock|rarity|price/);
    expect(v4Migration).toContain('(30, 120, 2)');
  });

  it('guards reward claim by progress and two independent uniqueness constraints', () => {
    expect(v4Migration).toContain('p_reward_day > v_plant.growth_day');
    expect(v4Migration).toContain('unique (user_id, idempotency_key)');
    expect(v4Migration).toContain('unique (user_plant_id, reward_day)');
    expect(v4Migration).toContain('pg_advisory_xact_lock');
    expect(v4Migration).toContain("'already_claimed'");
  });

  it('keeps day 30 active without advancing past the cap', () => {
    expect(v4Migration).toContain('v_daily.growth_awarded := true');
    expect(v4Migration).toContain('if v_plant.growth_day < 30 then');
    expect(v4Migration).toContain('v_plant.growth_day := v_plant.growth_day + 1');
  });

  it('keeps tables and the claim RPC service-role only', () => {
    expect(v4Migration).toContain('enable row level security');
    expect(v4Migration).toContain('from public, anon, authenticated');
    expect(v4Migration).toContain('to service_role');
  });

  it('keeps ownership server-side and never accepts reward amounts from the client', () => {
    expect(plantRoutes).toContain('plantRouter.use(requireAuth)');
    expect(plantRoutes).toContain('claimMyPlantGrowthReward(req.userId!, day, idempotencyKey, plantId)');
    const claimStart = plantClient.indexOf('claimMyPlantGrowthReward');
    const claimEnd = plantClient.indexOf('export function waterMyPlant', claimStart);
    const claimClient = plantClient.slice(claimStart, claimEnd);
    expect(claimClient).not.toMatch(/leaves\s*:/);
    expect(claimClient).not.toMatch(/golden_leaves\s*:/);
  });
});

describe('MyPlant persistent gifts', () => {
  it('keeps milestone gifts as unpaid entitlements and leaves historical paid claims intact', () => {
    expect(giftsMigration).toContain("'gift_pending'");
    expect(giftsMigration).toContain("case when p_reward_day = 30 then 'mega' else 'evolution' end");
    expect(giftsMigration).toContain("'golden_leaves', v_reward.golden_leaves");
    expect(giftsMigration).not.toContain('create or replace function public.claim_myplant_growth_reward_atomic');
    expect(giftsMigration).toContain('unique (user_plant_id, source_kind, source_key)');
  });

  it('draws watering gifts server-side only after the idempotent water replay check', () => {
    expect(giftsMigration).toContain("values ('watering', 100, 10, 30)");
    const duplicateCheck = giftsMigration.indexOf('from public.plant_water_logs');
    const giftRoll = giftsMigration.indexOf('pg_catalog.random() * 10000');
    expect(duplicateCheck).toBeGreaterThan(-1);
    expect(giftRoll).toBeGreaterThan(duplicateCheck);
    expect(giftsMigration).toContain("'gift_created', v_gift_created");
  });

  it('credits only through the shared economy RPC and makes claims idempotent', () => {
    expect(giftsMigration).toContain('public.evolyn_apply_economy_delta(');
    expect(giftsMigration).toContain('unique (user_id, create_idempotency_key)');
    expect(giftsMigration).toContain('plant_gifts_claim_idempotency_idx');
    expect(giftsMigration).toContain("'already_claimed'");
    expect(giftsMigration).toContain('enable row level security');
    expect(giftsMigration).toContain('from public, anon, authenticated');
    expect(giftsMigration).toContain('to service_role');
  });

  it('routes owner-scoped gift claims through authenticated API without accepting amounts', () => {
    expect(plantRoutes).toContain('plantRouter.use(requireAuth)');
    expect(plantRoutes).toContain("plantRouter.post('/gifts/:id/claim'");
    expect(plantRoutes).toContain('claimMyPlantGift(req.userId!, giftId, idempotencyKey)');
    expect(plantClient).toContain('export function claimMyPlantGift');
    const start = plantClient.indexOf('export function claimMyPlantGift');
    const end = plantClient.indexOf('export function waterMyPlant', start);
    expect(plantClient.slice(start, end)).not.toMatch(/leaves\s*:/);
    expect(plantClient.slice(start, end)).not.toMatch(/golden_leaves\s*:/);
  });
});

describe('MyPlant naming', () => {
  it('normalizes valid names without changing accents', () => {
    expect(normalizePlantName('  Lírio   Verde  ')).toBe('Lírio Verde');
  });

  it.each(['', 'A', 'nome com <tag>', 'x'.repeat(25)])('rejects invalid name %s', (name) => {
    expect(() => normalizePlantName(name)).toThrow();
  });
});

describe('MyPlant customization', () => {
  it('normalizes, deduplicates and limits user phrases safely', () => {
    expect(normalizePlantPhrases(['  Vamos   crescer 🌱 ', 'vamos crescer 🌱', 'Mais água?']))
      .toEqual(['Vamos crescer 🌱', 'Mais água?']);
    expect(() => normalizePlantPhrases(Array.from({ length: 16 }, (_, index) => `Fala válida ${index}`))).toThrow();
    expect(() => normalizePlantPhrases(['x'.repeat(57)])).toThrow();
    expect(() => normalizePlantPhrases(['<script>']))
      .not.toThrow(); // Rendered as text, never interpreted as HTML.
  });

  it('adds only server-owned visual preferences and bounded phrase storage', () => {
    expect(customizationMigration).toContain("tree_skin_id text not null default 'myplant_tree_classic'");
    expect(customizationMigration).toContain("ground_skin_id text not null default 'myplant_ground_meadow'");
    expect(customizationMigration).toContain("leaf_skin_id text not null default 'myplant_leaves_verdant'");
    expect(customizationMigration).toContain("custom_phrases jsonb not null default '[]'::jsonb");
    expect(customizationMigration).toContain('jsonb_array_length(custom_phrases) <= 5');
    expect(customizationMigration).not.toMatch(/\b(drop|truncate|delete from)\b/i);
  });
});

describe('MyPlant reminders', () => {
  const settings = {
    reminders_enabled: true,
    reminder_start: '08:00',
    reminder_end: '20:00',
    reminder_interval_minutes: 180,
    cup_size_ml: 250,
    daily_water_goal_ml: 2_000,
    water_goal_mode: 'standard',
  } as const;
  const today = { day_key: '2026-09-14', water_ml: 500, goal_ml: 2_000, percent: 0.25, growth_awarded: false };

  it('uses the canonical scheduler and MyPlant deep link while care is pending', () => {
    const [reminder] = deriveMyPlantReminder(settings, today, '2026-09-14T12:00:00Z');
    expect(reminder?.schedule).toEqual({ kind: 'recurring', times: ['08:00', '11:00', '14:00', '17:00', '20:00'], weekdays: [0, 1, 2, 3, 4, 5, 6] });
    expect(reminderDeepLinkUrl(reminder!.id)).toBe('/myplant');
  });

  it('suppresses reminders only after the daily water goal is complete or opt-out', () => {
    expect(deriveMyPlantReminder({ ...settings, reminders_enabled: false }, today)).toEqual([]);
    expect(deriveMyPlantReminder(settings, { ...today, percent: 0.86, growth_awarded: true })).toHaveLength(1);
    expect(deriveMyPlantReminder(settings, { ...today, percent: 0.8, growth_awarded: true })).toHaveLength(1);
    expect(deriveMyPlantReminder(settings, { ...today, percent: 1, water_ml: 2_000 })).toEqual([]);
    expect(deriveMyPlantReminder(settings, { ...today, water_ml: 2_000, goal_ml: 2_000, percent: 0.99 })).toEqual([]);
  });
});

describe('MyPlant daily water completion UX', () => {
  it('keeps watering available after growth_awarded until the real goal hits 100%', () => {
    const mid = { day_key: '2026-09-14', water_ml: 3_000, goal_ml: 3_500, percent: 0.86, growth_awarded: true };
    expect(isPlantDailyWaterComplete(mid)).toBe(false);
    expect(plantWaterDisplayPercent(mid)).toBe(86);

    const doneByPercent = { ...mid, water_ml: 3_500, percent: 1 };
    expect(isPlantDailyWaterComplete(doneByPercent)).toBe(true);
    expect(plantWaterDisplayPercent(doneByPercent)).toBe(100);

    const overshoot = { ...mid, water_ml: 3_750, percent: 1.07 };
    expect(isPlantDailyWaterComplete(overshoot)).toBe(true);
    expect(plantWaterDisplayPercent(overshoot)).toBe(100);
  });

  it('recalculates display percent when the daily goal changes', () => {
    const base = { day_key: '2026-09-14', water_ml: 2_750, goal_ml: 3_500, percent: 0.79, growth_awarded: false };
    expect(plantWaterDisplayPercent(base)).toBe(79);
    expect(plantWaterDisplayPercent({ ...base, goal_ml: 2_500 })).toBe(100);
    expect(plantWaterDisplayPercent({ ...base, goal_ml: 4_000 })).toBe(69);
  });
});
