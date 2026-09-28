import { describe, expect, it } from 'vitest';
import type { AbTrainingProfileV2 } from '../../shared/types/index.js';
import { patchAbTrainingReminderOnly } from '../src/utils/ab-training-profile.js';

const profile: AbTrainingProfileV2 = {
  version: 2,
  intensity: 'moderado',
  experience: 'intermediario',
  training_days: [1, 3, 5],
  volume: 'equilibrado',
  rest_seconds: 30,
  mode: 'preset',
  custom: null,
  training_reminder: { enabled: false, time: '19:00' },
  created_at: '2026-01-01T00:00:00.000Z',
  updated_at: '2026-02-01T00:00:00.000Z',
};

describe('patchAbTrainingReminderOnly', () => {
  it('changes only notification fields and preserves the existing training days', () => {
    const updated = patchAbTrainingReminderOnly(profile, { enabled: true, time: '07:30' });

    expect(updated).toEqual({ ...profile, training_reminder: { enabled: true, time: '07:30' } });
    expect(updated?.training_days).toBe(profile.training_days);
  });

  it('rejects malformed notification values without modifying the profile', () => {
    expect(patchAbTrainingReminderOnly(profile, { enabled: 1, time: '25:90' })).toBeNull();
    expect(profile.training_reminder).toEqual({ enabled: false, time: '19:00' });
  });
});
