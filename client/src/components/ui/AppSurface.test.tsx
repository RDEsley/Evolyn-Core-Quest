import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { StrictMode, useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppSurface } from './AppSurface';
import surfaceCss from '../../styles/app-surface.css?raw';

function AppSurfaceHarness({ coverNavigation = false }: { coverNavigation?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="game-app">
      <nav aria-label="Navegação principal"><button type="button" onClick={onNavigate}>Início</button></nav>
      <main><button type="button">Ação da página</button></main>
      <button type="button" onClick={() => setOpen(true)}>Abrir superfície</button>
      <AppSurface open={open} coverNavigation={coverNavigation} showCloseButton={coverNavigation} onClose={() => setOpen(false)} labelledBy="surface-title">
        <h2 id="surface-title">Detalhes longos</h2>
        <button type="button">Salvar</button>
      </AppSurface>
    </div>
  );
}

const onNavigate = vi.fn();

describe('AppSurface', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    window.history.replaceState(null, '', window.location.href);
    onNavigate.mockClear();
  });

  it('keeps fullscreen detail focus inside the page and restores navigation after closing', () => {
    render(<><style>{surfaceCss}</style><AppSurfaceHarness coverNavigation /></>);
    const opener = screen.getByRole('button', { name: 'Abrir superfície' });
    opener.focus();
    fireEvent.click(opener);

    const dialog = screen.getByRole('dialog', { name: 'Detalhes longos' });
    const close = screen.getByRole('button', { name: 'Fechar' });
    const save = screen.getByRole('button', { name: 'Salvar' });
    const nav = document.querySelector('nav')!;
    expect(window.getComputedStyle(nav).visibility).toBe('hidden');
    expect(window.getComputedStyle(close).position).toBe('sticky');
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog.closest('.app-surface-layer')).toHaveClass('app-surface-layer--cover-navigation');
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(close).toHaveFocus();
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
    expect(save).toHaveFocus();
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(close).toHaveFocus();

    fireEvent.click(close);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(document.querySelector('.app-surface-layer--cover-navigation')).toBeNull();
    expect(document.body.style.overflow).toBe('');
    expect(window.getComputedStyle(nav).visibility).toBe('visible');
    expect(opener).toHaveFocus();
  });

  it('can extend its scrim over the bottom navigation for notification editors', () => {
    render(
      <AppSurface open coverBottomNav onClose={vi.fn()} labelledBy="notification-title">
        <h2 id="notification-title">Editar notificação</h2>
      </AppSurface>,
    );

    expect(document.querySelector('.app-surface-layer')).toHaveClass('app-surface-layer--cover-bottom-nav');
  });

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

  it('mantém o workspace aberto durante o replay de efeitos do StrictMode', async () => {
    const back = vi.spyOn(window.history, 'back').mockImplementation(() => {});
    render(<StrictMode><AppSurfaceHarness /></StrictMode>);

    fireEvent.click(screen.getByRole('button', { name: 'Abrir superfície' }));
    await new Promise((resolve) => window.setTimeout(resolve, 20));

    expect(screen.getByRole('dialog', { name: 'Detalhes longos' })).toBeInTheDocument();
    expect(back).not.toHaveBeenCalled();
    fireEvent.keyDown(document, { key: 'Escape' });
  });

  it('consome o retorno de hardware para fechar a superfície atual', () => {
    render(<AppSurfaceHarness />);
    fireEvent.click(screen.getByRole('button', { name: 'Abrir superfície' }));
    const backEvent = new Event('evolyn:back', { cancelable: true });

    fireEvent(window, backEvent);

    expect(backEvent.defaultPrevented).toBe(true);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('fecha com o botão Voltar do navegador sem navegar para fora da página', () => {
    render(<AppSurfaceHarness />);
    fireEvent.click(screen.getByRole('button', { name: 'Abrir superfície' }));
    expect(window.history.state).toMatchObject({ __evolynSurfaceEntry: expect.any(String) });

    fireEvent.popState(window);

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('fecha o workspace antes de executar a navegação persistente', async () => {
    const back = vi.spyOn(window.history, 'back').mockImplementation(() => {});
    render(<AppSurfaceHarness />);
    fireEvent.click(screen.getByRole('button', { name: 'Abrir superfície' }));

    fireEvent.click(screen.getByRole('button', { name: 'Início' }));
    expect(back).toHaveBeenCalledOnce();
    expect(onNavigate).not.toHaveBeenCalled();

    fireEvent.popState(window);
    await waitFor(() => expect(onNavigate).toHaveBeenCalledOnce());
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
