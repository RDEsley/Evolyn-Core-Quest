import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  calculatePassiveLeaves,
  formatPlantAgeLabel,
  isPlantDailyWaterComplete,
  plantWaterDisplayPercent,
  PLANT_WATER_DOSE_ML,
  resolveGardenTime,
  resolvePlantAgeDays,
  resolvePlantLevel,
  resolvePlantStage,
} from '../../shared/myplant.js';
import { deriveMyPlantReminder, reminderDeepLinkUrl } from '../../shared/reminders.js';
import { normalizePlantName } from '../src/services/myplant.js';

const migration = readFileSync(
  resolve(process.cwd(), '../supabase/migrations/20260914141228_myplant_vertical_slice.sql'),
  'utf8',
);
const visualManifest = readFileSync(
  resolve(process.cwd(), '../client/src/features/myplant/myplant-assets.ts'),
  'utf8',
);
const v4Migration = readFileSync(
  resolve(process.cwd(), '../supabase/migrations/20260914192945_myplant_v4_experience.sql'),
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
    [0, 1, 'Estágio 1'],
    [3, 1, 'Estágio 1'],
    [4, 2, 'Estágio 2'],
    [10, 2, 'Estágio 2'],
    [11, 3, 'Estágio 3'],
    [20, 3, 'Estágio 3'],
    [21, 4, 'Estágio 4'],
    [29, 4, 'Estágio 4'],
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
  it('mapeia os oito bodies canônicos e mostra face a partir de D3', () => {
    for (let stage = 0; stage <= 7; stage += 1) {
      expect(visualManifest).toContain(`d${stage}: \`${'${ROOT}'}/plants/sprout-01/stage-d${stage}.png\``);
    }
    for (let stage = 0; stage <= 2; stage += 1) {
      expect(visualManifest).toMatch(new RegExp(`d${stage}: \\{[^\\n]+showFace: false`));
    }
    for (let stage = 5; stage <= 7; stage += 1) {
      expect(visualManifest).toMatch(new RegExp(`d${stage}: \\{[^\\n]+showFace: true`));
    }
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
    expect(plantRoutes).toContain('claimMyPlantGrowthReward(req.userId!, day, idempotencyKey)');
    const claimStart = plantClient.indexOf('claimMyPlantGrowthReward');
    const claimEnd = plantClient.indexOf('export function waterMyPlant', claimStart);
    const claimClient = plantClient.slice(claimStart, claimEnd);
    expect(claimClient).not.toMatch(/leaves\s*:/);
    expect(claimClient).not.toMatch(/golden_leaves\s*:/);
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
