const STORAGE_KEY = 'evolyn:routine-suggestion-resolved';

export function readResolvedRoutineSuggestionFingerprints(): Set<string> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((entry): entry is string => typeof entry === 'string'));
  } catch {
    return new Set();
  }
}

export function persistResolvedRoutineSuggestionFingerprint(fingerprint: string): void {
  const next = readResolvedRoutineSuggestionFingerprints();
  if (next.has(fingerprint)) return;
  next.add(fingerprint);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify([...next]));
  } catch {
    /* quota / private mode */
  }
}
