import type {
  CompleteWorkoutPayload,
  CompleteWorkoutResponse,
  DashboardStats,
  IWorkoutHistoryDocument,
  IWorkoutPresetDocument,
  TreinoBase,
  TreinoSugerido,
} from '@/types';
import { fetchJson } from './client';
import { ApiError } from '@/lib/api-errors';
import { enqueueOutbox } from '@/offline/outbox';

export function getDashboardStats(): Promise<DashboardStats> {
  return fetchJson('/workouts/stats');
}

export function getDashboardRecommendations(): Promise<
  Pick<DashboardStats, 'treino_sugerido' | 'alertas_recomendacao' | 'proximo_treino'>
> {
  return fetchJson('/workouts/stats/recommendations');
}

export function getWorkoutHistory(): Promise<IWorkoutHistoryDocument[]> {
  return fetchJson('/workouts/history');
}

export function completeWorkout(payload: CompleteWorkoutPayload): Promise<CompleteWorkoutResponse> {
  return fetchJson('/workouts/complete', { method: 'POST', body: JSON.stringify(payload) });
}

export const WORKOUT_OUTBOX_KIND = 'workout.complete';

/**
 * Sem internet, o treino concluído vai para a fila e é registrado quando a rede voltar
 * (`completion_id` torna o envio idempotente; `concluido_em` mantém o dia certo).
 */
export async function queueWorkoutCompletion(payload: CompleteWorkoutPayload): Promise<void> {
  if (!payload.completion_id) throw new Error('Treino sem identificador de conclusão.');
  await enqueueOutbox({
    id: `workout:${payload.completion_id}`,
    kind: WORKOUT_OUTBOX_KIND,
    method: 'POST',
    path: '/workouts/complete',
    body: { ...payload, concluido_em: payload.concluido_em ?? new Date().toISOString() },
  });
}

export function isOfflineError(error: unknown): boolean {
  return error instanceof ApiError && (error.code === 'NETWORK' || error.code === 'TIMEOUT');
}

export function saveWorkoutFeedback(payload: {
  workout_history_id: string;
  effort: 'easy' | 'adequate' | 'difficult' | null;
  pain_reported: boolean;
}): Promise<{ saved: boolean }> {
  return fetchJson('/workouts/feedback', { method: 'POST', body: JSON.stringify(payload) });
}

export function getPresets(): Promise<IWorkoutPresetDocument[]> {
  return fetchJson('/presets');
}

export function getRecommendWorkout(options?: {
  allowRepeats?: boolean;
  shuffle?: boolean;
  extra?: number;
  shuffleSeed?: string;
  excludePresetId?: string | null;
  ciclo?: TreinoBase;
  dia?: number;
}): Promise<TreinoSugerido> {
  const params = new URLSearchParams();
  if (options?.allowRepeats) params.set('allowRepeats', 'true');
  if (options?.shuffle === false) params.set('shuffle', 'false');
  if (options?.extra) params.set('extra', String(options.extra));
  if (options?.shuffleSeed) params.set('shuffleSeed', options.shuffleSeed);
  if (options?.excludePresetId) params.set('excludePresetId', options.excludePresetId);
  if (options?.ciclo) params.set('ciclo', options.ciclo);
  if (options?.dia != null) params.set('dia', String(options.dia));
  const q = params.toString();
  return fetchJson(`/presets/recommend${q ? `?${q}` : ''}`);
}
