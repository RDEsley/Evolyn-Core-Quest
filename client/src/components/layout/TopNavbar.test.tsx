import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TopNavbar, type TopNavbarProps } from './TopNavbar';
import { resolveXpBarTargetEl } from '@/lib/xp-bar-target-registry';

const props: TopNavbarProps = {
  userName: 'Richard', userLevel: 7, userXp: 42, xpMax: 100,
  doriasAmount: 1250, gemsAmount: 12,
  userTitle: <span className="top-navbar__title">Guardião</span>,
};

afterEach(() => vi.restoreAllMocks());

describe('TopNavbar equipped banner', () => {
  it('preserves the normal navbar for default, absent and unknown banner IDs', () => {
    const view = render(<TopNavbar {...props} />);
    for (const bannerId of [undefined, 'fundo_padrao', 'fundo_deleted']) {
      view.rerender(<TopNavbar {...props} bannerId={bannerId} />);
      expect(screen.getByRole('banner')).not.toHaveClass('top-navbar--skinned');
    }
  });

  it.each(['aurora', 'dojo', 'brasil', 'oceano', 'montanhas'])(
    'equips %s on the fixed navbar without changing its XP and currency contracts',
    (key) => {
      const profileClick = vi.fn();
      render(<TopNavbar {...props} bannerId={`fundo_${key}`} onProfileClick={profileClick} />);
      expect(screen.getByRole('banner')).toHaveClass('top-navbar--skinned', `game-card-banner--${key}`, 'game-banner--dark', 'fixed');
      const xp = screen.getByRole('progressbar', { name: 'XP 42 de 100' });
      expect(xp).toHaveAttribute('aria-valuenow', '42');
      expect(xp.firstElementChild).toHaveStyle({ width: '42%' });
      expect(resolveXpBarTargetEl()).toBe(xp);
      expect(screen.getByRole('group', { name: /1\s250 Folhas$/ })).toHaveAttribute('data-leaf-target');
      expect(screen.getByRole('group', { name: '12 Folhas douradas' })).toHaveAttribute('data-golden-leaf-target');
      fireEvent.click(screen.getByRole('button', { name: 'Ver perfil' }));
      expect(profileClick).toHaveBeenCalledOnce();
    },
  );

  it.each(['praia', 'ceu', 'nevasca'])('uses the light surface palette for %s', (key) => {
    render(<TopNavbar {...props} bannerId={`fundo_${key}`} />);
    expect(screen.getByRole('banner')).toHaveClass('game-banner--light', `game-card-banner--${key}`);
  });

  it('switches skin without remounting reward targets or removing the landing animation', () => {
    const view = render(<TopNavbar {...props} bannerId="fundo_aurora" />);
    const xp = screen.getByRole('progressbar');
    const leaves = screen.getByRole('group', { name: /1\s250 Folhas$/ });
    view.rerender(<TopNavbar {...props} bannerId="fundo_ceu" xpLandPulse={1} />);
    expect(screen.getByRole('progressbar')).toBe(xp);
    expect(xp).toHaveClass('top-navbar__xp-track--land');
    expect(screen.getByRole('group', { name: /1\s250 Folhas$/ })).toBe(leaves);
    act(() => window.dispatchEvent(new CustomEvent('evolyn:leaf-flight-landed', { detail: { tone: 'leaf', amount: 1 } })));
    expect(leaves).toHaveClass('top-navbar__pill--leaf-hit');
    view.unmount();
    expect(resolveXpBarTargetEl()).toBeNull();
  });
});
