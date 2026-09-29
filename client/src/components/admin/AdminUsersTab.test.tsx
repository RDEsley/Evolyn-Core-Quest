import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminUsersTab } from './AdminUsersTab';

const mocks = vi.hoisted(() => ({ getAdminUsers: vi.fn(), patchAdminUser: vi.fn() }));

vi.mock('@/lib/api/admin', () => ({ getAdminUsers: mocks.getAdminUsers, patchAdminUser: mocks.patchAdminUser }));
vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({ user: { id: 'admin-id', role: 'admin', nome: 'Admin QA' } }),
}));
vi.mock('@/lib/game-toast', () => ({ showGameToast: vi.fn() }));

const admin = {
  id: 'admin-id', nome: 'Admin QA', email: 'admin@example.test', tag: 'qa', role: 'admin' as const,
  coins: 0, gems: 0, nivel_xp: 0, streak_atual: 0, banimento: null, is_guest: false,
  created_at: '2026-09-01T12:00:00.000Z',
};

describe('AdminUsersTab', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getAdminUsers.mockImplementation(async (query: string) => ({
      users: query ? [] : [admin], page: 0, hasMore: false,
    }));
    mocks.patchAdminUser.mockResolvedValue({ user: admin });
  });

  it('debounces and sends search to the server', async () => {
    render(<AdminUsersTab />);
    await waitFor(() => expect(mocks.getAdminUsers).toHaveBeenCalledWith('', 0));

    const search = screen.getByLabelText('Buscar por nome, e-mail ou tag');
    fireEvent.change(search, { target: { value: 'r' } });
    fireEvent.change(search, { target: { value: 'ri' } });
    fireEvent.change(search, { target: { value: 'richard' } });
    expect(mocks.getAdminUsers).toHaveBeenCalledTimes(1);

    await act(async () => new Promise((resolve) => setTimeout(resolve, 350)));
    await waitFor(() => expect(mocks.getAdminUsers).toHaveBeenCalledTimes(2));
    expect(mocks.getAdminUsers).toHaveBeenLastCalledWith('richard', 0);
    expect(await screen.findByText('Nenhum usuário encontrado.')).toBeInTheDocument();
  });

  it('does not offer self role changes from the account editor', async () => {
    render(<AdminUsersTab />);
    fireEvent.click(await screen.findByRole('button', { name: 'Ver detalhes de Admin QA' }));
    fireEvent.click(screen.getByRole('button', { name: 'Editar conta' }));

    expect(screen.getByRole('button', { name: 'Jogador' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Moderador' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Admin' })).toBeDisabled();
    expect(mocks.patchAdminUser).not.toHaveBeenCalled();
  });
});
