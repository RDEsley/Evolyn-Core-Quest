import { describe, expect, it } from 'vitest';
import {
  AB_CUSTOM_EXERCISE_MAX,
  AB_CUSTOM_EXERCISE_MIN,
  AB_CUSTOM_REPS_MAX,
  AB_CUSTOM_REST_MAX,
  AB_CUSTOM_REST_MIN,
  AB_CUSTOM_SERIES_MAX,
  createDefaultAbTrainingProfile,
  doseForAbProfile,
  exerciseCountForProfile,
  isAllCustomControlsMaxIntensity,
  resolveCustomControlIntensity,
} from '../../shared/ab-training-profile.js';
import { sanitizeAbTrainingProfileV2 } from '../src/utils/ab-training-profile.js';
import { isEligibleAbdominalExercise } from '../../shared/abdominal-training-catalog.js';

describe('perfil abdominal V2', () => {
  it('deixa o volume controlar a quantidade e a intensidade controlar a dose', () => {
    const moderate = createDefaultAbTrainingProfile('2026-08-29T12:00:00.000Z');
    const evolyn = { ...moderate, intensity: 'evolyn' as const, volume: 'completo' as const };
    expect(exerciseCountForProfile(moderate)).toBe(5);
    expect(exerciseCountForProfile(evolyn)).toBe(6);
    expect(doseForAbProfile(evolyn, 'reps', 12)).toBe(15);
    expect(doseForAbProfile(evolyn, 'tempo', 30)).toBe(35);
    expect(doseForAbProfile(evolyn, 'tempo', 9999)).toBe(600);
    expect(doseForAbProfile(moderate, 'reps', 12)).toBe(12);
  });

  it('normaliza a agenda, descarta equipamento legado e rejeita versões inválidas', () => {
    const profile = sanitizeAbTrainingProfileV2({
      version: 2,
      intensity: 'leve',
      volume: 'curto',
      training_days: [5, 1, 1],
      rest_seconds: 44,
      equipment: { ab_wheel: true, unknown: true },
    });
    expect(profile?.training_days).toEqual([1, 5]);
    expect(profile?.experience).toBe('iniciante');
    expect(profile?.rest_seconds).toBe(45);
    expect(profile?.training_reminder).toEqual({ enabled: false, time: '19:00' });
    expect(profile).not.toHaveProperty('equipment');
    expect(sanitizeAbTrainingProfileV2({ version: 1 })).toBeNull();
  });

  it('preserva lembrete válido e normaliza horário inválido sem ativá-lo', () => {
    const enabled = sanitizeAbTrainingProfileV2({
      version: 2,
      intensity: 'moderado',
      volume: 'equilibrado',
      training_days: [1, 3, 5],
      training_reminder: { enabled: true, time: '18:45' },
    });
    expect(enabled?.training_reminder).toEqual({ enabled: true, time: '18:45' });

    const invalid = sanitizeAbTrainingProfileV2({
      version: 2,
      intensity: 'moderado',
      volume: 'equilibrado',
      training_days: [1, 3, 5],
      training_reminder: { enabled: true, time: '99:00' },
    });
    expect(invalid?.training_reminder).toEqual({ enabled: false, time: '19:00' });
  });

  it('respeita configuração personalizada na quantidade, séries e dose', () => {
    const custom = sanitizeAbTrainingProfileV2({
      version: 2,
      intensity: 'leve',
      volume: 'curto',
      training_days: [1, 3],
      rest_seconds: 30,
      mode: 'custom',
      custom: { exercise_count: 9, effort: 'intenso', series: 4, target_reps: 15, rest_seconds: 20 },
    });
    expect(custom?.mode).toBe('custom');
    expect(exerciseCountForProfile(custom!)).toBe(9);
    expect(doseForAbProfile(custom!, 'reps', 12)).toBe(15);
    expect(doseForAbProfile(custom!, 'tempo', 30)).toBeGreaterThanOrEqual(30);
  });

  it('aceita custom legado só com exercise_count e effort', () => {
    const custom = sanitizeAbTrainingProfileV2({
      version: 2,
      intensity: 'leve',
      volume: 'curto',
      training_days: [1, 3],
      rest_seconds: 30,
      mode: 'custom',
      custom: { exercise_count: 8, effort: 'moderado' },
    });
    expect(custom?.custom?.series).toBe(3);
    expect(custom?.custom?.target_reps).toBe(12);
    expect(doseForAbProfile(custom!, 'reps', 12)).toBe(12);
  });

  it('perfis V2 antigos sem mode continuam preset', () => {
    const profile = sanitizeAbTrainingProfileV2({
      version: 2,
      intensity: 'moderado',
      volume: 'equilibrado',
      training_days: [1, 3, 5],
    });
    expect(profile?.mode).toBe('preset');
    expect(profile?.custom).toBeNull();
    expect(exerciseCountForProfile(profile!)).toBe(5);
  });

  it('rejeita dias fracionados ou descanso nÃ£o finito', () => {
    expect(
      sanitizeAbTrainingProfileV2({
        version: 2,
        intensity: 'moderado',
        volume: 'equilibrado',
        training_days: [1.5, 3],
      }),
    ).toBeNull();
    expect(
      sanitizeAbTrainingProfileV2({
        version: 2,
        intensity: 'moderado',
        volume: 'equilibrado',
        training_days: [1, 3],
        rest_seconds: 'invalid',
      }),
    ).toBeNull();
  });

  it('separa experiência física da intensidade e filtra exercícios incompatíveis', () => {
    const profile = sanitizeAbTrainingProfileV2({
      version: 2,
      intensity: 'evolyn',
      experience: 'iniciante',
      volume: 'equilibrado',
      training_days: [1, 3],
    });
    expect(profile?.experience).toBe('iniciante');
    expect(
      sanitizeAbTrainingProfileV2({
        version: 2,
        intensity: 'leve',
        experience: 'especialista',
        volume: 'equilibrado',
        training_days: [1, 3],
      }),
    ).toBeNull();
    expect(
      isEligibleAbdominalExercise(
        { slug: 'windshield-wipers', nivel: 4, contraindicacoes: [] },
        { level: 'iniciante' },
      ),
    ).toBe(false);
    expect(
      isEligibleAbdominalExercise(
        { slug: 'crunch', nivel: 1, contraindicacoes: ['punho'] },
        { level: 'iniciante', restrictions: ['punho'] },
      ),
    ).toBe(false);
  });

  it('resolveCustomControlIntensity usa sentido (descanso invertido) e MAX no pico', () => {
    expect(resolveCustomControlIntensity('exercises', AB_CUSTOM_EXERCISE_MIN)).toBe('light');
    expect(resolveCustomControlIntensity('exercises', AB_CUSTOM_EXERCISE_MAX)).toBe('max');
    expect(resolveCustomControlIntensity('series', AB_CUSTOM_SERIES_MAX)).toBe('max');
    expect(resolveCustomControlIntensity('reps', AB_CUSTOM_REPS_MAX)).toBe('max');
    expect(resolveCustomControlIntensity('rest', AB_CUSTOM_REST_MAX)).toBe('light');
    expect(resolveCustomControlIntensity('rest', 60)).toBe('moderate');
    expect(resolveCustomControlIntensity('rest', 30)).toBe('high');
    expect(resolveCustomControlIntensity('rest', AB_CUSTOM_REST_MIN)).toBe('max');
    expect(
      isAllCustomControlsMaxIntensity({
        exercises: AB_CUSTOM_EXERCISE_MAX,
        series: AB_CUSTOM_SERIES_MAX,
        reps: AB_CUSTOM_REPS_MAX,
        rest: AB_CUSTOM_REST_MIN,
      }),
    ).toBe(true);
    expect(
      isAllCustomControlsMaxIntensity({
        exercises: AB_CUSTOM_EXERCISE_MAX,
        series: AB_CUSTOM_SERIES_MAX,
        reps: AB_CUSTOM_REPS_MAX,
        rest: AB_CUSTOM_REST_MAX,
      }),
    ).toBe(false);
  });
});
