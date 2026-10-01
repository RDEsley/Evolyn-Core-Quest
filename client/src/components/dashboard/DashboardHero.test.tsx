import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { DashboardHero } from './DashboardHero';

const { playClick } = vi.hoisted(() => ({ playClick: vi.fn() }));
vi.mock('@/lib/sounds', () => ({ playClick }));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { nome: 'Alex', gamificacao: { nivel_xp: 250 } } }) }));
vi.mock('@/hooks/usePageEntranceReady', () => ({ usePageEntranceReady: () => true }));

describe('Home profile card', () => {
  it('opens Profile from the card and retains an accessible XP progress indicator', () => {
    render(
      <MemoryRouter>
        <Routes>
          <Route path="/" element={<DashboardHero level={2} xpInLevel={40} xpToNext={100} xpParaLevelUp={60} />} />
          <Route path="/perfil" element={<p>Perfil aberto</p>} />
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByRole('progressbar', { name: 'XP 40 de 100' })).toHaveAttribute('aria-valuenow', '40');
    fireEvent.click(screen.getByRole('link', { name: 'Abrir perfil de Alex, nível 2' }));
    expect(screen.getByText('Perfil aberto')).toBeInTheDocument();
    expect(playClick).toHaveBeenCalledOnce();
  });
});
