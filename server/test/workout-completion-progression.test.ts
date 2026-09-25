import { beforeEach, describe, expect, it, vi } from 'vitest';

const rpc = vi.hoisted(() => vi.fn());
vi.mock('../src/db.js', () => ({ getSupabase: () => ({ rpc }) }));

const { applyWorkoutCompletionProgression } = await import('../src/services/workout-completion-progression.js');

describe('workout completion progression', () => {
  beforeEach(() => rpc.mockReset());

  it('returns the stored round outcome on an idempotent retry', async () => {
    rpc.mockResolvedValueOnce({
      data: { applied: false, round_completed: true },
      error: null,
    });

    await expect(applyWorkoutCompletionProgression('user-1', 'history-1')).resolves.toEqual({
      applied: false,
      round_completed: true,
    });
    expect(rpc).toHaveBeenCalledWith('apply_workout_completion_progression', {
      p_user_id: 'user-1',
      p_workout_history_id: 'history-1',
    });
  });

  it('preserves a database failure so the client can retry the unfinished effect', async () => {
    const error = new Error('temporary database failure');
    rpc.mockResolvedValueOnce({ data: null, error });

    await expect(applyWorkoutCompletionProgression('user-1', 'history-1')).rejects.toBe(error);
  });

  it('rejects malformed RPC results instead of claiming progression was saved', async () => {
    rpc.mockResolvedValueOnce({ data: { applied: true }, error: null });

    await expect(applyWorkoutCompletionProgression('user-1', 'history-1')).rejects.toThrow(
      'Resposta inválida ao atualizar a progressão do treino.',
    );
  });
});
