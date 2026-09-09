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

  it('entrega mídia própria pronta para todos os 28 exercícios ativos', () => {
    expect(EXERCISE_MEDIA_MANIFEST.items).toHaveLength(28);
    expect(EXERCISE_MEDIA_MANIFEST.items.every((item) => item.status === 'ready')).toBe(true);
    expect(EXERCISE_MEDIA_MANIFEST.items.every((item) => item.format === 'procedural')).toBe(true);
    expect(EXERCISE_MEDIA_MANIFEST.provenance?.origin).toContain('Evolyn');
  });

  it('não tenta carregar mídia ausente e mantém fallback para histórico aposentado', () => {
    expect(isExerciseMediaRenderable(getExerciseMediaDefinition('knee-tucks'))).toBe(true);
    expect(isExerciseMediaRenderable(getExerciseMediaDefinition('dead-bug'))).toBe(false);
  });

  it('pré-carrega somente o exercício atual e o próximo', () => {
    expect(resolveExerciseMediaPreload('crunch', 'plank')).toEqual([]);
    expect(resolveExerciseMediaPreload('crunch', 'crunch')).toEqual([]);
    expect(resolveExerciseMediaPreload('knee-tucks', 'plank')).toEqual([]);
  });

  it('não carrega animações com movimento reduzido', () => {
    expect(resolveExerciseMediaPreload('crunch', 'plank', true)).toEqual([]);
  });
});
