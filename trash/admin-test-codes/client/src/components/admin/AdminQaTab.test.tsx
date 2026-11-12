import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminQaTab } from './AdminQaTab';

const mocks = vi.hoisted(() => ({
  execute: vi.fn(),
  feedback: vi.fn(),
  refresh: vi.fn(),
  applyUser: vi.fn(),
  navigate: vi.fn(),
}));

vi.mock('react-router-dom', () => ({ useNavigate: () => mocks.navigate }));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'admin-test', role: 'admin' }, applyUser: mocks.applyUser }) }));
vi.mock('@/hooks/useApp', () => ({ useApp: () => ({ refresh: mocks.refresh }) }));
vi.mock('@/lib/api/admin', () => ({ executeAdminTestCode: mocks.execute }));
vi.mock('@/lib/admin-test-feedback', () => ({ applyAdminTestCodeResult: mocks.feedback }));
vi.mock('@/lib/game-toast', () => ({ showGameToast: vi.fn() }));

describe('AdminQaTab', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.execute.mockResolvedValue({ status: 'ok' });
    mocks.feedback.mockReturnValue('Ação concluída.');
  });

  it('groups supported actions with explicit labels and no code entry', async () => {
    render(<AdminQaTab />);
    expect(screen.getByRole('heading', { name: 'Progressão' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Dia e missões' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'MyPlant' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Economia' })).toBeInTheDocument();
    expect(screen.queryByText('Executar teste')).not.toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Adicionar 100 Folhas' }));
    await waitFor(() => expect(mocks.execute).toHaveBeenCalledWith('folhas', expect.any(String)));
  });

  it('requires a clear confirmation before resetting today', async () => {
    render(<AdminQaTab />);
    fireEvent.click(screen.getByRole('button', { name: 'Revisar reset de hoje' }));
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    expect(mocks.execute).not.toHaveBeenCalled();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Resetar dados de hoje' }));
    await waitFor(() => expect(mocks.execute).toHaveBeenCalledWith('reset', expect.any(String)));
  });
});
