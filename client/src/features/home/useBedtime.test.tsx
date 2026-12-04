import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useBedtime } from './useBedtime';

afterEach(() => vi.useRealTimers());

describe('pet do Início com sono', () => {
  it('fica com sono às 22h (Brasília) sem recarregar a tela', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-04T00:59:00Z')); // 21:59 em Brasília
    const { result } = renderHook(() => useBedtime());
    expect(result.current).toBe(false);
    act(() => vi.advanceTimersByTime(90_000));
    expect(result.current).toBe(true);
  });
});
