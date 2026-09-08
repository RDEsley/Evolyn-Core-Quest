import { describe, expect, it } from 'vitest';
import { ABDOMINAL_TRAINING_META } from '../../shared/abdominal-training-catalog.js';
import {
  EXERCISE_MEDIA_MANIFEST,
  getExerciseMediaDefinition,
  isExerciseMediaRenderable,
  resolveExerciseMediaPreload,
} from '../../shared/exercise-media.js';
import { RETIRED_EXERCISE_SLUGS } from '../../shared/exercises.js';

const activeSlugs = Object.keys(ABDOMINAL_TRAINING_META);

describe('manifest de mídia dos exercícios', () => {
  it('mapeia todo exercício ativo uma única vez', () => {
    const mappedSlugs = EXERCISE_MEDIA_MANIFEST.items.map((item) => item.slug);
    expect(new Set(mappedSlugs).size).toBe(mappedSlugs.length);
    expect(mappedSlugs.toSorted()).toEqual(activeSlugs.toSorted());
  });

  it('não exige mídia dos exercícios aposentados', () => {
    for (const slug of RETIRED_EXERCISE_SLUGS) {
      expect(getExerciseMediaDefinition(slug), `${slug}: aposentado entrou no manifest`).toBeNull();
    }
  });

  it('marca exatamente dez produções novas como ausentes', () => {
    const missing = EXERCISE_MEDIA_MANIFEST.items
      .filter((item) => item.status === 'missing')
      .map((item) => item.fileName)
      .toSorted();

    expect(missing).toEqual(
      [
        'cross-body-mountain-climbers.gif',
        'cross-crunch.gif',
        'frog-crunch.gif',
        'knee-tucks.gif',
        'plank-hip-dips.gif',
        'plank-knee-to-elbow.gif',
        'reverse-crunch-hip-lift.gif',
        'sprinter-sit-up.gif',
        'standing-cross-crunch.gif',
        'v-ups.gif',
      ].toSorted(),
    );
  });

  it('não tenta carregar mídia ausente e mantém fallback para histórico aposentado', () => {
    expect(isExerciseMediaRenderable(getExerciseMediaDefinition('knee-tucks'))).toBe(false);
    expect(isExerciseMediaRenderable(getExerciseMediaDefinition('dead-bug'))).toBe(false);
  });

  it('pré-carrega somente o exercício atual e o próximo', () => {
    expect(resolveExerciseMediaPreload('crunch', 'plank').map((item) => item.slug)).toEqual([
      'crunch',
      'plank',
    ]);
    expect(resolveExerciseMediaPreload('crunch', 'crunch').map((item) => item.slug)).toEqual([
      'crunch',
    ]);
    expect(resolveExerciseMediaPreload('knee-tucks', 'plank').map((item) => item.slug)).toEqual([
      'plank',
    ]);
  });

  it('não carrega animações com movimento reduzido', () => {
    expect(resolveExerciseMediaPreload('crunch', 'plank', true)).toEqual([]);
  });
});
