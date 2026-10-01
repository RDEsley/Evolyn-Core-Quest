import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { IExerciseDocument, WorkoutQueueItem } from '@/types';
import { ExerciseLibraryContent } from './ExerciseLibraryContent';

const mocks = vi.hoisted(() => ({
  useApp: vi.fn(),
}));

vi.mock('@/hooks/useApp', () => ({ useApp: mocks.useApp }));
vi.mock('@/hooks/useUnlockedExercises', () => ({
  useUnlockedExercises: () => ({ isUnlocked: () => true, unlock: vi.fn(), unlockAll: vi.fn() }),
}));
vi.mock('@/hooks/useUserPreferences', () => ({
  useUserPreferences: () => ({
    fixedExerciseSlugs: [],
    blockedExerciseSlugs: [],
    toggleExercisePin: vi.fn(),
    toggleExerciseBlock: vi.fn(),
  }),
}));
vi.mock('@/components/library/ExerciseCard', () => ({
  ExerciseCard: ({
    exercise,
    isAddedToWorkout,
    onAddToWorkout,
  }: {
    exercise: IExerciseDocument;
    isAddedToWorkout?: boolean;
    onAddToWorkout?: (slug: string) => void;
  }) => (
    <article>
      <strong>{exercise.nome_pt}</strong>
      {onAddToWorkout ? (
        <button
          type="button"
          aria-label={isAddedToWorkout ? `${exercise.nome_pt} já está na fila` : `Adicionar ${exercise.nome_pt} à fila`}
          disabled={isAddedToWorkout}
          onClick={() => onAddToWorkout(exercise.slug)}
        >
          {isAddedToWorkout ? 'Adicionado' : 'Adicionar'}
        </button>
      ) : null}
    </article>
  ),
}));
vi.mock('@/lib/game-toast', () => ({ showGameToast: vi.fn() }));
vi.mock('@/lib/sounds', () => ({ playUnlock: vi.fn() }));

const exercise = (slug: string, name: string): IExerciseDocument => ({
  id: slug,
  slug,
  nome: name,
  nome_pt: name,
  nivel: 1,
  musculo_principal: 'core',
  tempo_recomendado: 30,
  prioridade: 'B',
  modo: 'reps',
  ativo: true,
} as IExerciseDocument);

const selectedExercise: WorkoutQueueItem = {
  slug: 'plank',
  nome: 'Plank',
  nome_pt: 'Prancha',
  musculo_principal: 'core',
  tempo_recomendado: 30,
  modo: 'reps',
  series: 3,
  repeticoes: 12,
  descanso_seg: 30,
};

describe('ExerciseLibraryContent builder preview', () => {
  beforeEach(() => {
    mocks.useApp.mockReturnValue({
      exercises: [exercise('plank', 'Prancha'), exercise('side-plank', 'Prancha lateral')],
      muscleFilter: null,
      setMuscleFilter: vi.fn(),
      ensureExercises: vi.fn(async () => undefined),
      exercisesLoading: false,
      loadRecommendations: vi.fn(async () => true),
    });
  });

  it('replaces the intro with the selected queue and marks existing exercises as added', () => {
    const onRemoveFromQueue = vi.fn();
    render(
      <MemoryRouter>
        <ExerciseLibraryContent
          embedded
          onAddToWorkout={vi.fn()}
          selectedQueue={[selectedExercise]}
          onRemoveFromQueue={onRemoveFromQueue}
        />
      </MemoryRouter>,
    );

    const queueRegion = screen.getByRole('region', { name: 'Exercícios escolhidos para o treino' });
    const queue = within(queueRegion).getByRole('list', { name: 'Exercícios adicionados' });
    expect(within(queue).getByText('Prancha')).toBeInTheDocument();
    expect(screen.queryByText('Treine onde estiver')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Prancha já está na fila' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Adicionar Prancha lateral à fila' })).toBeEnabled();

    fireEvent.click(screen.getByRole('button', { name: 'Remover Prancha da fila' }));
    expect(onRemoveFromQueue).toHaveBeenCalledWith(0);
  });
});
