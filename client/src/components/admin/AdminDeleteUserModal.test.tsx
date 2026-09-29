import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { AdminDeleteUserModal } from './AdminDeleteUserModal';

const mocks = vi.hoisted(() => ({ deleteAdminUser: vi.fn(), showGameToast: vi.fn() }));
vi.mock('@/lib/api/admin', () => ({ deleteAdminUser: mocks.deleteAdminUser }));
vi.mock('@/lib/game-toast', () => ({ showGameToast: mocks.showGameToast }));

describe('AdminDeleteUserModal', () => {
  it('requires the phrase and a separate final confirmation before deletion', async () => {
    const onDeleted = vi.fn();
    mocks.deleteAdminUser.mockResolvedValue({ ok: true });
    render(<AdminDeleteUserModal open userId="target-id" userName="Conta QA" onClose={vi.fn()} onDeleted={onDeleted} />);

    const continueButton = screen.getByRole('button', { name: 'Continuar' });
    expect(continueButton).toBeDisabled();
    fireEvent.change(screen.getByPlaceholderText('tenho certeza'), { target: { value: 'tenho certeza' } });
    fireEvent.click(continueButton);
    expect(mocks.deleteAdminUser).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Sim, apagar esta conta' }));
    await waitFor(() => expect(mocks.deleteAdminUser).toHaveBeenCalledWith('target-id'));
    expect(onDeleted).toHaveBeenCalledTimes(1);
  });
});
