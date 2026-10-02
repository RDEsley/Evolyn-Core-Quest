import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ActiveWorkout, IExerciseDocument, LevelUpCelebration } from '@/types';
import { createWorkoutSnapshot, webWorkoutSessionStorage } from '@/lib/workout-session-storage';
import { TRAINING_MUSIC_TRACKS } from '@/features/training-music/training-music-tracks';
import { PlayerPage } from './PlayerPage';

const mocks = vi.hoisted(() => ({
  user: {
    id: 'player-user',
    preferencias: {
      som_habilitado: true,
      sfx_volume: 0.7,
      music_volume: 0.4,
      contagem_regressiva_habilitada: true,
      preset_favorito_id: 'keep-this-preference',
    },
  },
  music: {
    available: true,
    muted: false,
    playing: false,
    currentTrackId: null as string | null,
    currentLabel: null as string | null,
    blockedTrackIds: [] as string[],
    toggleMute: vi.fn(),
    togglePlayback: vi.fn(),
    next: vi.fn(),
    previous: vi.fn(),
    selectTrack: vi.fn(),
  },
  useTrainingMusic: vi.fn(),
  updateMe: vi.fn(async () => undefined),
  saveWorkoutFeedback: vi.fn(async () => undefined),
  ensureExercises: vi.fn(),
  exercises: [] as IExerciseDocument[],
  saveWorkout: vi.fn<(payload: unknown) => Promise<{ xp_ganho: number; abdoria_ganha: number; first_workout_today: boolean; history_id: string; level_up?: LevelUpCelebration }>>()
    .mockResolvedValue({ xp_ganho: 0, abdoria_ganha: 0, first_workout_today: false, history_id: 'saved-workout' }),
}));

vi.mock('@/hooks/useApp', () => ({
  useApp: () => ({
    saveWorkout: mocks.saveWorkout,
    exercises: mocks.exercises,
    ensureExercises: mocks.ensureExercises,
    history: [], stats: { streak_atual: 0 }, user: mocks.user, daySnapshot: null,
  }),
}));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: mocks.user }) }));
vi.mock('@/features/training-music/useTrainingMusic', () => ({ useTrainingMusic: mocks.useTrainingMusic }));
vi.mock('@/lib/api', () => ({
  updateMe: mocks.updateMe,
  getRecommendWorkout: vi.fn(),
  saveWorkoutFeedback: mocks.saveWorkoutFeedback,
}));
vi.mock('@/lib/platform/screen-awake', () => ({ keepScreenAwake: () => () => undefined }));
vi.mock('@/lib/platform/native-runtime', () => ({ actionHaptic: vi.fn(async () => undefined) }));
vi.mock('@/hooks/useExerciseMediaPreload', () => ({ useExerciseMediaPreload: vi.fn() }));
vi.mock('@/components/player/WorkoutScene', () => ({
  WorkoutScene: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  WorkoutCompanionLayer: () => null,
}));
vi.mock('@/components/exercises/ExerciseDemo', () => ({ ExerciseDemo: () => null }));
vi.mock('@/components/share/ShareCardTrigger', () => ({
  ShareCardTrigger: ({ className }: { className?: string }) => <button className={className}>Compartilhar</button>,
}));
vi.mock('@/lib/sounds', () => ({
  playClick: vi.fn(),
  playBeep: vi.fn(),
  playCompleteSet: vi.fn(),
  playRestStart: vi.fn(),
  playRestEnd: vi.fn(),
  playSideChange: vi.fn(),
  playTimerDone: vi.fn(),
  playWorkoutComplete: vi.fn(),
  setSoundSettings: vi.fn(),
}));

const workout = {
  treino_nome: 'Treino de revisão',
  treino_tipo: 'custom',
  queue: [{
    slug: 'crunch', nome: 'Crunch', musculo_principal: 'superior', tempo_recomendado: 30,
    modo: 'reps', series: 1, repeticoes: 10, descanso_seg: 20,
  }],
  config: { descanso_padrao_seg: 20 },
} satisfies ActiveWorkout;

function renderPlayer() {
  return render(
    <MemoryRouter initialEntries={[{ pathname: '/player', state: { resumingWorkout: true } }]}>
      <PlayerPage />
    </MemoryRouter>,
  );
}

describe('Player controls and music integration', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    sessionStorage.clear();
    mocks.user.preferencias.som_habilitado = true;
    mocks.user.preferencias.contagem_regressiva_habilitada = true;
    mocks.exercises = [];
    mocks.music.available = true;
    mocks.music.blockedTrackIds = [];
    mocks.useTrainingMusic.mockImplementation(() => mocks.music);
    webWorkoutSessionStorage.write(createWorkoutSnapshot(workout, mocks.user.id));
  });

  it('applies the current master sound toggle to music and its playlist immediately', () => {
    renderPlayer();
    expect(mocks.useTrainingMusic).toHaveBeenLastCalledWith(true, 0.4, true);

    fireEvent.click(screen.getByRole('button', { name: 'Silenciar sons' }));
    expect(mocks.useTrainingMusic).toHaveBeenLastCalledWith(true, 0.4, false);
    expect(screen.getByRole('button', { name: 'Retomar música do treino' })).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: 'Abrir playlist completa' }));
    expect(screen.getByRole('button', { name: 'Tocar música' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Fechar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Ativar sons' }));
    expect(mocks.useTrainingMusic).toHaveBeenLastCalledWith(true, 0.4, true);
    expect(screen.getByRole('button', { name: 'Retomar música do treino' })).toBeEnabled();
  });

  it('allows a muted profile to enable music using the master sound toggle', () => {
    mocks.user.preferencias.som_habilitado = false;
    renderPlayer();
    expect(mocks.useTrainingMusic).toHaveBeenLastCalledWith(true, 0.4, false);
    fireEvent.click(screen.getByRole('button', { name: 'Ativar sons' }));
    expect(mocks.useTrainingMusic).toHaveBeenLastCalledWith(true, 0.4, true);
    expect(screen.getByRole('button', { name: 'Retomar música do treino' })).toBeEnabled();
  });

  it('keeps the playlist accessible so all blocked tracks can be allowed again', () => {
    mocks.music.available = false;
    mocks.music.blockedTrackIds = TRAINING_MUSIC_TRACKS.map((track) => track.id);
    renderPlayer();
    expect(screen.getByRole('button', { name: 'Retomar música do treino' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Abrir playlist completa' }));
    expect(screen.getByRole('dialog', { name: 'Músicas do treino' })).toBeInTheDocument();
    const first = TRAINING_MUSIC_TRACKS[0]!;
    fireEvent.click(screen.getByRole('button', { name: `Permitir ${first.label} no treino` }));
    expect(JSON.parse(localStorage.getItem('evolyn:training-music-blocked-tracks:v1')!))
      .toEqual(TRAINING_MUSIC_TRACKS.slice(1).map((track) => track.id));
  });

  it('persists only the preferences changed by the player when leaving', () => {
    const { unmount } = renderPlayer();
    fireEvent.click(screen.getByRole('button', { name: 'Silenciar sons' }));
    fireEvent.click(screen.getByRole('button', { name: 'Desativar contagem regressiva antes dos exercícios' }));
    unmount();
    expect(mocks.updateMe).toHaveBeenCalledExactlyOnceWith({
      preferencias: { som_habilitado: false, contagem_regressiva_habilitada: false },
    });
  });

  it('locks document scrolling throughout the player and releases its own lock on unmount', () => {
    const { unmount } = renderPlayer();
    expect(document.documentElement).toHaveClass('workout-player-open');
    expect(document.body).toHaveClass('workout-player-open');
    fireEvent.click(screen.getByRole('button', { name: 'Abrir playlist completa' }));
    expect(document.body.style.overflow).toBe('hidden');
    fireEvent.click(screen.getByRole('button', { name: 'Fechar' }));
    expect(document.documentElement).toHaveClass('workout-player-open');
    unmount();
    expect(document.documentElement).not.toHaveClass('workout-player-open');
    expect(document.body).not.toHaveClass('workout-player-open');
    expect(document.body.style.overflow).toBe('');
  });

  it('keeps rest adjustment, restart, skip and pause controls usable in the compact dock', () => {
    const twoSets = { ...workout, queue: [{ ...workout.queue[0]!, series: 2 }] };
    mocks.exercises = [{ slug: 'crunch', nome: 'Crunch' } as IExerciseDocument];
    webWorkoutSessionStorage.write(createWorkoutSnapshot(twoSets, mocks.user.id));
    const { container } = renderPlayer();
    const dock = within(container.querySelector('.game-player-actions')! as HTMLElement);

    fireEvent.click(dock.getByRole('button', { name: 'Iniciar série 1' }));
    fireEvent.click(dock.getByRole('button', { name: 'Série concluída' }));
    expect(screen.getByText('Prepare-se para Crunch · série 2')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Mais 5 segundos' }));
    expect(screen.getByText('0:25')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Menos 5 segundos' }));
    expect(screen.getByText('0:20')).toBeInTheDocument();
    expect(dock.getByRole('button', { name: 'Reiniciar cronômetro de descanso' })).toBeInTheDocument();
    expect(dock.getByRole('button', { name: 'Pular descanso' })).toBeInTheDocument();

    fireEvent.click(dock.getByRole('button', { name: 'Pausar descanso' }));
    const pause = within(screen.getByRole('dialog', { name: 'Crunch' }));
    expect(pause.getByRole('button', { name: 'Reiniciar descanso' })).toBeInTheDocument();
    expect(pause.getByRole('button', { name: 'Sair do treino' })).toBeInTheDocument();
    fireEvent.click(pause.getByRole('button', { name: 'Retomar' }));
    fireEvent.click(dock.getByRole('button', { name: 'Pular descanso' }));
    expect(dock.getByRole('button', { name: 'Iniciar série 2' })).toBeInTheDocument();
  });

  it('preserves side change actions and timed countdown after reorganizing the stage', () => {
    vi.useFakeTimers();
    try {
      const timed = {
        ...workout,
        queue: [{ ...workout.queue[0]!, modo: 'tempo' as const, tempo_seg: 30, laterality: 'per_side' as const }],
      };
      webWorkoutSessionStorage.write(createWorkoutSnapshot(timed, mocks.user.id));
      const { container, unmount } = renderPlayer();
      const dock = within(container.querySelector('.game-player-actions')! as HTMLElement);
      fireEvent.click(dock.getByRole('button', { name: 'Iniciar série 1 · esquerdo' }));
      expect(screen.getByText('Prepare-se...')).toBeInTheDocument();
      for (let tick = 0; tick < 3; tick++) act(() => { vi.advanceTimersByTime(800); });
      expect(dock.getByRole('button', { name: 'Pausar exercício' })).toBeInTheDocument();
      act(() => { vi.advanceTimersByTime(30000); });
      expect(screen.getByText('Troque de lado')).toBeInTheDocument();
      expect(dock.getByRole('button', { name: 'Pausar' })).toBeInTheDocument();
      fireEvent.click(dock.getByRole('button', { name: 'Já troquei' }));
      expect(dock.getByRole('button', { name: 'Iniciar série 1 · direito' })).toBeInTheDocument();
      unmount();
    } finally {
      vi.useRealTimers();
    }
  });

  it('finishes a repetitions session and records only the completed set', async () => {
    renderPlayer();
    fireEvent.click(screen.getAllByRole('button', { name: 'Iniciar série 1' }).at(-1)!);
    fireEvent.click(screen.getByRole('button', { name: 'Série concluída' }));
    expect(await screen.findByRole('heading', { name: 'TREINO CONCLUÍDO!' })).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Continuar' })).toBeInTheDocument();
    expect(mocks.saveWorkout).toHaveBeenCalledOnce();
    expect(mocks.saveWorkout.mock.calls[0]?.[0]).toMatchObject({
      exercicios: [{ slug: 'crunch', series: 1, repeticoes_realizadas: 10 }],
    });
    expect(mocks.useTrainingMusic).toHaveBeenLastCalledWith(false, 0.4, true);
  });

  it('keeps completion actions in the summary and saves optional feedback from its own dialog', async () => {
    mocks.saveWorkout.mockResolvedValueOnce({
      xp_ganho: 30,
      abdoria_ganha: 8,
      first_workout_today: true,
      history_id: 'saved-workout',
      level_up: { level_anterior: 2, level_novo: 3 },
    });
    const { container } = renderPlayer();
    fireEvent.click(screen.getAllByRole('button', { name: 'Iniciar série 1' }).at(-1)!);
    fireEvent.click(screen.getByRole('button', { name: 'Série concluída' }));
    expect(await screen.findByText('Subiu para o nível 3!')).toBeInTheDocument();
    const summary = within(container.querySelector('.game-victory--summary')! as HTMLElement);
    expect(summary.getByRole('button', { name: 'Compartilhar' })).toBeInTheDocument();
    expect(summary.getByRole('button', { name: 'Continuar' })).toBeInTheDocument();
    expect(summary.queryByRole('group', { name: 'Como foi o esforço? (opcional)' })).not.toBeInTheDocument();

    fireEvent.click(summary.getByRole('button', { name: 'Avaliar esforço e dor do treino (opcional)' }));
    const feedback = within(screen.getByRole('dialog', { name: 'Avaliar treino' }));
    await act(async () => { fireEvent.click(feedback.getByRole('button', { name: 'Adequado' })); });
    expect(mocks.saveWorkoutFeedback).toHaveBeenLastCalledWith({
      workout_history_id: 'saved-workout', effort: 'adequate', pain_reported: false,
    });
    await act(async () => { fireEvent.click(feedback.getByRole('button', { name: 'Sim' })); });
    expect(mocks.saveWorkoutFeedback).toHaveBeenLastCalledWith({
      workout_history_id: 'saved-workout', effort: 'adequate', pain_reported: true,
    });
    expect(feedback.getByText('Feedback salvo.')).toBeInTheDocument();
    fireEvent.click(feedback.getByRole('button', { name: 'Voltar ao resumo' }));
    expect(screen.queryByRole('dialog', { name: 'Avaliar treino' })).not.toBeInTheDocument();
    expect(summary.getByRole('button', { name: 'Avaliar esforço e dor do treino (opcional)' }))
      .toHaveTextContent('Avaliação salva');
    fireEvent.click(summary.getByRole('button', { name: 'Avaliar esforço e dor do treino (opcional)' }));
    const reopened = within(screen.getByRole('dialog', { name: 'Avaliar treino' }));
    expect(reopened.getByRole('button', { name: 'Adequado' })).toHaveAttribute('aria-pressed', 'true');
    expect(reopened.getByRole('button', { name: 'Sim' })).toHaveAttribute('aria-pressed', 'true');
  });
});
