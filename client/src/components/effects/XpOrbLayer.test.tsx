import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { emitXpEarned, XP_ORB_LANDED_EVENT } from '@/lib/xp-orbs';
import { XpOrbLayer } from './XpOrbLayer';

vi.mock('framer-motion', async (importOriginal) => ({
  ...await importOriginal<typeof import('framer-motion')>(), useReducedMotion: () => true,
}));
const origin = { left: 16, top: 310, width: 340, height: 80 };
beforeEach(() => vi.useFakeTimers());
afterEach(() => { cleanup(); vi.useRealTimers(); });
describe('confirmed activity XP popup', () => {
  it('shows the real amount above the activity and expires with reduced motion', () => {
    const landed = vi.fn();
    window.addEventListener(XP_ORB_LANDED_EVENT, landed);
    render(<XpOrbLayer />);
    act(() => emitXpEarned(50, origin, 'navbar', { showAmount: true }));
    const popup = screen.getByText('+50 XP');
    expect(popup.parentElement).toHaveStyle({ left: '186px', top: '302px' });
    expect(popup).toHaveClass('floating-reward-amount--static');
    expect(landed).toHaveBeenCalledOnce();
    act(() => vi.advanceTimersByTime(1400));
    expect(screen.queryByText('+50 XP')).not.toBeInTheDocument();
    window.removeEventListener(XP_ORB_LANDED_EVENT, landed);
  });
  it('does not add labels for other XP events, zero rewards or absent origins', () => {
    render(<XpOrbLayer />);
    act(() => {
      emitXpEarned(50, origin);
      emitXpEarned(0, origin, 'navbar', { showAmount: true });
      emitXpEarned(50, null, 'navbar', { showAmount: true });
    });
    expect(document.querySelector('.xp-orb-layer__amount')).toBeNull();
  });
  it('uses the actual rewarded number and rejects non-finite amounts', () => {
    render(<XpOrbLayer />);
    act(() => {
      emitXpEarned(Infinity, origin, 'navbar', { showAmount: true });
      emitXpEarned(25, origin, 'navbar', { showAmount: true });
    });
    expect(screen.getByText('+25 XP')).toBeInTheDocument();
    expect(document.querySelectorAll('.xp-orb-layer__amount')).toHaveLength(1);
  });
});
