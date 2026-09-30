import { TRAINING_MUSIC_TRACKS } from './training-music-tracks';

const BLOCKED_TRACKS_KEY = 'evolyn:training-music-blocked-tracks:v1';
const PREFERENCES_EVENT = 'evolyn:training-music-preferences-changed';

export function readBlockedTrainingTrackIds(): string[] {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(BLOCKED_TRACKS_KEY) ?? '[]');
    if (!Array.isArray(stored)) return [];
    const validIds = new Set(TRAINING_MUSIC_TRACKS.map((track) => track.id));
    return stored.filter((id): id is string => typeof id === 'string' && validIds.has(id));
  } catch {
    return [];
  }
}

export function writeBlockedTrainingTrackIds(ids: string[]) {
  const validIds = new Set(TRAINING_MUSIC_TRACKS.map((track) => track.id));
  const normalized = [...new Set(ids)].filter((id) => validIds.has(id));
  try {
    localStorage.setItem(BLOCKED_TRACKS_KEY, JSON.stringify(normalized));
  } catch {
    // Keep the current UI usable if storage is temporarily unavailable.
  }
  window.dispatchEvent(new CustomEvent(PREFERENCES_EVENT, { detail: normalized }));
  return normalized;
}

export const TRAINING_MUSIC_PREFERENCES_EVENT = PREFERENCES_EVENT;
