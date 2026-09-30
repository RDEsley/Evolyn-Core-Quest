import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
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

  it('separa mídia pronta da animação procedural retirada', () => {
    expect(EXERCISE_MEDIA_MANIFEST.items).toHaveLength(27);
    expect(EXERCISE_MEDIA_MANIFEST.items.filter((item) => item.status === 'ready')).toHaveLength(24);
    expect(EXERCISE_MEDIA_MANIFEST.items.filter((item) => item.status === 'missing').map((item) => item.slug)).toEqual([
      'heel-touches',
      'plank-jacks',
      'reverse-crunch-hip-lift',
    ]);
    expect(EXERCISE_MEDIA_MANIFEST.items.filter((item) => item.format === 'gif')).toHaveLength(20);
    expect(EXERCISE_MEDIA_MANIFEST.items.filter((item) => item.format === 'png')).toHaveLength(4);
    expect(EXERCISE_MEDIA_MANIFEST.items.filter((item) => item.format === 'procedural')).toHaveLength(3);
    expect(EXERCISE_MEDIA_MANIFEST.items.some((item) => item.slug === 'jackknife-sit-up')).toBe(false);
    expect(EXERCISE_MEDIA_MANIFEST.items.some((item) => item.slug === 'v-ups')).toBe(true);
    expect(EXERCISE_MEDIA_MANIFEST.provenance?.origin).toContain('Evolyn');
  });

  it('não tenta carregar mídia ausente e mantém fallback para histórico aposentado', () => {
    expect(isExerciseMediaRenderable(getExerciseMediaDefinition('knee-tucks'))).toBe(true);
    expect(isExerciseMediaRenderable(getExerciseMediaDefinition('dead-bug'))).toBe(false);
    for (const slug of ['heel-touches', 'plank-jacks', 'reverse-crunch-hip-lift']) {
      expect(isExerciseMediaRenderable(getExerciseMediaDefinition(slug))).toBe(false);
    }
  });

  it('pré-carrega GIFs e PNGs de holds isométricos', () => {
    expect(resolveExerciseMediaPreload('crunch', 'plank').map((item) => item.slug)).toEqual([
      'crunch',
      'plank',
    ]);
    expect(resolveExerciseMediaPreload('crunch', 'crunch').map((item) => item.slug)).toEqual(['crunch']);
    expect(resolveExerciseMediaPreload('knee-tucks', 'plank').map((item) => item.slug)).toEqual([
      'knee-tucks',
      'plank',
    ]);
    for (const slug of ['plank', 'hollow-hold', 'v-hold', 'side-plank']) {
      const media = getExerciseMediaDefinition(slug);
      expect(media?.format).toBe('png');
      expect(media?.movementType).toBe('isometric');
      expect(media?.fileName).toBe(`${slug}.png`);
    }
  });

  it('com movimento reduzido não pré-carrega GIF dinâmico, mas mantém hold PNG', () => {
    expect(resolveExerciseMediaPreload('crunch', 'plank', true).map((item) => item.slug)).toEqual(['plank']);
    expect(resolveExerciseMediaPreload('crunch', 'sit-up', true)).toEqual([]);
  });

  it('tem GIF/PNG nas demos prontas e não carrega animação procedural no runtime', () => {
    const css = readFileSync(resolve(import.meta.dirname, '../../client/src/styles/library.css'), 'utf8');
    for (const slug of activeSlugs) {
      const media = getExerciseMediaDefinition(slug);
      if (media?.status === 'missing') continue;
      expect(media?.format === 'gif' || media?.format === 'png', `${slug}: mídia pronta deve ser arquivo`).toBe(true);
    }
    expect(css).not.toContain('exercise-motion');
    expect(css).not.toContain('exercise-jackknife');
    expect(css).toContain('@media (prefers-reduced-motion: reduce)');
  });
});
