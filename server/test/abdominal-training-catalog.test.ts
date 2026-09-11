import { describe, expect, it } from 'vitest';
import {
  ABDOMINAL_TRAINING_META,
  countAbdominalTrainingFocusSessions,
  getAbdominalTrainingMeta,
  matchesAbdominalExerciseSearch,
} from '../../shared/abdominal-training-catalog.js';
import { resolveExerciseNomePt } from '../../shared/types/exercise-display.js';
import { allExercises } from '../src/db/seeds/all-exercises.js';
import { workoutPresets } from '../src/db/seeds/workout-presets.js';
import {
  filterEligibleAbdominalExercises,
  selectVariedAbdominalExercises,
} from '../src/services/abdominal-recommendation.js';
import type { ExerciseDocument } from '../src/repositories/exercise-repository.js';

const catalog = allExercises as unknown as ExerciseDocument[];

describe('catálogo abdominal 2.0', () => {
  it('publica somente movimentos abdominais bodyweight com metadado de recomendação', () => {
    expect(allExercises).toHaveLength(27);
    expect(allExercises.some((exercise) => exercise.slug === 'jackknife-sit-up')).toBe(false);
    expect(allExercises.some((exercise) => exercise.slug === 'v-ups')).toBe(true);
    expect(allExercises.length).toBe(Object.keys(ABDOMINAL_TRAINING_META).length);
    for (const exercise of allExercises) {
      expect(getAbdominalTrainingMeta(exercise.slug), `${exercise.slug}: sem taxonomia`).toBeTruthy();
      expect(exercise.grupos).toEqual(['abdomen']);
      expect(exercise.equipamento).toBeNull();
    }
  });

  it('mantém nomes portugueses pesquisáveis por aliases em ambos os idiomas', () => {
    const bicycle = allExercises.find((item) => item.slug === 'bicycle-crunch')!;
    expect(matchesAbdominalExerciseSearch(bicycle, 'abdominal bicicleta')).toBe(true);
    expect(matchesAbdominalExerciseSearch(bicycle, 'bicycle crunch')).toBe(true);
    expect(matchesAbdominalExerciseSearch(bicycle, 'elevação de pernas')).toBe(false);
  });

  it('preserva nome legível para slug aposentado no histórico', () => {
    expect(resolveExerciseNomePt({ slug: 'dead-bug' })).toBe('Inseto morto');
  });

  it('mantém lateralidade e modo coerentes nos movimentos alternados e de tempo', () => {
    expect(allExercises.find((item) => item.slug === 'side-plank')).toMatchObject({
      laterality: 'per_side',
      modo: 'tempo',
    });
    expect(allExercises.find((item) => item.slug === 'mountain-climbers')).toMatchObject({
      laterality: 'alternating',
      modo: 'tempo',
    });
    expect(allExercises.find((item) => item.slug === 'plank')).toMatchObject({
      modo: 'tempo',
    });
    for (const exercise of allExercises) {
      if (exercise.modo === 'tempo') {
        expect(exercise.tempo_seg_iniciante, exercise.slug).toBeGreaterThan(0);
        expect(exercise.repeticoes_iniciante, exercise.slug).toBe(0);
      } else {
        expect(exercise.repeticoes_iniciante, exercise.slug).toBeGreaterThan(0);
        expect(exercise.tempo_seg_iniciante, exercise.slug).toBe(0);
      }
    }
  });

  it('conta cada padrão uma vez por sessão e ignora movimentos históricos fora do programa', () => {
    expect(
      countAbdominalTrainingFocusSessions([
        [{ slug: 'crunch' }, { slug: 'sit-up' }, { slug: 'push-up' }],
        [{ slug: 'plank' }, { slug: 'mountain-climbers' }],
      ]),
    ).toEqual({
      flexao: 1,
      lower_emphasis: 0,
      obliquos: 0,
      estabilizacao: 1,
      dynamic_core: 1,
    });
  });
});

describe('presets abdominais 2.0', () => {
  it('oferece um preset por ciclo e nível, sempre com slugs ativos', () => {
    expect(workoutPresets).toHaveLength(21);
    const active = new Set(allExercises.map((item) => item.slug));
    for (const preset of workoutPresets) {
      expect(preset.recomendado).toBe(true);
      expect(preset.exercicios.length).toBeGreaterThanOrEqual(4);
      expect(preset.exercicios.every((item) => active.has(item.slug))).toBe(true);
      expect(preset.exercicios.some((item) => item.slug === 'jackknife-sit-up')).toBe(false);
    }
  });

  it('não entrega exercício acima da dificuldade de um preset iniciante', () => {
    for (const preset of workoutPresets.filter((item) => item.nivel === 'iniciante')) {
      for (const item of preset.exercicios) {
        const exercise = allExercises.find((candidate) => candidate.slug === item.slug)!;
        expect(exercise.nivel, `${preset.nome}: ${item.slug}`).toBeLessThanOrEqual(2);
        expect(getAbdominalTrainingMeta(item.slug)?.minimumLevel).toBe('iniciante');
      }
    }
  });
});

describe('seleção recomendada', () => {
  it('filtra dificuldade e restrições antes de montar a fila', () => {
    const eligible = filterEligibleAbdominalExercises(catalog, {
      level: 'iniciante',
      restrictions: ['pescoco', 'punhos'],
    });
    expect(eligible.every((item) => item.nivel <= 2)).toBe(true);
    expect(eligible.every((item) => !item.contraindicacoes.includes('pescoco'))).toBe(true);
    expect(eligible.every((item) => !item.contraindicacoes.includes('punhos'))).toBe(true);
    expect(
      filterEligibleAbdominalExercises(catalog, {
        level: 'intermediario',
        restrictions: ['quadril'],
      }).some((item) => item.slug === 'leg-raises'),
    ).toBe(false);
  });

  it('varia a sequência e reduz exercícios usados recentemente', () => {
    const base = selectVariedAbdominalExercises(catalog, {
      target: 6,
      seed: 'dia-1',
    });
    const recent = new Map(base.map((item) => [item.slug, 6]));
    const next = selectVariedAbdominalExercises(catalog, {
      target: 6,
      seed: 'dia-2',
      recentUsage: recent,
    });
    expect(next.map((item) => item.slug)).not.toEqual(base.map((item) => item.slug));
    expect(next.filter((item) => recent.has(item.slug)).length).toBeLessThan(3);
    expect(new Set(next.map((item) => getAbdominalTrainingMeta(item.slug)?.focus)).size).toBeGreaterThanOrEqual(4);
  });
});
