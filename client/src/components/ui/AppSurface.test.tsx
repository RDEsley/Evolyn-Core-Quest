import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { AppSurface } from './AppSurface';

function AppSurfaceHarness() {
  const [open, setOpen] = useState(false);
  return (
    <div className="game-app">
      <nav aria-label="Navegação principal"><button type="button">Início</button></nav>
      <main><button type="button">Ação da página</button></main>
      <button type="button" onClick={() => setOpen(true)}>Abrir superfície</button>
      <AppSurface open={open} onClose={() => setOpen(false)} labelledBy="surface-title">
        <h2 id="surface-title">Detalhes longos</h2>
        <button type="button">Salvar</button>
      </AppSurface>
    </div>
  );
}

describe('AppSurface', () => {
  it('inertiza somente o conteúdo da página e restaura foco ao fechar', () => {
    render(<AppSurfaceHarness />);
    const opener = screen.getByRole('button', { name: 'Abrir superfície' });
    const main = document.querySelector<HTMLElement>('.game-app main');
    if (!main) throw new Error('Expected the app main element');
    main.inert = false;
    opener.focus();
    fireEvent.click(opener);

    expect(screen.getByRole('dialog', { name: 'Detalhes longos' })).toBeInTheDocument();
    expect(main).toHaveProperty('inert', true);
    expect(screen.getByRole('navigation', { name: 'Navegação principal' }).closest('[inert]')).toBeNull();
    expect(document.body.style.overflow).toBe('hidden');

    fireEvent.keyDown(document, { key: 'Tab' });
    expect(screen.getByRole('button', { name: 'Salvar' })).toHaveFocus();
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(screen.getByRole('button', { name: 'Início' })).toHaveFocus();

    fireEvent.keyDown(document, { key: 'Escape' });

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(main).toHaveProperty('inert', false);
    expect(document.body.style.overflow).toBe('');
    expect(opener).toHaveFocus();
  });

  it('consome o retorno de hardware para fechar a superfície atual', () => {
    render(<AppSurfaceHarness />);
    fireEvent.click(screen.getByRole('button', { name: 'Abrir superfície' }));
    const backEvent = new Event('evolyn:back', { cancelable: true });

    fireEvent(window, backEvent);

    expect(backEvent.defaultPrevented).toBe(true);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
