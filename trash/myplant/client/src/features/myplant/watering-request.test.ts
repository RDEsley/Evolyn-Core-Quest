import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api-errors';
import { requestWateringWithRecovery } from './watering-request';

describe('requestWateringWithRecovery', () => {
  it('retries one ambiguous response with the same captured operation', async () => {
    const operation = { amountMl: 500, idempotencyKey: 'same-water-key' };
    const request = vi.fn()
      .mockRejectedValueOnce(new ApiError('A conexão demorou demais.', 'TIMEOUT'))
      .mockResolvedValueOnce({ status: 'already_applied' });

    await expect(requestWateringWithRecovery(() => request(operation)))
      .resolves.toEqual({ status: 'already_applied' });

    expect(request).toHaveBeenCalledTimes(2);
    expect(request).toHaveBeenNthCalledWith(1, operation);
    expect(request).toHaveBeenNthCalledWith(2, operation);
  });

  it('does not retry a permanent client error', async () => {
    const error = new ApiError('Tamanho de copo inválido.', 'HTTP', 400);
    const request = vi.fn().mockRejectedValue(error);

    await expect(requestWateringWithRecovery(request)).rejects.toBe(error);
    expect(request).toHaveBeenCalledTimes(1);
  });

  it('returns the second failure after one safe recovery attempt', async () => {
    const recoveredFailure = new ApiError('Serviço indisponível.', 'HTTP', 503);
    const request = vi.fn()
      .mockRejectedValueOnce(new ApiError('Sem conexão.', 'NETWORK'))
      .mockRejectedValueOnce(recoveredFailure);

    await expect(requestWateringWithRecovery(request)).rejects.toBe(recoveredFailure);
    expect(request).toHaveBeenCalledTimes(2);
  });
});
