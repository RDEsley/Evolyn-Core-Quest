import { getSupabase } from '../db.js';

export interface WorkoutCompletionProgressionResult {
  applied: boolean;
  round_completed: boolean;
}

/**
 * Advances the user's training cycle once per persisted workout history.
 * Profile changes and the durable history marker are committed together by
 * the database function, so retries can safely resume after an ambiguous API
 * response.
 */
export async function applyWorkoutCompletionProgression(
  userId: string,
  workoutHistoryId: string,
): Promise<WorkoutCompletionProgressionResult> {
  const { data, error } = await getSupabase().rpc('apply_workout_completion_progression', {
    p_user_id: userId,
    p_workout_history_id: workoutHistoryId,
  });
  if (error) throw error;
  if (!data || typeof data !== 'object') {
    throw new Error('Resposta inválida ao atualizar a progressão do treino.');
  }
  const result = data as Partial<WorkoutCompletionProgressionResult>;
  if (typeof result.applied !== 'boolean' || typeof result.round_completed !== 'boolean') {
    throw new Error('Resposta inválida ao atualizar a progressão do treino.');
  }
  return { applied: result.applied, round_completed: result.round_completed };
}
