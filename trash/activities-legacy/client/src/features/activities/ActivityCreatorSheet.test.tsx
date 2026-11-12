import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ActivityCreatorSheet } from './ActivityCreatorSheet';

vi.mock('@/context/confirmation-dialog-context', () => ({
  useConfirmation: () => ({ confirmAction: async () => true }),
}));

vi.mock('@/hooks/useEnsureReminderPermission', () => ({
  reminderPermissionHint: () => null,
  useEnsureReminderPermission: () => ({
    permission: 'granted',
    capability: 'granted',
    canDeliverReminders: true,
    ensureCanEnableReminder: vi.fn(async () => true),
  }),
}));

function renderCreator(onCreate: (body: Record<string, unknown>) => Promise<unknown>) {
  return render(<ActivityCreatorSheet open onClose={vi.fn()} onCreate={onCreate} />);
}

describe('ActivityCreatorSheet', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    window.history.replaceState(null, '', window.location.href);
  });

  it('preserves the typed name when a suggested template is selected and removed', () => {
    renderCreator(vi.fn(async () => undefined));
    const name = 'estudar japonês';
    fireEvent.change(screen.getByPlaceholderText('Ex.: estudar japonês'), { target: { value: name } });

    const suggestion = screen.getByRole('button', { name: /Selecionar.*Estudo/ });
    fireEvent.click(suggestion);
    expect(screen.queryByPlaceholderText('Ex.: estudar japonês')).not.toBeInTheDocument();
    const selectedSuggestion = screen.getByRole('button', { name: /Modelo aplicado.*Estudo/ });
    expect(selectedSuggestion).toHaveTextContent('Modelo aplicado');
    expect(selectedSuggestion).not.toHaveTextContent('toque para remover');
    fireEvent.click(selectedSuggestion);

    expect(screen.getByDisplayValue(name)).toBeInTheDocument();
  });
  it('offers Treinar and keeps free activity categories visible with explicit surfaces', () => {
    renderCreator(vi.fn(async () => undefined));
    fireEvent.change(screen.getByPlaceholderText('Ex.: estudar japonês'), { target: { value: 'academia' } });
    expect(screen.getByRole('button', { name: /Selecionar.*Treinar/ })).toBeInTheDocument();
    fireEvent.change(screen.getByPlaceholderText('Ex.: estudar japonês'), { target: { value: 'tricotar' } });
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    const body = screen.getByRole('button', { name: 'Corpo e saúde' });
    expect(body).toHaveClass('activity-category');
    fireEvent.click(body);
    expect(body).toHaveClass('activity-category--selected');
    expect(body).toHaveAttribute('aria-pressed', 'true');
  });

  it('sends the selected template id as part of the creation payload', async () => {
    const onCreate = vi.fn(async () => undefined);
    renderCreator(onCreate);
    fireEvent.change(screen.getByPlaceholderText('Ex.: estudar japonês'), { target: { value: 'estudar japonês' } });
    fireEvent.click(screen.getByRole('button', { name: /Selecionar.*Estudo/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    await screen.findByText(/Quando você quer fazer\?/);
    fireEvent.click(screen.getByRole('button', { name: 'Seg' }));
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    await screen.findByText('Quando');
    fireEvent.click(screen.getByRole('button', { name: 'Criar' }));

    await waitFor(() => expect(onCreate).toHaveBeenCalledWith(expect.objectContaining({
      name: 'Estudo',
      category: 'mente',
      template_id: 'tpl_estudo',
    })));
  });

  it('requires at least one weekday before advancing to the activity summary', async () => {
    renderCreator(vi.fn(async () => undefined));
    fireEvent.change(screen.getByPlaceholderText('Ex.: estudar japonês'), { target: { value: 'tricotar' } });
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    fireEvent.click(screen.getByRole('button', { name: /^Livre/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    await screen.findByText(/Quando você quer fazer\?/);

    const continueButton = screen.getByRole('button', { name: 'Continuar' });
    expect(continueButton).toBeDisabled();
    expect(screen.getByText('Escolha ao menos um dia para continuar.')).toBeInTheDocument();
    expect(screen.queryByText('Quando', { selector: 'span' })).not.toBeInTheDocument();
  });

  it('keeps the draft after API failure and retries a neutral free activity', async () => {
    const onClose = vi.fn();
    const onCreate = vi.fn()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(undefined);
    render(<ActivityCreatorSheet open onClose={onClose} onCreate={onCreate} />);
    fireEvent.change(screen.getByPlaceholderText('Ex.: estudar japonês'), { target: { value: 'tricotar' } });
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    await screen.findByText(/Sem sugestão forte/);
    fireEvent.click(screen.getByRole('button', { name: /^Livre/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    await screen.findByText(/Quando você quer fazer\?/);
    fireEvent.click(screen.getByRole('button', { name: 'Seg' }));
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    await screen.findByText('Quando');

    fireEvent.click(screen.getByRole('button', { name: 'Criar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Seus dados continuam aqui');
    expect(screen.getAllByText('tricotar')).toHaveLength(2);
    expect(onClose).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Criar' }));
    await waitFor(() => expect(onCreate).toHaveBeenCalledTimes(2));
    expect(onCreate).toHaveBeenNthCalledWith(1, expect.objectContaining({
      name: 'tricotar',
      category: 'outro',
      template_id: null,
      icon: 'calendar',
      color: 'neutral',
    }));
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
  });
});
