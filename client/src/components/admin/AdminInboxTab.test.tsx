import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SupportMessageEntry } from '@/lib/api/admin';
import { AdminInboxTab } from './AdminInboxTab';

const mocks = vi.hoisted(() => ({ getAdminSupport: vi.fn(), patchAdminSupport: vi.fn(), showGameToast: vi.fn() }));

vi.mock('@/lib/api/admin', () => ({ getAdminSupport: mocks.getAdminSupport, patchAdminSupport: mocks.patchAdminSupport }));
vi.mock('@/lib/game-toast', () => ({ showGameToast: mocks.showGameToast }));

const message: SupportMessageEntry = {
  id: 'message-1', user_id: 'user-1', kind: 'bug' as const, status: 'pending' as const,
  texto: 'Não consigo salvar.', metadata: {}, created_at: '2026-09-01T12:00:00.000Z',
  updated_at: '2026-09-01T12:00:00.000Z', resolved_at: null, nome: 'Conta QA',
};

describe('AdminInboxTab', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getAdminSupport.mockResolvedValue({ messages: [message], page: 0, hasMore: false });
  });

  it('disables a message action while its server mutation is pending', async () => {
    let finish!: (result: { message: SupportMessageEntry }) => void;
    mocks.patchAdminSupport.mockReturnValue(new Promise((resolve) => { finish = resolve; }));
    const onPendingDelta = vi.fn();
    render(<AdminInboxTab onPendingDelta={onPendingDelta} />);

    const resolveButton = await screen.findByRole('button', { name: 'Resolver' });
    fireEvent.click(resolveButton);
    expect(resolveButton).toBeDisabled();
    expect(resolveButton).toHaveAttribute('aria-busy', 'true');

    await act(async () => {
      finish({ message: { ...message, status: 'resolved', resolved_at: '2026-09-28T12:00:00.000Z' } });
    });
    await waitFor(() => expect(onPendingDelta).toHaveBeenCalledWith(-1));
    expect(await screen.findByText('Nenhuma mensagem pendente.')).toBeInTheDocument();
  });
});
