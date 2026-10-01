import { act, render } from '@testing-library/react';
import type { HTMLAttributes } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { emitLeafFlight, type LeafFlightSpawn } from '@/lib/leaf-flight';
import { LeafFlightLayer } from './LeafFlightLayer';

vi.mock('framer-motion', () => ({
  AnimatePresence: ({ children }: { children: unknown }) => children,
  motion: {
    span: ({
      children,
      initial,
      animate,
      transition,
      onAnimationComplete,
      ...props
    }: {
      children?: HTMLAttributes<HTMLSpanElement>['children'];
      initial?: unknown;
      animate?: unknown;
      transition?: unknown;
      onAnimationComplete?: () => void;
    } & HTMLAttributes<HTMLSpanElement>) => {
      void initial;
      void animate;
      void transition;
      void onAnimationComplete;
      return <span {...props}>{children}</span>;
    },
  },
  useReducedMotion: () => false,
}));
vi.mock('@/lib/daily-gift-ui', () => ({ emitLeafPulse: vi.fn() }));

const spawn = (tone: LeafFlightSpawn['tone']): LeafFlightSpawn => ({
  tone,
  rect: { left: 20, top: 40, width: 12, height: 12 },
});

function renderFlight(amount: number, tone: 'leaf' | 'golden', origins: LeafFlightSpawn[]) {
  render(<LeafFlightLayer />);
  act(() => emitLeafFlight(amount, tone, origins));
  return Array.from(document.querySelectorAll<HTMLElement>(`.leaf-flight-layer__orb--${tone}`));
}

describe('LeafFlightLayer currency silhouettes', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  it('renders a single green leaf for one normal leaf', () => {
    const flights = renderFlight(1, 'leaf', [spawn('leaf')]);
    expect(flights).toHaveLength(1);
    expect(flights[0]).toHaveClass('leaf-flight-layer__orb--leaf');
  });

  it('renders green leaf silhouettes for a multi-leaf harvest', () => {
    const flights = renderFlight(5, 'leaf', Array.from({ length: 5 }, () => spawn('leaf')));
    expect(flights).toHaveLength(5);
    expect(flights.every((flight) => flight.classList.contains('leaf-flight-layer__orb--leaf'))).toBe(true);
  });

  it('renders a golden leaf silhouette for one Golden Leaf', () => {
    const flights = renderFlight(1, 'golden', [spawn('golden')]);
    expect(flights).toHaveLength(1);
    expect(flights[0]).toHaveClass('leaf-flight-layer__orb--golden');
  });

  it('renders golden leaf silhouettes for a multi-leaf harvest', () => {
    const flights = renderFlight(4, 'golden', Array.from({ length: 4 }, () => spawn('golden')));
    expect(flights).toHaveLength(4);
    expect(flights.every((flight) => flight.classList.contains('leaf-flight-layer__orb--golden'))).toBe(true);
  });

  it('preserves green and golden silhouettes in the same harvest', () => {
    render(<LeafFlightLayer />);
    act(() => emitLeafFlight(2, 'leaf', [spawn('leaf'), spawn('golden')]));
    expect(document.querySelectorAll('.leaf-flight-layer__orb--leaf')).toHaveLength(1);
    expect(document.querySelectorAll('.leaf-flight-layer__orb--golden')).toHaveLength(1);
  });
});
