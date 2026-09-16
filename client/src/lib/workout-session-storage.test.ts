import { beforeEach, describe, expect, it } from 'vitest';
import type { ActiveWorkout } from '@/types';
import {
  createWorkoutSnapshot,
  readWorkoutOrLegacy,
  webWorkoutSessionStorage,
} from './workout-session-storage';

const workout = {
  treino_nome: 'Teste',
  treino_tipo: 'custom',
  queue: [{
    slug: 'crunch',
    nome: 'Crunch',
    musculo_principal: 'superior',
    tempo_recomendado: 30,
    modo: 'reps',
    series: 1,
    repeticoes: 10,
    descanso_seg: 20,
  }],
  config: { descanso_padrao_seg: 20 },
} satisfies ActiveWorkout;

describe('workout session ownership', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it('returns a snapshot only to its owner', () => {
    webWorkoutSessionStorage.write(createWorkoutSnapshot(workout, 'user-a'));
    expect(readWorkoutOrLegacy('user-a')?.workout.treino_nome).toBe('Teste');
    expect(readWorkoutOrLegacy('user-b')).toBeNull();
  });

  it('discards legacy ownerless snapshots instead of leaking them', () => {
    localStorage.setItem('evolyn_active_workout_v2', JSON.stringify({
      ...createWorkoutSnapshot(workout, 'user-a'),
      version: 2,
      ownerUserId: undefined,
    }));
    sessionStorage.setItem('abdoria_active_workout', JSON.stringify(workout));
    expect(readWorkoutOrLegacy('user-b')).toBeNull();
    expect(localStorage.getItem('evolyn_active_workout_v2')).toBeNull();
    expect(sessionStorage.getItem('abdoria_active_workout')).toBeNull();
  });
});
