import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { getExerciseEducationDefinition } from '../../shared/exercise-education.js';
import {
  getExerciseMediaDefinition,
  isExerciseMediaRenderable,
} from '../../shared/exercise-media.js';
import { isRetiredExerciseSlug, resolveExerciseLaterality } from '../../shared/exercises.js';
import { allExercises } from '../src/db/seeds/all-exercises.js';
import { workoutPresets } from '../src/db/seeds/workout-presets.js';

const catalogBySlug = new Map(allExercises.map((exercise) => [exercise.slug, exercise]));
const activeProgramSlugs = [
  ...new Set(
    workoutPresets
      .flatMap((preset) => preset.exercicios.map((exercise) => exercise.slug))
      .filter((slug) => !isRetiredExerciseSlug(slug)),
  ),
];

describe('catálogo educacional do programa', () => {
  it('possui definição completa para todo exercício ativo', () => {
    for (const slug of activeProgramSlugs) {
      const exercise = catalogBySlug.get(slug);
      const education = getExerciseEducationDefinition(slug);

      expect(exercise, `${slug}: ausente no catálogo canônico`).toBeTruthy();
      expect(education, `${slug}: sem conteúdo educacional`).toBeTruthy();
      expect(education?.nomePt.trim().length, `${slug}: sem nome em português`).toBeGreaterThan(2);
      expect(education?.summary.trim().length, `${slug}: resumo insuficiente`).toBeGreaterThan(12);
      expect(
        education?.steps.length,
        `${slug}: precisa ensinar posição, movimento e retorno`,
      ).toBeGreaterThanOrEqual(3);
      expect(education?.primaryMuscles.length, `${slug}: sem foco muscular`).toBeGreaterThan(0);
      expect(education?.breathing, `${slug}: sem orientação de respiração`).toBeTruthy();
      expect(education?.safety, `${slug}: sem fallback de segurança`).toBeTruthy();
    }
  });

  it('mantém o manifest central alinhado aos assets internos', () => {
    for (const slug of activeProgramSlugs) {
      const exercise = catalogBySlug.get(slug);
      const media = getExerciseMediaDefinition(slug);
      expect(exercise, `${slug}: ausente no catálogo`).toBeTruthy();
      expect(media, `${slug}: ausente no manifest de mídia`).toBeTruthy();
      expect(exercise?.media.gif).toBe(media?.fileName);
      if (!media) continue;

      const mediaPath = resolve(process.cwd(), '../client/public/media/exercises', media.fileName);
      if (media.format === 'procedural') {
        expect(existsSync(mediaPath), `${slug}: não deve depender do desenho procedural legado`).toBe(false);
        expect(media.status, `${slug}: falta uma imagem/GIF de substituição`).toBe('missing');
        expect(isExerciseMediaRenderable(media)).toBe(false);
      } else {
        expect(existsSync(mediaPath)).toBe(isExerciseMediaRenderable(media));
      }
    }
  });

  it('declara corretamente os exercícios unilaterais', () => {
    for (const slug of ['side-plank']) {
      expect(catalogBySlug.get(slug)?.laterality, `${slug}: lateralidade incorreta`).toBe(
        'per_side',
      );
    }
  });
});

describe('compatibilidade de metadados legados', () => {
  it.each([
    ['bicycle-crunch', 'alternating'],
    ['flutter-kicks', 'alternating'],
    ['heel-touches', 'alternating'],
    ['mountain-climbers', 'alternating'],
    ['scissor-kicks', 'alternating'],
    ['single-leg-glute-bridge', 'per_side'],
    ['spiderman-plank', 'alternating'],
    ['windshield-wipers', 'alternating'],
  ] as const)('normaliza %s mesmo quando a linha persistida é antiga', (slug, expected) => {
    expect(resolveExerciseLaterality(slug, 'none')).toBe(expected);
  });
});
