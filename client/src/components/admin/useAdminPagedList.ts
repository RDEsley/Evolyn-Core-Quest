import { useCallback, useEffect, useRef, useState } from 'react';

const STALE_AFTER_MS = 30_000;
const MAX_CACHED_LISTS = 24;

interface PageResult<T> {
  items: T[];
  hasMore: boolean;
}

interface CachedResult<T> extends PageResult<T> {
  nextPage: number;
  updatedAt: number;
}

interface ViewState<T> extends PageResult<T> {
  key: string;
  loading: boolean;
  refreshing: boolean;
  loadingMore: boolean;
  error: string | null;
}

function cacheResult<T>(cache: Map<string, CachedResult<T>>, key: string, result: CachedResult<T>) {
  cache.delete(key);
  cache.set(key, result);
  while (cache.size > MAX_CACHED_LISTS) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey === undefined) break;
    cache.delete(oldestKey);
  }
}

export function useAdminPagedList<T extends { id: string }>(
  key: string,
  loadPage: (page: number) => Promise<PageResult<T>>,
) {
  const cache = useRef(new Map<string, CachedResult<T>>());
  const requestSequence = useRef(0);
  const activeKey = useRef(key);
  activeKey.current = key;
  const [state, setState] = useState<ViewState<T>>({
    key,
    items: [],
    hasMore: false,
    loading: true,
    refreshing: false,
    loadingMore: false,
    error: null,
  });

  const loadFirst = useCallback(async (force = false) => {
    const cached = cache.current.get(key);
    const fresh = cached && Date.now() - cached.updatedAt < STALE_AFTER_MS;
    const sequence = ++requestSequence.current;
    if (fresh && !force) {
      setState({
        key,
        items: cached.items,
        hasMore: cached.hasMore,
        loading: false,
        refreshing: false,
        loadingMore: false,
        error: null,
      });
      return;
    }
    setState({
      key,
      items: cached?.items ?? [],
      hasMore: cached?.hasMore ?? false,
      loading: !cached,
      refreshing: Boolean(cached),
      loadingMore: false,
      error: null,
    });
    try {
      const result = await loadPage(0);
      if (sequence !== requestSequence.current || activeKey.current !== key) return;
      cacheResult(cache.current, key, {
        ...result,
        nextPage: 1,
        updatedAt: Date.now(),
      });
      setState({
        key,
        ...result,
        loading: false,
        refreshing: false,
        loadingMore: false,
        error: null,
      });
    } catch (error) {
      if (sequence !== requestSequence.current || activeKey.current !== key) return;
      setState({
        key,
        items: cache.current.get(key)?.items ?? [],
        hasMore: cache.current.get(key)?.hasMore ?? false,
        loading: false,
        refreshing: false,
        loadingMore: false,
        error: error instanceof Error ? error.message : 'Não foi possível carregar esta lista.',
      });
    }
  }, [key, loadPage]);

  useEffect(() => {
    void loadFirst();
    return () => {
      requestSequence.current += 1;
    };
  }, [loadFirst]);

  const loadMore = useCallback(async () => {
    const cached = cache.current.get(key);
    if (!cached?.hasMore || state.loadingMore || state.loading || state.refreshing) return;
    const sequence = ++requestSequence.current;
    const page = cached.nextPage;
    setState((current) => ({ ...current, loadingMore: true, error: null }));
    try {
      const result = await loadPage(page);
      if (sequence !== requestSequence.current || activeKey.current !== key) return;
      const latest = cache.current.get(key);
      const items = [...(latest?.items ?? cached.items), ...result.items];
      cacheResult(cache.current, key, {
        items,
        hasMore: result.hasMore,
        nextPage: page + 1,
        updatedAt: Date.now(),
      });
      setState({
        key,
        items,
        hasMore: result.hasMore,
        loading: false,
        refreshing: false,
        loadingMore: false,
        error: null,
      });
    } catch (error) {
      if (sequence !== requestSequence.current || activeKey.current !== key) return;
      setState((current) => ({
        ...current,
        loadingMore: false,
        error: error instanceof Error ? error.message : 'Não foi possível carregar mais itens.',
      }));
    }
  }, [key, loadPage, state.loading, state.loadingMore, state.refreshing]);

  const updateItem = useCallback((item: T) => {
    const current = cache.current.get(key);
    if (!current) return;
    const items = current.items.map((entry) => (entry.id === item.id ? item : entry));
    const next = { ...current, items, updatedAt: Date.now() };
    cacheResult(cache.current, key, next);
    setState((view) => view.key === key ? { ...view, items } : view);
  }, [key]);

  const removeItem = useCallback((id: string) => {
    const current = cache.current.get(key);
    if (!current) return;
    const items = current.items.filter((entry) => entry.id !== id);
    const next = { ...current, items, updatedAt: Date.now() };
    cacheResult(cache.current, key, next);
    setState((view) => view.key === key ? { ...view, items } : view);
  }, [key]);

  const invalidate = useCallback((matches: (cacheKey: string) => boolean) => {
    for (const [cacheKey, result] of cache.current) {
      if (cacheKey !== key && matches(cacheKey)) result.updatedAt = 0;
    }
  }, [key]);

  const cached = cache.current.get(key);
  const matches = state.key === key;
  return {
    items: matches ? state.items : cached?.items ?? [],
    hasMore: matches ? state.hasMore : cached?.hasMore ?? false,
    loading: matches ? state.loading : !cached,
    refreshing: matches ? state.refreshing : false,
    loadingMore: matches ? state.loadingMore : false,
    error: matches ? state.error : null,
    reload: () => void loadFirst(true),
    loadMore,
    updateItem,
    removeItem,
    invalidate,
  };
}
