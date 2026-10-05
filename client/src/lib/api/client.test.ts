import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchJson } from './client';

const auth = vi.hoisted(() => ({ getToken: vi.fn(), clearToken: vi.fn() }));
vi.mock('@/lib/auth-storage', () => auth);

const fetchMock = vi.fn<typeof fetch>();

function pendingUntilAbort() {
  fetchMock.mockImplementation((_input, init) => new Promise<Response>((_resolve, reject) => {
    const signal = init?.signal;
    // O fetch simulado usa a DOMException do navegador jsdom, evitando misturar realms do Node.
    const aborted = () => reject(new DOMException('Request aborted', 'AbortError'));
    if (signal?.aborted) aborted();
    else signal?.addEventListener('abort', aborted, { once: true });
  }));
}

function sentSignal(): AbortSignal {
  const signal = fetchMock.mock.calls[0]?.[1]?.signal;
  expect(signal).toBeInstanceOf(AbortSignal);
  return signal as AbortSignal;
}

function pendingBody() {
  const reading = vi.fn();
  fetchMock.mockImplementation(async (_input, init) => ({
    ok: true,
    status: 200,
    json: () => new Promise((_resolve, reject) => {
      reading();
      const signal = init?.signal;
      const aborted = () => reject(new DOMException('Body read aborted', 'AbortError'));
      if (signal?.aborted) aborted();
      else signal?.addEventListener('abort', aborted, { once: true });
    }),
  } as Response));
  return reading;
}

describe('API request cancellation and existing security behavior', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockReset();
    auth.getToken.mockReset().mockReturnValue('session-token');
    auth.clearToken.mockReset();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('keeps request options and bearer authentication while using a controlled signal', async () => {
    const caller = new AbortController();
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ value: 3 }), { status: 200 }));
    await expect(fetchJson<{ value: number }>('/test', {
      signal: caller.signal,
      method: 'POST',
      body: JSON.stringify({ amount: 2 }),
      headers: { 'X-Request-Test': 'yes' },
    })).resolves.toEqual({ value: 3 });
    expect(fetchMock).toHaveBeenCalledWith('/api/test', expect.objectContaining({
      method: 'POST',
      body: JSON.stringify({ amount: 2 }),
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer session-token',
        'X-Request-Test': 'yes',
      },
    }));
    expect(sentSignal()).not.toBe(caller.signal);
    expect(sentSignal().aborted).toBe(false);
    expect(auth.clearToken).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('forwards a caller cancellation and its reason, then removes the listener and timeout', async () => {
    pendingUntilAbort();
    const caller = new AbortController();
    const add = vi.spyOn(caller.signal, 'addEventListener');
    const remove = vi.spyOn(caller.signal, 'removeEventListener');
    const reason = new DOMException('Navigation changed', 'AbortError');
    const request = fetchJson('/test', { signal: caller.signal });
    const result = expect(request).rejects.toMatchObject({ code: 'TIMEOUT' });
    expect(add).toHaveBeenCalledWith('abort', expect.any(Function), { once: true });
    caller.abort(reason);
    await result;
    expect(sentSignal().reason).toBe(reason);
    expect(remove).toHaveBeenCalledWith('abort', add.mock.calls[0][1]);
    expect(vi.getTimerCount()).toBe(0);
    expect(auth.clearToken).not.toHaveBeenCalled();
  });

  it('passes an already aborted caller signal to fetch before any network work can start', async () => {
    pendingUntilAbort();
    const caller = new AbortController();
    const reason = new DOMException('Already cancelled', 'AbortError');
    caller.abort(reason);
    const add = vi.spyOn(caller.signal, 'addEventListener');
    await expect(fetchJson('/test', { signal: caller.signal })).rejects.toMatchObject({ code: 'TIMEOUT' });
    expect(sentSignal().aborted).toBe(true);
    expect(sentSignal().reason).toBe(reason);
    expect(add).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('removes the caller listener after success so a later cancellation cannot affect completion', async () => {
    fetchMock.mockResolvedValue(new Response('{}', { status: 200 }));
    const caller = new AbortController();
    const add = vi.spyOn(caller.signal, 'addEventListener');
    const remove = vi.spyOn(caller.signal, 'removeEventListener');
    await fetchJson('/test', { signal: caller.signal });
    expect(remove).toHaveBeenCalledWith('abort', add.mock.calls[0][1]);
    caller.abort();
    expect(sentSignal().aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(20_000);
    expect(sentSignal().aborted).toBe(false);
  });

  it('preserves the 20 second deadline when the caller supplies its own signal', async () => {
    pendingUntilAbort();
    const caller = new AbortController();
    const remove = vi.spyOn(caller.signal, 'removeEventListener');
    const request = fetchJson('/test', { signal: caller.signal });
    const result = expect(request).rejects.toMatchObject({ code: 'TIMEOUT' });
    await vi.advanceTimersByTimeAsync(19_999);
    expect(sentSignal().aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    await result;
    expect(sentSignal().aborted).toBe(true);
    expect(caller.signal.aborted).toBe(false);
    expect(remove).toHaveBeenCalledWith('abort', expect.any(Function));
    expect(vi.getTimerCount()).toBe(0);
  });

  it('continues to clear authentication and notify the app on HTTP 401', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify({ error: 'Session expired' }), { status: 401 }));
    const dispatched = vi.spyOn(window, 'dispatchEvent');
    const caller = new AbortController();
    const remove = vi.spyOn(caller.signal, 'removeEventListener');
    await expect(fetchJson('/test', { signal: caller.signal })).rejects.toMatchObject({ code: 'HTTP', status: 401 });
    expect(auth.clearToken).toHaveBeenCalledOnce();
    expect(dispatched).toHaveBeenCalledWith(expect.objectContaining({ type: 'abdoria:unauthorized' }));
    expect(remove).toHaveBeenCalledWith('abort', expect.any(Function));
    expect(vi.getTimerCount()).toBe(0);
  });

  it('cleans up after an HTTP failure without clearing a valid session', async () => {
    fetchMock.mockResolvedValue(new Response('{}', { status: 503 }));
    const caller = new AbortController();
    const remove = vi.spyOn(caller.signal, 'removeEventListener');
    await expect(fetchJson('/test', { signal: caller.signal })).rejects.toMatchObject({ code: 'HTTP', status: 503 });
    expect(auth.clearToken).not.toHaveBeenCalled();
    expect(remove).toHaveBeenCalledWith('abort', expect.any(Function));
    expect(vi.getTimerCount()).toBe(0);
  });

  it('keeps caller cancellation active until the response body finishes reading', async () => {
    const reading = pendingBody();
    const caller = new AbortController();
    const remove = vi.spyOn(caller.signal, 'removeEventListener');
    const request = fetchJson('/test', { signal: caller.signal });
    const result = expect(request).rejects.toMatchObject({ code: 'TIMEOUT' });
    await Promise.resolve();
    expect(reading).toHaveBeenCalledOnce();
    expect(remove).not.toHaveBeenCalled();
    caller.abort();
    await result;
    expect(remove).toHaveBeenCalledWith('abort', expect.any(Function));
    expect(vi.getTimerCount()).toBe(0);
  });

  it('releases cancellation resources only after successful JSON parsing completes', async () => {
    let finishBody!: (value: { ready: boolean }) => void;
    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      json: () => new Promise<{ ready: boolean }>((resolve) => { finishBody = resolve; }),
    } as Response);
    const caller = new AbortController();
    const remove = vi.spyOn(caller.signal, 'removeEventListener');
    const request = fetchJson('/test', { signal: caller.signal });
    await Promise.resolve();
    expect(remove).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(1);
    finishBody({ ready: true });
    await expect(request).resolves.toEqual({ ready: true });
    expect(remove).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
    caller.abort();
    expect(sentSignal().aborted).toBe(false);
  });

  it('keeps the deadline active while a slow JSON body is still arriving', async () => {
    const reading = pendingBody();
    const request = fetchJson('/test');
    const result = expect(request).rejects.toMatchObject({ code: 'TIMEOUT' });
    await Promise.resolve();
    expect(reading).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(1);
    await vi.advanceTimersByTimeAsync(20_000);
    await result;
    expect(sentSignal().aborted).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });
});
