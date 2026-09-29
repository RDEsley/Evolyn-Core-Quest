import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminPage } from './AdminPage';

const mocks = vi.hoisted(() => ({
  getAdminOverview: vi.fn(),
  getAdminUsers: vi.fn(),
  getAdminReports: vi.fn(),
  getAdminSupport: vi.fn(),
  getAdminRatings: vi.fn(),
}));

vi.mock('@/lib/api/admin', () => ({
  getAdminOverview: mocks.getAdminOverview,
  getAdminUsers: mocks.getAdminUsers,
  getAdminReports: mocks.getAdminReports,
  getAdminSupport: mocks.getAdminSupport,
  getAdminRatings: mocks.getAdminRatings,
}));
vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({ user: { id: 'admin-id', role: 'admin', nome: 'Admin QA' }, applyUser: vi.fn() }),
}));

const overview = {
  ratings_count: 0,
  ratings_distribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
  media_estrelas: null,
  total_usuarios: 42,
  pending_reports: 2,
  pending_support: 3,
  checked_at: '2026-09-28T15:00:00.000Z',
};

describe('AdminPage loading boundaries', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getAdminOverview.mockResolvedValue(overview);
    mocks.getAdminUsers.mockResolvedValue({ users: [], page: 0, hasMore: false });
    mocks.getAdminReports.mockResolvedValue({ reports: [], page: 0, hasMore: false });
    mocks.getAdminSupport.mockResolvedValue({ messages: [], page: 0, hasMore: false });
    mocks.getAdminRatings.mockResolvedValue({ ratings: [], page: 0, hasMore: false });
  });

  it('loads only the lightweight overview on entry and loads each detail tab on demand', async () => {
    render(<MemoryRouter><AdminPage /></MemoryRouter>);

    await waitFor(() => expect(mocks.getAdminOverview).toHaveBeenCalledTimes(1));
    expect(screen.getByRole('heading', { name: 'Control Center' })).toBeInTheDocument();
    expect(mocks.getAdminUsers).not.toHaveBeenCalled();
    expect(mocks.getAdminReports).not.toHaveBeenCalled();
    expect(mocks.getAdminSupport).not.toHaveBeenCalled();
    expect(mocks.getAdminRatings).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('tab', { name: /Inbox/ }));
    await waitFor(() => expect(mocks.getAdminSupport).toHaveBeenCalledTimes(1));
    expect(mocks.getAdminUsers).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('tab', { name: 'Usuários' }));
    await waitFor(() => expect(mocks.getAdminUsers).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getByRole('tab', { name: /Inbox/ }));
    expect(mocks.getAdminSupport).toHaveBeenCalledTimes(1);
    expect(mocks.getAdminReports).not.toHaveBeenCalled();
  });

  it('keeps the shell and other tabs available when one detail request fails, with retry', async () => {
    mocks.getAdminSupport
      .mockRejectedValueOnce(new Error('Falha temporária da Inbox'))
      .mockResolvedValueOnce({ messages: [], page: 0, hasMore: false });
    render(<MemoryRouter><AdminPage /></MemoryRouter>);
    await waitFor(() => expect(mocks.getAdminOverview).toHaveBeenCalledTimes(1));

    fireEvent.click(screen.getByRole('tab', { name: /Inbox/ }));
    expect(await screen.findByText('Falha temporária da Inbox')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Control Center' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Tentar novamente|Recarregar/i }));
    await waitFor(() => expect(mocks.getAdminSupport).toHaveBeenCalledTimes(2));

    fireEvent.click(screen.getByRole('tab', { name: 'Usuários' }));
    await waitFor(() => expect(mocks.getAdminUsers).toHaveBeenCalledTimes(1));
    expect(mocks.getAdminSupport).toHaveBeenCalledTimes(2);
  });
});
