import { act, renderHook, waitFor } from '@testing-library/react';
import { useCallback } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { useAdminPagedList } from './useAdminPagedList';

interface Item { id: string; label: string }

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((resolvePromise) => { resolve = resolvePromise; });
  return { promise, resolve };
}

describe('useAdminPagedList', () => {
  it('ignores a late response after the active filter changes', async () => {
    const first = deferred<{ items: Item[]; hasMore: boolean }>();
    const second = deferred<{ items: Item[]; hasMore: boolean }>();
    const loadPage = vi.fn((key: string) => key === 'pending' ? first.promise : second.promise);
    const { result, rerender } = renderHook(
      ({ key }: { key: string }) => {
        const load = useCallback(() => loadPage(key), [key]);
        return useAdminPagedList<Item>(key, load);
      },
      { initialProps: { key: 'pending' } },
    );

    await waitFor(() => expect(loadPage).toHaveBeenCalledWith('pending'));
    rerender({ key: 'resolved' });
    await waitFor(() => expect(loadPage).toHaveBeenCalledWith('resolved'));

    await act(async () => {
      second.resolve({ items: [{ id: 'new', label: 'Resolved result' }], hasMore: false });
      await second.promise;
    });
    expect(result.current.items).toEqual([{ id: 'new', label: 'Resolved result' }]);

    await act(async () => {
      first.resolve({ items: [{ id: 'old', label: 'Stale pending result' }], hasMore: false });
      await first.promise;
    });
    expect(result.current.items).toEqual([{ id: 'new', label: 'Resolved result' }]);
  });
});
