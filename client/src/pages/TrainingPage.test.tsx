import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { DragEndEvent } from '@dnd-kit/core';
import type { IExerciseDocument, IWorkoutPresetDocument, SavedWorkoutPreset, TreinoSugerido, WorkoutQueueItem } from '@/types';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TrainingPage } from './TrainingPage';

const confirmation = vi.hoisted(() => ({ confirmAction: vi.fn(async () => true) }));
vi.mock('@/context/confirmation-dialog-context', () => ({ useConfirmation: () => confirmation }));
import { showGameToast } from '@/lib/game-toast';

const mocks = vi.hoisted(() => ({
  loadingStyle: 'evolyn' as 'evolyn' | 'legacy',
  useApp: vi.fn(),
  useAuth: vi.fn(),
  useUserPreferences: vi.fn(),
  getPresets: vi.fn(),
  getRecommendWorkout: vi.fn(),
  updateAbTrainingProfileV2: vi.fn(),
  navigate: vi.fn(),
}));

vi.mock('@/config/system-loading', () => ({
  get SYSTEM_LOADING_STYLE() { return mocks.loadingStyle; },
}));
vi.mock('@/components/ui/PageLoader', () => ({
  PageLoader: () => <div role="status">Carregando página</div>,
}));
vi.mock('@/hooks/useApp', () => ({ useApp: mocks.useApp }));
vi.mock('@/hooks/useAuth', () => ({ useAuth: mocks.useAuth }));
vi.mock('@/hooks/useUserPreferences', () => ({ useUserPreferences: mocks.useUserPreferences }));
vi.mock('@/lib/api', () => ({
  getPresets: mocks.getPresets,
  getRecommendWorkout: mocks.getRecommendWorkout,
  updateAbTrainingProfileV2: mocks.updateAbTrainingProfileV2,
}));
vi.mock('@/lib/game-toast', () => ({ showGameToast: vi.fn() }));
vi.mock('@/lib/platform/native-runtime', () => ({ actionHaptic: vi.fn(async () => undefined) }));
vi.mock('@/components/ui/GameButton', () => ({
  GameButton: ({ children, onClick, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement>) => (
    <button type="button" onClick={onClick} {...props}>{children}</button>
  ),
}));
vi.mock('@/components/ui/GamePageHeader', () => ({
  GamePageHeader: ({ title }: { title: string }) => <h1>{title}</h1>,
}));
vi.mock('@/components/builder/TrainPresetSection', () => ({
  TrainPresetSection: ({ suggestedWorkout }: { suggestedWorkout: TreinoSugerido | null }) => (
    <section aria-label="Treino recomendado">{suggestedWorkout?.nome}</section>
  ),
}));
vi.mock('@/components/library/LibraryBuilderTab', () => ({
  LibraryBuilderTab: ({
    onAddToWorkout,
    selectedQueue,
  }: {
    onAddToWorkout: (slug: string) => void;
    selectedQueue: WorkoutQueueItem[];
  }) => (
    <div>
      <button type="button" onClick={() => onAddToWorkout('plank')}>Adicionar prancha (teste)</button>
      <ol aria-label="Fila selecionada na biblioteca">
        {selectedQueue.map((item, index) => <li key={`${item.slug}-${index}`}>{item.slug}</li>)}
      </ol>
    </div>
  ),
}));
vi.mock('@/components/builder/WorkoutQueueList', () => ({
  WorkoutQueueList: ({
    queue,
    sortableIds,
    onDragEnd,
  }: {
    queue: WorkoutQueueItem[];
    sortableIds: string[];
    onDragEnd: (event: DragEndEvent) => void;
  }) => (
    <div>
      <h2>Sequência do treino</h2>
      <ol aria-label="Fila de exercícios">
        {queue.map((item) => <li key={item.slug}>{item.slug}</li>)}
      </ol>
      {sortableIds.length > 1 ? (
        <button
          type="button"
          onClick={() => onDragEnd({
            active: { id: sortableIds[0] },
            over: { id: sortableIds[1] },
          } as DragEndEvent)}
        >
          Reordenar fila de teste
        </button>
      ) : null}
    </div>
  ),
}));
vi.mock('@/components/builder/BuilderSkeleton', () => ({ BuilderSkeleton: () => <p>Carregando</p> }));
vi.mock('@/components/training/AbTrainingProfileWizard', () => ({
  AbTrainingProfileWizard: () => null,
}));
vi.mock('@/components/training/CoreJourneySection', () => ({
  CoreJourneySection: () => <div>Jornada</div>,
}));
vi.mock('@/components/dashboard/MuscleBarChart', () => ({
  MuscleBarChart: () => <div>Equilíbrio</div>,
}));

const recommendation: TreinoSugerido = {
  preset_id: 'preset-a',
  ciclo_id: 'A',
  nome: 'Recomendado hoje',
  descricao: 'Sessão inicial',
  total_exercicios: 2,
  exercicios: [
    { slug: 'plank', nome: 'Prancha', series: 3, modo: 'reps', repeticoes: 12, descanso_seg: 30 },
    { slug: 'deadbug', nome: 'Dead bug', series: 3, modo: 'reps', repeticoes: 12, descanso_seg: 30 },
  ],
  primeiro_exercicio: 'Prancha',
};

const replacement: TreinoSugerido = {
  ...recommendation,
  preset_id: 'preset-b',
  nome: 'Nova variação',
  exercicios: [
    { slug: 'side-plank', nome: 'Prancha lateral', series: 3, modo: 'reps', repeticoes: 10, descanso_seg: 30 },
  ],
};

const exercise = (slug: string): IExerciseDocument => ({
  id: slug,
  slug,
  nome: slug,
  nome_pt: slug,
  nivel: 1,
  musculo_principal: 'core',
  tempo_recomendado: 30,
  prioridade: 'B',
  modo: 'reps',
  ativo: true,
  media: {} as IExerciseDocument['media'],
  repeticoes_iniciante: 12,
  repeticoes_intermediario: 12,
  repeticoes_avancado: 12,
  tempo_seg_iniciante: 30,
  tempo_seg_intermediario: 30,
  tempo_seg_avancado: 30,
  descanso_seg_iniciante: 30,
  descanso_seg_intermediario: 30,
  descanso_seg_avancado: 30,
});

const preset = (id: string): IWorkoutPresetDocument => ({
  id,
  nome: id,
  nivel: 'iniciante',
  objetivo: 'definicao',
  ciclo_id: 'A',
  descricao: '',
  recomendado: true,
  exercicios: [],
});

const createAppContext = (overrides: Record<string, unknown> = {}) => ({
  exercises: [exercise('plank'), exercise('deadbug'), exercise('side-plank')],
  customWorkout: [],
  customWorkoutName: 'Meu treino',
  savedWorkouts: [],
  stats: { treino_sugerido: recommendation, musculos_semana: [] },
  history: [],
  ensureHistory: vi.fn(async () => undefined),
  loadRecommendations: vi.fn(async () => true),
  setCustomWorkout: vi.fn(),
  setCustomWorkoutName: vi.fn(),
  saveWorkoutPreset: vi.fn(async (preset: SavedWorkoutPreset) => Boolean(preset.id)),
  purchaseSavedWorkoutSlot: vi.fn(async () => ({ status: 'purchased', slot: 2, amount: 1000, currency: 'golden_leaves', balance_after: 9000, workout_slots: 2 })),
  getRepSchemes: vi.fn(() => []),
  addRepScheme: vi.fn(() => []),
  selectedRepSchemeIds: {},
  setSelectedRepSchemeId: vi.fn(),
  flushPendingUserDados: vi.fn(async () => undefined),
  exercisesLoading: false,
  loading: false,
  ensureExercises: vi.fn(async () => undefined),
  user: {
    id: 'isolated-test-user',
    nivel: 'iniciante',
    objetivo: 'definicao',
    preferencias: { descanso_padrao_seg: 30 },
    plano_treino: null,
  },
  ...overrides,
});

describe('TrainingPage recommendation flow', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.loadingStyle = 'evolyn';
    confirmation.confirmAction.mockReset().mockResolvedValue(true);
    localStorage.removeItem('evolyn:treino-tab');
    Element.prototype.scrollIntoView = vi.fn();
    mocks.navigate.mockReset();
    mocks.getPresets.mockResolvedValue([preset('preset-a'), preset('preset-b')]);
    mocks.getRecommendWorkout.mockResolvedValue(replacement);
    mocks.useAuth.mockReturnValue({
      user: {
        id: 'isolated-test-user',
        nivel: 'iniciante',
        objetivo: 'definicao',
        preferencias: { descanso_padrao_seg: 30 },
        ab_training_profile_v2: {
          mode: 'preset',
          intensity: 'moderado',
          experience: 'iniciante',
          training_days: [1, 3],
          rest_seconds: 30,
          custom: null,
        },
      },
      applyUser: vi.fn(),
    });
    mocks.useUserPreferences.mockReturnValue({
      fixedExerciseSlugs: [],
      blockedExerciseSlugs: [],
      fixedWorkoutIds: [],
      blockedWorkoutIds: [],
      toggleExercisePin: vi.fn(),
      toggleExerciseBlock: vi.fn(),
    });
    mocks.useApp.mockReturnValue(createAppContext());
  });

  it('uses the system loader only while the initial training data is pending', async () => {
    mocks.useApp.mockReturnValue(createAppContext({ loading: true }));
    const { rerender } = render(<MemoryRouter><TrainingPage /></MemoryRouter>);

    expect(screen.getByRole('status')).toHaveTextContent('Carregando página');
    expect(screen.queryByText('Carregando')).not.toBeInTheDocument();

    mocks.useApp.mockReturnValue(createAppContext());
    rerender(<MemoryRouter><TrainingPage /></MemoryRouter>);

    expect(await screen.findByRole('heading', { name: 'Treino' })).toBeInTheDocument();
    expect(screen.queryByText('Carregando página')).not.toBeInTheDocument();
  });

  it('keeps the previous training skeleton available in legacy loading mode', async () => {
    mocks.loadingStyle = 'legacy';
    mocks.useApp.mockReturnValue(createAppContext({ loading: true }));
    render(<MemoryRouter><TrainingPage /></MemoryRouter>);

    expect(await screen.findByText('Carregando')).toBeInTheDocument();
    expect(screen.queryByText('Carregando página')).not.toBeInTheDocument();
  });

  it('replaces the recommendation and the queue after Trocar treino', async () => {
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true);

    render(
      <MemoryRouter initialEntries={['/treino?preset=preset-a']}>
        <TrainingPage />
      </MemoryRouter>,
    );

    await screen.findByRole('button', { name: 'Trocar treino' });
    expect(screen.getByText('plank')).toBeInTheDocument();
    expect(screen.getByText('deadbug')).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Sequência do treino' }).compareDocumentPosition(
        screen.getByText('Intensidade do plano'),
      ) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).not.toBe(0);

    fireEvent.click(screen.getByRole('button', { name: 'Trocar treino' }));

    await waitFor(() => expect(screen.getByText('side-plank')).toBeInTheDocument());
    expect(mocks.getRecommendWorkout).toHaveBeenCalledWith(expect.objectContaining({
      shuffle: true,
      excludePresetId: 'preset-a',
      shuffleSeed: expect.any(String),
    }));
    expect(screen.getByText('Nova variação')).toBeInTheDocument();
    expect(confirmSpy).not.toHaveBeenCalled();
  });

  it('retries bounded identical candidates and reports success only after a real variation', async () => {
    mocks.getRecommendWorkout
      .mockResolvedValueOnce(recommendation)
      .mockResolvedValueOnce(replacement);
    render(<MemoryRouter initialEntries={['/treino?preset=preset-a']}><TrainingPage /></MemoryRouter>);
    await screen.findByRole('button', { name: 'Trocar treino' });

    fireEvent.click(screen.getByRole('button', { name: 'Trocar treino' }));

    await waitFor(() => expect(screen.getByText('Nova variação')).toBeInTheDocument());
    expect(mocks.getRecommendWorkout).toHaveBeenCalledTimes(2);
    expect(mocks.getRecommendWorkout.mock.calls[0][0]?.shuffleSeed)
      .not.toBe(mocks.getRecommendWorkout.mock.calls[1][0]?.shuffleSeed);
    expect(showGameToast).toHaveBeenCalledWith('Nova variação do treino selecionada.', { variant: 'success' });
  });

  it('does not claim a successful swap when all three candidates repeat the current queue', async () => {
    mocks.getRecommendWorkout.mockResolvedValue(recommendation);
    render(<MemoryRouter initialEntries={['/treino?preset=preset-a']}><TrainingPage /></MemoryRouter>);
    await screen.findByRole('button', { name: 'Trocar treino' });

    fireEvent.click(screen.getByRole('button', { name: 'Trocar treino' }));

    await waitFor(() => expect(showGameToast).toHaveBeenCalledWith(
      'Não encontramos outra variação compatível com suas preferências agora.',
      { variant: 'info' },
    ));
    expect(mocks.getRecommendWorkout).toHaveBeenCalledTimes(3);
    expect(showGameToast).not.toHaveBeenCalledWith('Nova variação do treino selecionada.', { variant: 'success' });
    expect(screen.getByText('plank')).toBeInTheDocument();
    expect(screen.getByText('deadbug')).toBeInTheDocument();
  });

  it('keeps edited queue changes when the user cancels a swap', async () => {
    confirmation.confirmAction.mockResolvedValueOnce(false);

    render(
      <MemoryRouter initialEntries={['/treino?preset=preset-a']}>
        <TrainingPage />
      </MemoryRouter>,
    );

    await screen.findByRole('button', { name: 'Reordenar fila de teste' });
    fireEvent.click(screen.getByRole('button', { name: 'Reordenar fila de teste' }));
    expect(screen.getByRole('list', { name: 'Fila de exercícios' }).textContent).toBe('deadbugplank');

    fireEvent.click(screen.getByRole('button', { name: 'Trocar treino' }));

    expect(confirmation.confirmAction).toHaveBeenCalledWith(expect.objectContaining({
      title: 'Trocar treino?',
      variant: 'destructive',
    }));
    expect(mocks.getRecommendWorkout).not.toHaveBeenCalled();
    expect(screen.getByRole('list', { name: 'Fila de exercícios' }).textContent).toBe('deadbugplank');
  });

  it('uses the sticky Treinos action to save through the existing save flow', async () => {
    const saveWorkoutPreset = vi.fn(async (preset: SavedWorkoutPreset) => Boolean(preset.id));
    mocks.useApp.mockReturnValue(createAppContext({ saveWorkoutPreset }));

    render(
      <MemoryRouter initialEntries={['/treino?preset=preset-a']}>
        <TrainingPage />
      </MemoryRouter>,
    );

    await screen.findByRole('button', { name: 'Trocar treino' });
    fireEvent.click(screen.getByRole('button', { name: 'Criar treino' }));

    await screen.findByRole('tabpanel', { name: 'Treinos' });
    const queue = screen.getByRole('list', { name: 'Fila de exercícios' });
    expect(queue).toBeEmptyDOMElement();
    expect(screen.getByLabelText('Nome do treino')).toHaveValue('');
    expect(screen.queryByText('Mais espaço para treinar')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Salvar treino' })).toBeDisabled();
    fireEvent.click(await screen.findByRole('button', { name: /^plank/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Adicionar ao treino' }));

    const saveButton = await screen.findByRole('button', { name: 'Salvar treino' });
    expect(screen.queryByRole('button', { name: 'Treinar' })).not.toBeInTheDocument();
    fireEvent.click(saveButton);

    const dialog = await screen.findByRole('dialog', { name: 'Salvar treino' });
    const nameInput = dialog.querySelector('input');
    expect(nameInput).not.toBeNull();
    fireEvent.change(nameInput!, { target: { value: 'Meu treino de teste' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Salvar treino' }));

    await waitFor(() => expect(saveWorkoutPreset).toHaveBeenCalledOnce());
    expect(saveWorkoutPreset.mock.calls[0][0]).toMatchObject({
      nome: 'Meu treino de teste',
      queue: expect.arrayContaining([expect.objectContaining({ slug: 'plank' })]),
    });
  });

  it('requires a server purchase before creating a second saved workout and keeps the queue visible', async () => {
    const saved: SavedWorkoutPreset = {
      id: 'saved-home',
      nome: 'Treino atual',
      queue: [{ slug: 'plank', nome: 'Prancha', musculo_principal: 'core', tempo_recomendado: 30, modo: 'reps', series: 3, repeticoes: 12, descanso_seg: 30 }],
      descanso_padrao_seg: 30,
      savedAt: '2026-09-30T00:00:00.000Z',
    };
    const purchaseSavedWorkoutSlot = vi.fn(async () => ({
      status: 'purchased' as const,
      slot: 2,
      currency: 'golden_leaves' as const,
      amount: 1000 as const,
      balance_after: 4000,
      workout_slots: 2,
    }));
    mocks.useApp.mockReturnValue(createAppContext({
      savedWorkouts: [saved],
      purchaseSavedWorkoutSlot,
      user: { id: 'isolated-test-user', saved_workout_slots: 1, gems: 5000 },
    }));

    render(<MemoryRouter initialEntries={['/treino']}><TrainingPage /></MemoryRouter>);
    await screen.findByRole('button', { name: 'Trocar treino' });
    fireEvent.click(screen.getByRole('button', { name: 'Criar treino' }));
    await screen.findByRole('tabpanel', { name: 'Treinos' });
    fireEvent.click(screen.getByText('Treino atual').closest('button')!);

    expect(screen.getByRole('button', { name: 'Novo treino' })).toBeInTheDocument();
    expect(screen.queryByText('Mais espaço para treinar')).not.toBeInTheDocument();
    const savedCount = screen.getByRole('region', { name: 'Treinos salvos' })
      .querySelector('.training-saved-workouts__count');
    expect(savedCount).toHaveTextContent('1 exercício');
    fireEvent.click(screen.getByRole('button', { name: 'Novo treino' }));

    await waitFor(() => expect(confirmation.confirmAction).toHaveBeenCalledWith(expect.objectContaining({
      title: 'Liberar o slot 2?',
      description: expect.stringContaining('1\u00a0000 Folhas Douradas'),
    })));
    await waitFor(() => expect(purchaseSavedWorkoutSlot).toHaveBeenCalledOnce());
    await waitFor(() => expect(screen.getByRole('list', { name: 'Fila de exercícios' })).toBeEmptyDOMElement());
    expect(screen.getByLabelText('Nome do treino')).toHaveValue('');
  });

  it('keeps the sequence and retries a failed save with the same preset id', async () => {
    const saveWorkoutPreset = vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    mocks.useApp.mockReturnValue(createAppContext({ saveWorkoutPreset }));

    render(
      <MemoryRouter initialEntries={['/treino?preset=preset-a']}>
        <TrainingPage />
      </MemoryRouter>,
    );

    await screen.findByRole('button', { name: 'Trocar treino' });
    fireEvent.click(screen.getByRole('button', { name: 'Criar treino' }));
    await screen.findByRole('tabpanel', { name: 'Treinos' });
    fireEvent.click(await screen.findByRole('button', { name: /^plank/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Adicionar ao treino' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Salvar treino' }));
    const dialog = await screen.findByRole('dialog', { name: 'Salvar treino' });
    fireEvent.change(dialog.querySelector('input')!, { target: { value: 'Core QA' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Salvar treino' }));

    await within(dialog).findByRole('alert');
    expect(screen.getByRole('list', { name: 'Fila de exercícios' })).toHaveTextContent('plank');
    expect(saveWorkoutPreset).toHaveBeenCalledOnce();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Tentar novamente' }));
    await waitFor(() => expect(saveWorkoutPreset).toHaveBeenCalledTimes(2));
    expect(saveWorkoutPreset.mock.calls[1][0].id).toBe(saveWorkoutPreset.mock.calls[0][0].id);
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Salvar treino' })).not.toBeInTheDocument());
  });

  it('shows the three-workout limit without offering an invalid extra slot', async () => {
    const savedWorkouts: SavedWorkoutPreset[] = Array.from({ length: 3 }, (_, index) => ({
      id: `saved-${index}`, nome: `Treino ${index + 1}`, queue: [],
      descanso_padrao_seg: 30, savedAt: '2026-09-30T00:00:00.000Z',
    }));
    mocks.useApp.mockReturnValue(createAppContext({
      savedWorkouts,
      user: { id: 'isolated-test-user', saved_workout_slots: 3, gems: 5000 },
    }));
    render(<MemoryRouter initialEntries={['/treino']}><TrainingPage /></MemoryRouter>);
    fireEvent.click(screen.getByRole('tab', { name: 'Treinos' }));
    await screen.findByRole('tabpanel', { name: 'Treinos' });
    expect(screen.getByText('Os 3 treinos estão preenchidos. Selecione um para editar.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Novo treino' })).not.toBeInTheDocument();
    expect(screen.queryByText('Mais espaço para treinar')).not.toBeInTheDocument();
  });

  it('keeps the library selection visible and rejects duplicate exercises before saving', async () => {
    mocks.useApp.mockReturnValue(createAppContext({
      stats: { treino_sugerido: null, musculos_semana: [] },
    }));
    render(
      <MemoryRouter initialEntries={['/treino?tab=library']}>
        <TrainingPage />
      </MemoryRouter>,
    );

    const addButton = await screen.findByRole('button', { name: 'Adicionar prancha (teste)' });
    fireEvent.click(addButton);
    fireEvent.click(addButton);

    const selection = await screen.findByRole('list', { name: 'Fila selecionada na biblioteca' });
    expect(within(selection).getAllByRole('listitem')).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Salvar treino' })).toBeEnabled();
  });
});
