import {
  normalizeTrainingReminder,
  sanitizeAbTrainingCustom,
} from '../../../shared/ab-training-profile.js';
import type { AbTrainingProfileV2 } from '../../../shared/types/index.js';

const INTENSITIES: AbTrainingProfileV2['intensity'][] = ['leve', 'moderado', 'evolyn'];
const VOLUMES: AbTrainingProfileV2['volume'][] = ['curto', 'equilibrado', 'completo'];
const EXPERIENCES: NonNullable<AbTrainingProfileV2['experience']>[] = [
  'iniciante',
  'intermediario',
  'avancado',
];

export function sanitizeAbTrainingProfileV2(raw: unknown): AbTrainingProfileV2 | null {
  if (!raw || typeof raw !== 'object') return null;
  const value = raw as Record<string, unknown>;
  const intensity = INTENSITIES.find((item) => item === value.intensity);
  const volume = VOLUMES.find((item) => item === value.volume);
  const experience =
    value.experience === undefined
      ? 'iniciante'
      : EXPERIENCES.find((item) => item === value.experience);
  const rawDays = Array.isArray(value.training_days) ? value.training_days : null;
  const validDays = rawDays?.every((day) => {
    const numeric = Number(day);
    return Number.isInteger(numeric) && numeric >= 0 && numeric <= 6;
  });
  const days = validDays
    ? [...new Set(rawDays!.map(Number))].sort((a, b) => a - b)
    : [];
  if (value.version !== 2 || !intensity || !volume || !experience || days.length < 2) return null;
  const rawRest = Number(value.rest_seconds ?? 30);
  if (!Number.isFinite(rawRest)) return null;
  const restSeconds = Math.min(120, Math.max(10, Math.round(rawRest / 5) * 5));
  const custom = sanitizeAbTrainingCustom(value.custom);
  const mode = value.mode === 'custom' && custom ? 'custom' : 'preset';

  const now = new Date().toISOString();
  return {
    version: 2,
    intensity,
    experience,
    training_days: days,
    volume,
    rest_seconds: restSeconds,
    mode,
    custom: mode === 'custom' ? custom : null,
    training_reminder: normalizeTrainingReminder(value.training_reminder),
    created_at: typeof value.created_at === 'string' ? value.created_at : now,
    updated_at: now,
  };
}

/** Validates the reminder patch without normalizing or rewriting other profile fields. */
export function patchAbTrainingReminderOnly(
  current: AbTrainingProfileV2,
  rawReminder: unknown,
): AbTrainingProfileV2 | null {
  if (!rawReminder || typeof rawReminder !== 'object') return null;
  const reminder = rawReminder as Record<string, unknown>;
  if (
    typeof reminder.enabled !== 'boolean' ||
    typeof reminder.time !== 'string' ||
    !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(reminder.time)
  ) return null;
  return {
    ...current,
    training_reminder: { enabled: reminder.enabled, time: reminder.time },
  };
}
