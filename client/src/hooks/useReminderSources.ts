import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { getReminderSourceStore } from '@/lib/reminder-sources';

export function useReminderSources(userId: string) {
  const store = useMemo(() => getReminderSourceStore(userId), [userId]);
  const state = useSyncExternalStore(store.subscribe, store.getSnapshot);
  useEffect(() => { if (userId) void store.refresh(); }, [store, userId]);
  return { ...state, setSnapshot: store.updateSnapshot, retry: store.refresh };
}
