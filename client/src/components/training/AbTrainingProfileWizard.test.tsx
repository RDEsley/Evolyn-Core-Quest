import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AbTrainingProfileWizard } from './AbTrainingProfileWizard';

const mocks = vi.hoisted(() => ({
  updateAbTrainingProfileV2: vi.fn(),
  applyUser: vi.fn(),
  showGameToast: vi.fn(),
}));

vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({
    user: { id: 'qa-user', cosmeticos: { som_equipado: 'som_classico' } },
    applyUser: mocks.applyUser,
  }),
}));
vi.mock('@/lib/api', () => ({ ...mocks, updateMe: vi.fn() }));
vi.mock('@/lib/game-toast', () => ({ showGameToast: mocks.showGameToast }));
vi.mock('@/hooks/useLottieAsset', () => ({ useLottieAsset: () => null }));
vi.mock('@/hooks/useEnsureReminderPermission', () => ({
  useEnsureReminderPermission: () => ({
    permission: 'granted', capability: 'granted', canDeliverReminders: true,
    ensureCanEnableReminder: vi.fn(async () => true),
  }),
  reminderPermissionHint: () => null,
}));
vi.mock('@/lib/platform/native-runtime', () => ({
  actionHaptic: vi.fn(), errorHaptic: vi.fn(), selectionHaptic: vi.fn(), successHaptic: vi.fn(),
}));
vi.mock('@/lib/sounds', () => ({ playClick: vi.fn() }));

async function reachRestStep() {
  fireEvent.click(screen.getByRole('button', { name: 'Vamos lá!' }));
  fireEvent.click(screen.getByRole('radio', { name: /Moderado/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
  const days = screen.getByLabelText('Dias de treino');
  fireEvent.click(within(days).getByRole('button', { name: 'Seg' }));
  fireEvent.click(within(days).getByRole('button', { name: 'Qua' }));
  fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
  await screen.findByRole('heading', { name: 'Escolha seu descanso' });
}

describe('AbTrainingProfileWizard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.updateAbTrainingProfileV2.mockResolvedValue({ id: 'qa-user' });
  });

  it('keeps the chosen week when going back from the rest step', async () => {
    const onClose = vi.fn();
    render(<AbTrainingProfileWizard open firstVisit onClose={onClose} />);
    await reachRestStep();
    expect(screen.queryByText(/som do sistema/i)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Voltar' }));
    expect(within(screen.getByLabelText('Dias de treino')).getByRole('button', { name: 'Seg' })).toHaveAttribute('aria-pressed', 'true');
    expect(within(screen.getByLabelText('Dias de treino')).getByRole('button', { name: 'Qua' })).toHaveAttribute('aria-pressed', 'true');
    expect(onClose).not.toHaveBeenCalled();
  });

  it('finishes first setup through onReady without calling the stale cancel callback', async () => {
    const onReady = vi.fn();
    const onClose = vi.fn();
    render(<AbTrainingProfileWizard open firstVisit onReady={onReady} onClose={onClose} />);
    await reachRestStep();
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Começar' }));
    await waitFor(() => expect(onReady).toHaveBeenCalledOnce());
    expect(onClose).not.toHaveBeenCalled();
    expect(mocks.updateAbTrainingProfileV2).toHaveBeenCalledWith(expect.objectContaining({ training_days: [1, 3] }));
  });
});
