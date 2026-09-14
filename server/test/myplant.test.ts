import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  calculatePassiveLeaves,
  PLANT_WATER_DOSE_ML,
  resolvePlantStage,
} from '../../shared/myplant.js';

const migration = readFileSync(
  resolve(process.cwd(), '../supabase/migrations/20260914141228_myplant_vertical_slice.sql'),
  'utf8',
);
const visualManifest = readFileSync(
  resolve(process.cwd(), '../client/src/features/myplant/myplant-assets.ts'),
  'utf8',
);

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
  it('mapeia exatamente os oito bodies canônicos e mostra face somente em D5–D7', () => {
    for (let stage = 0; stage <= 7; stage += 1) {
      expect(visualManifest).toContain(`d${stage}: \`${'${ROOT}'}/plants/sprout-01/stage-d${stage}.png\``);
    }
    for (let stage = 0; stage <= 4; stage += 1) {
      expect(visualManifest).toMatch(new RegExp(`d${stage}: \\{[^\\n]+showFace: false`));
    }
    for (let stage = 5; stage <= 7; stage += 1) {
      expect(visualManifest).toMatch(new RegExp(`d${stage}: \\{[^\\n]+showFace: true`));
    }
  });

  it('lista as 13 músicas fornecidas em paths estáticos do MyPlant', () => {
    const matches = visualManifest.match(/\.mp3'/g) ?? [];
    expect(matches).toHaveLength(13);
    expect(visualManifest).toContain("`${ROOT}/music/${name}`");
  });
});
