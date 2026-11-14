import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api-errors';

const mocks = vi.hoisted(() => ({ fetchJson: vi.fn(), enqueueOutbox: vi.fn() }));
vi.mock('./client', () => ({ fetchJson: mocks.fetchJson }));
vi.mock('@/offline/outbox', () => ({ enqueueOutbox: mocks.enqueueOutbox }));

import { isOfflineError, queueWorkoutCompletion, WORKOUT_OUTBOX_KIND } from './workouts';

const payload = {
  completion_id: 'session-1',
  treino_nome: 'Core',
  exercicios: [],
  duracao_total_segundos: 300,
  concluido_em: '2026-11-14T10:00:00.000Z',
};

describe('treino sem internet', () => {
  beforeEach(() => mocks.enqueueOutbox.mockReset());

  it('guarda o treino com id estável e o horário do aparelho', async () => {
    await queueWorkoutCompletion(payload);
    expect(mocks.enqueueOutbox).toHaveBeenCalledWith({
      id: 'workout:session-1',
      kind: WORKOUT_OUTBOX_KIND,
      method: 'POST',
      path: '/workouts/complete',
      body: payload,
    });
  });

  it('só trata falha de rede como "sem internet"', () => {
    expect(isOfflineError(new ApiError('sem rede', 'NETWORK'))).toBe(true);
    expect(isOfflineError(new ApiError('demorou', 'TIMEOUT'))).toBe(true);
    expect(isOfflineError(new ApiError('Dados inválidos', 'HTTP', 400))).toBe(false);
  });
});
