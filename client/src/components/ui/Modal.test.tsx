import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { Modal } from './Modal';

describe('Modal', () => {
  it('mantém o trap de Tab ativo quando o dismiss está desabilitado', () => {
    const onClose = vi.fn();
    render(
      <Modal open onClose={onClose} disableDismiss>
        <button type="button">Primeira ação</button>
        <button type="button">Última ação</button>
      </Modal>,
    );

    const first = screen.getByRole('button', { name: 'Primeira ação' });
    const last = screen.getByRole('button', { name: 'Última ação' });
    expect(first).toHaveFocus();

    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
    expect(last).toHaveFocus();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).not.toHaveBeenCalled();
  });

  it('mantém o scroll bloqueado ao fechar um modal inferior fora de ordem', () => {
    function ModalStackHarness() {
      const [parentOpen, setParentOpen] = useState(false);
      const [childOpen, setChildOpen] = useState(false);
      return (
        <>
          <button type="button" onClick={() => setParentOpen(true)}>Abrir pai</button>
          <button type="button" onClick={() => setParentOpen(false)}>Fechar pai fora de ordem</button>
          <Modal open={parentOpen} onClose={() => setParentOpen(false)}>
            <button type="button" onClick={() => setChildOpen(true)}>Abrir filho</button>
          </Modal>
          <Modal open={childOpen} onClose={() => setChildOpen(false)}>
            <button type="button" onClick={() => setChildOpen(false)}>Fechar filho</button>
          </Modal>
        </>
      );
    }

    document.body.style.overflow = 'clip';
    render(<ModalStackHarness />);
    const openParent = screen.getByRole('button', { name: 'Abrir pai' });
    openParent.focus();
    fireEvent.click(openParent);
    fireEvent.click(screen.getByRole('button', { name: 'Abrir filho' }));
    expect(document.body.style.overflow).toBe('hidden');

    fireEvent.click(screen.getByRole('button', { name: 'Fechar pai fora de ordem' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(document.body.style.overflow).toBe('hidden');

    fireEvent.click(screen.getByRole('button', { name: 'Fechar filho' }));
    expect(document.body.style.overflow).toBe('clip');
    expect(openParent).toHaveFocus();
  });
});
