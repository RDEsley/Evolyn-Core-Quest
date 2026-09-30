import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { ConfirmationDialogProvider } from './ConfirmationDialogContext';
import { useConfirmation } from './confirmation-dialog-context';

function ConfirmationHarness({ onConfirm }: { onConfirm?: () => void | Promise<void> }) {
  const { confirmAction } = useConfirmation();
  const [result, setResult] = useState('');

  const ask = async () => {
    const confirmed = await confirmAction({
      title: 'Descartar alterações?',
      description: 'As alterações não salvas serão perdidas.',
      confirmLabel: 'Descartar',
      onConfirm,
    });
    setResult(confirmed ? 'confirmado' : 'cancelado');
  };

  return (
    <>
      <button type="button" onClick={() => void ask()}>Pedir confirmação</button>
      <output>{result}</output>
    </>
  );
}

function renderHarness(onConfirm?: () => void | Promise<void>) {
  return render(
    <ConfirmationDialogProvider>
      <ConfirmationHarness onConfirm={onConfirm} />
    </ConfirmationDialogProvider>,
  );
}

describe('ConfirmationDialogProvider', () => {
  it('retorna cancelamento ou confirmação pelo diálogo compartilhado', async () => {
    renderHarness();
    fireEvent.click(screen.getByRole('button', { name: 'Pedir confirmação' }));
    expect(screen.getByRole('alertdialog', { name: 'Descartar alterações?' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(await screen.findByText('cancelado')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Pedir confirmação' }));
    fireEvent.click(screen.getByRole('button', { name: 'Descartar' }));
    expect(await screen.findByText('confirmado')).toBeInTheDocument();
  });

  it('mantém a decisão aberta e oferece nova tentativa quando a ação falha', async () => {
    const onConfirm = vi.fn().mockRejectedValue(new Error('transient failure'));
    renderHarness(onConfirm);
    fireEvent.click(screen.getByRole('button', { name: 'Pedir confirmação' }));
    fireEvent.click(screen.getByRole('button', { name: 'Descartar' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Tente novamente');
    expect(screen.getByRole('alertdialog', { name: 'Descartar alterações?' })).toBeInTheDocument();
    expect(onConfirm).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Descartar' })).toBeEnabled());
  });
});
