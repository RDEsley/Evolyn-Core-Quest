import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api-errors';

const mocks = vi.hoisted(() => ({ fetchJson: vi.fn(), enqueueOutbox: vi.fn() }));
vi.mock('./client', () => ({ fetchJson: mocks.fetchJson }));
vi.mock('@/offline/outbox', () => ({ enqueueOutbox: mocks.enqueueOutbox }));

import { logMealBatch, NUTRITION_OUTBOX_KIND } from './nutrition';

const body = { meal_type: 'lunch' as const, day_key: '2026-11-12', items: [{ food_id: 'arroz', quantity: 1 }] };

describe('logMealBatch', () => {
  beforeEach(() => {
    mocks.fetchJson.mockReset();
    mocks.enqueueOutbox.mockReset();
  });

  it('registra direto quando há rede', async () => {
    mocks.fetchJson.mockResolvedValue({ logs: [{ id: 'l1' }] });
    await expect(logMealBatch(body)).resolves.toEqual({ queued: false, logs: [{ id: 'l1' }] });
    expect(mocks.enqueueOutbox).not.toHaveBeenCalled();
  });

  it('guarda na fila com a mesma chave quando a rede falha', async () => {
    mocks.fetchJson.mockRejectedValue(new ApiError('Sem conexão', 'NETWORK'));
    await expect(logMealBatch(body)).resolves.toEqual({ queued: true, logs: [] });
    const sent = JSON.parse(mocks.fetchJson.mock.calls[0]![1].body as string);
    expect(mocks.enqueueOutbox).toHaveBeenCalledWith(expect.objectContaining({
      id: `food:${sent.idempotency_key}`,
      kind: NUTRITION_OUTBOX_KIND,
      path: '/nutrition/logs/batch',
      body: { ...body, idempotency_key: sent.idempotency_key },
    }));
  });

  it('não esconde erros do servidor', async () => {
    mocks.fetchJson.mockRejectedValue(new ApiError('Tipo inválido', 'HTTP', 400));
    await expect(logMealBatch(body)).rejects.toThrow('Tipo inválido');
    expect(mocks.enqueueOutbox).not.toHaveBeenCalled();
  });
});
