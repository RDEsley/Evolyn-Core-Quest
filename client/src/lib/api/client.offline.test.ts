import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const cache = vi.hoisted(() => new Map<string, unknown>());
vi.mock('@/offline/http-cache', () => ({
  readHttpCache: vi.fn(async (path: string) =>
    cache.has(path) ? { data: cache.get(path), savedAt: 1 } : null,
  ),
  writeHttpCache: vi.fn(async (path: string, data: unknown) => {
    cache.set(path, data);
  }),
}));

import { fetchJson } from './client';
import { getNetworkState } from '@/offline/network-status';

const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });

describe('fetchJson offline', () => {
  beforeEach(() => {
    cache.clear();
    localStorage.setItem('abdoria_token', 'token');
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  it('guarda leituras e devolve a última cópia quando a rede falha', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(ok({ nome: 'Ana' })));
    await expect(fetchJson('/users/me')).resolves.toEqual({ nome: 'Ana' });
    expect(getNetworkState()).toBe('online');

    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    await expect(fetchJson('/users/me')).resolves.toEqual({ nome: 'Ana' });
    expect(getNetworkState()).toBe('offline');
  });

  it('sem cópia salva, a falha de rede continua sendo um erro', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    await expect(fetchJson('/day')).rejects.toMatchObject({ code: 'NETWORK' });
  });

  it('nunca responde uma gravação com dados do cache', async () => {
    cache.set('/routine', { ok: true });
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    await expect(fetchJson('/routine', { method: 'POST', body: '{}' })).rejects.toMatchObject({
      code: 'NETWORK',
    });
  });

  it('erro do servidor não usa o cache e não marca offline', async () => {
    cache.set('/day', { antigo: true });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}', { status: 500 })));
    await expect(fetchJson('/day')).rejects.toMatchObject({ status: 500 });
    expect(getNetworkState()).toBe('online');
  });
});
