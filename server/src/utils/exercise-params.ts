import type { IExercise, ModoExercicio, Prioridade } from '../types/index.js';

function isTimeBased(prioridade: Prioridade, modo?: ModoExercicio | 'ambos'): boolean {
  return prioridade === 'isometrico' || modo === 'tempo';
}

export function withLevelParams(
  base: Omit<IExercise, keyof import('../types/index.js').ExerciseLevelParams | 'modo'> & {
    prioridade: Prioridade;
    modo?: ModoExercicio | 'ambos';
  },
): IExercise {
  const timeBased = isTimeBased(base.prioridade, base.modo);
  const modo: ModoExercicio | 'ambos' = base.modo ?? (timeBased ? 'tempo' : 'reps');

  return {
    ...base,
    modo,
    repeticoes_iniciante: timeBased ? 0 : 12,
    repeticoes_intermediario: timeBased ? 0 : 16,
    repeticoes_avancado: timeBased ? 0 : 20,
    tempo_seg_iniciante: timeBased ? 25 : 0,
    tempo_seg_intermediario: timeBased ? 35 : 0,
    tempo_seg_avancado: timeBased ? 45 : 0,
    descanso_seg_iniciante: 40,
    descanso_seg_intermediario: 25,
    descanso_seg_avancado: 18,
  };
}

export function withCustomParams(
  base: Omit<IExercise, keyof import('../types/index.js').ExerciseLevelParams | 'modo'> & {
    prioridade: Prioridade;
    modo?: ModoExercicio | 'ambos';
  },
  params: Partial<import('../types/index.js').ExerciseLevelParams>,
): IExercise {
  return { ...withLevelParams(base), ...params };
}
