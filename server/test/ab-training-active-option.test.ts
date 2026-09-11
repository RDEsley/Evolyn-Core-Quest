import { describe, expect, it } from 'vitest';
import { isPlanIntensityOptionActive, resolveActivePlanIntensityOption } from '../../shared/ab-training-active-option.js';
import { createDefaultAbTrainingProfile } from '../../shared/ab-training-profile.js';

describe('ab-training active intensity option', () => {
  it('marca exatamente um preset quando mode=preset', () => {
    const profile = {
      ...createDefaultAbTrainingProfile(),
      mode: 'preset' as const,
      intensity: 'evolyn' as const,
      custom: null,
    };
    expect(resolveActivePlanIntensityOption(profile)).toBe('evolyn');
    expect(isPlanIntensityOptionActive(profile, 'evolyn')).toBe(true);
    expect(isPlanIntensityOptionActive(profile, 'leve')).toBe(false);
    expect(isPlanIntensityOptionActive(profile, 'custom')).toBe(false);
  });

  it('marca Personalizado só quando mode=custom com config', () => {
    const profile = {
      ...createDefaultAbTrainingProfile(),
      mode: 'custom' as const,
      intensity: 'moderado' as const,
      custom: {
        exercise_count: 6,
        series: 3,
        target_reps: 12,
        rest_seconds: 30,
        effort: 'moderado' as const,
      },
    };
    expect(resolveActivePlanIntensityOption(profile)).toBe('custom');
    expect(isPlanIntensityOptionActive(profile, 'custom')).toBe(true);
    expect(isPlanIntensityOptionActive(profile, 'moderado')).toBe(false);
  });

  it('ao voltar para preset, custom deixa de ser ativo mesmo com objeto residual limpo', () => {
    const profile = {
      ...createDefaultAbTrainingProfile(),
      mode: 'preset' as const,
      intensity: 'leve' as const,
      custom: null,
    };
    expect(resolveActivePlanIntensityOption(profile)).toBe('leve');
    expect(isPlanIntensityOptionActive(profile, 'custom')).toBe(false);
  });
});
