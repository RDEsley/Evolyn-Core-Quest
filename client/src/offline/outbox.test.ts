import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api-errors';

const fetchJson = vi.hoisted(() => vi.fn());
vi.mock('@/lib/api/client', () => ({ fetchJson }));
vi.mock('./http-cache', () => ({ getHttpCacheScope: () => 'qa' }));

const entry = (id: string, body: unknown = { id }) => ({ id, kind: 'routine.log', method: 'POST' as const, path: `/routine/${id}`, body });
const networkDown = () => fetchJson.mockImplementation(async () => { throw new ApiError('sem rede', 'NETWORK'); });

async function freshOutbox() {
  vi.resetModules();
  return import('./outbox');
}

describe('fila offline', () => {
  beforeEach(() => fetchJson.mockReset());
  afterEach(() => fetchJson.mockReset());

  it('envia em ordem e avisa cada resultado', async () => {
    const outbox = await freshOutbox();
    const done = vi.fn();
    window.addEventListener(outbox.OUTBOX_DONE_EVENT, done);
    fetchJson.mockResolvedValue({ ok: true });
    await outbox.enqueueOutbox(entry('a'));
    await outbox.enqueueOutbox(entry('b'));
    await outbox.flushOutbox();
    expect(fetchJson.mock.calls.map((call) => call[0])).toEqual(['/routine/a', '/routine/b']);
    expect(done).toHaveBeenCalledTimes(2);
    expect(outbox.getOutboxEntries()).toHaveLength(0);
    window.removeEventListener(outbox.OUTBOX_DONE_EVENT, done);
  });

  it('sem rede guarda tudo e tenta de novo depois', async () => {
    const outbox = await freshOutbox();
    networkDown();
    await outbox.enqueueOutbox(entry('c'));
    await outbox.flushOutbox();
    expect(outbox.getOutboxEntries().map((item) => item.id)).toEqual(['c']);
    fetchJson.mockReset().mockResolvedValue({});
    await outbox.flushOutbox();
    expect(outbox.getOutboxEntries()).toHaveLength(0);
  });

  it('alteração recusada pelo servidor sai da fila e é avisada', async () => {
    const outbox = await freshOutbox();
    const { ApiError: FreshApiError } = await import('@/lib/api-errors');
    const failed = vi.fn();
    window.addEventListener(outbox.OUTBOX_FAILED_EVENT, failed);
    fetchJson.mockImplementation(async () => { throw new FreshApiError('Bloco não encontrado.', 'HTTP', 404); });
    await outbox.enqueueOutbox(entry('d'));
    await outbox.flushOutbox();
    expect(outbox.getOutboxEntries()).toHaveLength(0);
    expect(failed).toHaveBeenCalledOnce();
    window.removeEventListener(outbox.OUTBOX_FAILED_EVENT, failed);
  });

  it('a mesma alteração enfileirada de novo substitui a anterior', async () => {
    const outbox = await freshOutbox();
    networkDown();
    await outbox.enqueueOutbox(entry('e', { v: 1 }));
    await outbox.enqueueOutbox(entry('e', { v: 2 }));
    expect(outbox.getOutboxEntries()).toEqual([expect.objectContaining({ id: 'e', body: { v: 2 } })]);
  });
});
