function storageKeyForUser(userId: string | null | undefined): string {
  const id = typeof userId === 'string' && userId.trim() ? userId.trim() : 'anon';
  return `evolyn:routine-suggestion-resolved:${id}`;
}

export function readResolvedRoutineSuggestionFingerprints(
  userId?: string | null,
): Set<string> {
  try {
    const raw = localStorage.getItem(storageKeyForUser(userId));
    if (!raw) {
      // Migração única da key global legada (pré-0.6.1) para a conta atual.
      if (userId) {
        const legacy = localStorage.getItem('evolyn:routine-suggestion-resolved');
        if (legacy) {
          localStorage.setItem(storageKeyForUser(userId), legacy);
          localStorage.removeItem('evolyn:routine-suggestion-resolved');
          const parsed = JSON.parse(legacy) as unknown;
          if (Array.isArray(parsed)) {
            return new Set(parsed.filter((entry): entry is string => typeof entry === 'string'));
          }
        }
      }
      return new Set();
    }
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((entry): entry is string => typeof entry === 'string'));
  } catch {
    return new Set();
  }
}

export function persistResolvedRoutineSuggestionFingerprint(
  fingerprint: string,
  userId?: string | null,
): void {
  const next = readResolvedRoutineSuggestionFingerprints(userId);
  if (next.has(fingerprint)) return;
  next.add(fingerprint);
  try {
    localStorage.setItem(storageKeyForUser(userId), JSON.stringify([...next]));
  } catch {
    /* quota / private mode */
  }
}
