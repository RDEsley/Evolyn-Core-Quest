import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AppNotification } from '@/lib/api/notifications';
import { HomeInboxNudge, NotificationsBell } from './NotificationsBell';

const mocks = vi.hoisted(() => ({
  getNotifications: vi.fn(),
  markAllNotificationsRead: vi.fn(),
  dismissNotification: vi.fn(),
  clearAllNotifications: vi.fn(),
  showGameToast: vi.fn(),
  stats: { treino_hoje: true, sequencia_garantida_hoje: true, streak_atual: 2, frozen_streak_count: 2 },
  user: null as null | { ab_training_profile_v2: { training_days: number[] } },
}));

vi.mock('@/hooks/useApp', () => ({ useApp: () => ({ stats: mocks.stats, user: mocks.user }) }));
vi.mock('@/context/MidnightRefreshContext', () => ({ useMidnightSecondsLeft: () => 60 }));
vi.mock('@/lib/api/notifications', () => mocks);
vi.mock('@/lib/game-toast', () => ({ showGameToast: mocks.showGameToast }));

const notification: AppNotification = {
  id: 'ranking-reward',
  tipo: 'ranking_premio',
  titulo: 'Seu prêmio do ranking chegou',
  corpo: 'Você ganhou 100 Folhas pela sua posição.',
  payload: {},
  lida_em: null,
  criada_em: new Date().toISOString(),
};

describe('Home notification entry', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    mocks.stats = { treino_hoje: true, sequencia_garantida_hoje: true, streak_atual: 2, frozen_streak_count: 2 };
    mocks.getNotifications.mockResolvedValue({ items: [notification], unread_count: 1 });
    mocks.markAllNotificationsRead.mockResolvedValue({ ok: true, unread_count: 0 });
    mocks.dismissNotification.mockResolvedValue({ ok: true });
    mocks.clearAllNotifications.mockResolvedValue({ ok: true });
  });

  it('keeps the inbox open after its server notifications become read', async () => {
    render(<HomeInboxNudge />);
    fireEvent.click(await screen.findByRole('button', { name: 'Você tem 1 novidade' }));

    await waitFor(() => expect(mocks.markAllNotificationsRead).toHaveBeenCalledTimes(1));
    const dialog = await screen.findByRole('dialog', { name: 'Notificações' });
    expect(within(dialog).getByText(notification.titulo)).toBeInTheDocument();
    expect(within(dialog).getByText(notification.corpo!)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Você tem 1 novidade' })).not.toBeInTheDocument();
    expect(document.body.style.overflow).toBe('hidden');

    fireEvent.click(within(dialog).getByRole('button', { name: 'Remover notificação' }));
    await screen.findByText('Tudo em dia.');
    expect(mocks.dismissNotification).toHaveBeenCalledWith(notification.id);
    expect(dialog).toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Fechar notificações' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(document.body.style.overflow).not.toBe('hidden');
  });

  it('shows the training-day reminder in the inbox without a badge', async () => {
    mocks.stats = { treino_hoje: false, sequencia_garantida_hoje: false, streak_atual: 2, frozen_streak_count: 2 };
    mocks.user = { ab_training_profile_v2: { training_days: [0, 1, 2, 3, 4, 5, 6] } };
    mocks.getNotifications.mockResolvedValue({ items: [], unread_count: 0 });
    render(<NotificationsBell />);

    fireEvent.click(screen.getByRole('button', { name: /Notificações/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Notificações' });
    await waitFor(() => expect(within(dialog).getByText('Hoje é dia de treino')).toBeInTheDocument());
    expect(within(dialog).queryByText(/Frozen/)).not.toBeInTheDocument();
    mocks.user = null;
  });

  it('preserves the cached notification and reports an error when the inbox refresh fails', async () => {
    mocks.getNotifications
      .mockResolvedValueOnce({ items: [notification], unread_count: 1 })
      .mockRejectedValueOnce(new Error('Sem conexão'));
    render(<HomeInboxNudge />);
    fireEvent.click(await screen.findByRole('button', { name: 'Você tem 1 novidade' }));

    const dialog = await screen.findByRole('dialog', { name: 'Notificações' });
    await waitFor(() => expect(within(dialog).getByText(notification.titulo)).toBeInTheDocument());
    expect(mocks.showGameToast).toHaveBeenCalledWith('Sem conexão', { variant: 'error' });
    expect(mocks.markAllNotificationsRead).not.toHaveBeenCalled();
  });
});
