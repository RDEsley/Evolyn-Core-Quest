import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  peekNextHomeCelebration,
  queueStreakUpCelebration,
} from '@/lib/home-celebrations';
import { isCelebrationNavLocked } from '@/lib/celebration-nav-lock';
import { HomeCelebrationHost } from './HomeCelebrationHost';

const mocks = vi.hoisted(() => ({
  reduceMotion: false,
  acquireFullscreen: vi.fn(async () => undefined),
  releaseFullscreen: vi.fn(),
  successHaptic: vi.fn(async () => undefined),
  playStreak: vi.fn(),
  playStreakUpCeremonySound: vi.fn(),
  stopStreakUpCeremonySound: vi.fn(),
  playFrozenStreakCeremonySound: vi.fn(),
  stopFrozenStreakCeremonySound: vi.fn(),
  preloadEventSounds: vi.fn(),
  prewarmLottieAsset: vi.fn(async () => null),
}));

vi.mock('framer-motion', async (importOriginal) => {
  const actual = await importOriginal<typeof import('framer-motion')>();
  return {
    ...actual,
    AnimatePresence: ({ children }: { children: ReactNode }) => <>{children}</>,
    useReducedMotion: () => mocks.reduceMotion,
  };
});
vi.mock('@/hooks/useLottieAsset', () => ({
  useLottieAsset: () => ({ v: '5.0.0', fr: 24, ip: 0, op: 26, layers: [] }),
  prewarmLottieAsset: mocks.prewarmLottieAsset,
}));
vi.mock('@/components/ui/LottieView', () => ({
  LottieView: ({ loop }: { loop: boolean }) => (
    <div data-testid="fire-streak" data-loop={String(loop)} />
  ),
}));
vi.mock('@/lib/sounds', () => ({
  playFrozenStreakCeremonySound: mocks.playFrozenStreakCeremonySound,
  playStreak: mocks.playStreak,
  playStreakUpCeremonySound: mocks.playStreakUpCeremonySound,
  preloadEventSounds: mocks.preloadEventSounds,
  stopFrozenStreakCeremonySound: mocks.stopFrozenStreakCeremonySound,
  stopStreakUpCeremonySound: mocks.stopStreakUpCeremonySound,
}));
vi.mock('@/lib/platform/native-runtime', () => ({ successHaptic: mocks.successHaptic }));
vi.mock('@/lib/fullscreen-celebration', () => ({
  acquireFullscreenCelebration: mocks.acquireFullscreen,
  releaseFullscreenCelebration: mocks.releaseFullscreen,
}));
vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => false } }));

const event = { streak_anterior: 7, streak_atual: 8 };
const eventId = 'streak:test:home-only';

describe('HomeCelebrationHost', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    vi.clearAllMocks();
    vi.useRealTimers();
    mocks.reduceMotion = false;
    mocks.acquireFullscreen.mockResolvedValue(undefined);
  });

  it('leaves queued streak events for Home and consumes them once there without a skip action', async () => {
    queueStreakUpCelebration(event, 'isolated-test-user', eventId);

    render(
      <MemoryRouter initialEntries={['/treino']}>
        <HomeCelebrationHost />
        <Routes>
          <Route path="/treino" element={<Link to="/">Abrir Home</Link>} />
          <Route path="/" element={<p>Início</p>} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.queryByRole('status', { name: 'Sequência: 8 semanas' })).not.toBeInTheDocument();
    expect(peekNextHomeCelebration()?.id).toBe(eventId);

    fireEvent.click(screen.getByRole('link', { name: 'Abrir Home' }));
    const overlay = await screen.findByRole('status', { name: 'Sequência: 8 semanas' });
    expect(screen.getByText('7')).toBeInTheDocument();
    expect(peekNextHomeCelebration()).toBeNull();
    await waitFor(() => expect(isCelebrationNavLocked()).toBe(true));

    fireEvent.click(overlay);
    queueStreakUpCelebration(event, 'isolated-test-user', eventId);
    expect(screen.getByRole('status', { name: 'Sequência: 8 semanas' })).toBeInTheDocument();
    expect(peekNextHomeCelebration()).toBeNull();
  });

  it('keeps old and new streak states with reduced motion and completes safely', async () => {
    vi.useFakeTimers();
    mocks.reduceMotion = true;
    queueStreakUpCelebration(event, 'isolated-test-user', eventId);

    render(
      <MemoryRouter initialEntries={['/']}>
        <HomeCelebrationHost />
        <p>Início</p>
      </MemoryRouter>,
    );

    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(screen.getByRole('status', { name: 'Sequência: 8 semanas' })).toBeInTheDocument();
    expect(screen.getByText('7')).toHaveClass('streak-cinema__number--quiet-from');
    expect(screen.queryByTestId('fire-streak')).not.toBeInTheDocument();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(620);
    });
    expect(screen.getByText('8')).toBeInTheDocument();
    expect(mocks.playStreakUpCeremonySound).toHaveBeenCalledOnce();
    expect(mocks.successHaptic).toHaveBeenCalledOnce();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000);
    });
    expect(screen.queryByRole('status', { name: 'Sequência: 8 semanas' })).not.toBeInTheDocument();
    expect(isCelebrationNavLocked()).toBe(false);
  });

  it('brings the new number in over a one-shot fire animation', async () => {
    vi.useFakeTimers();
    queueStreakUpCelebration(event, 'isolated-test-user', eventId);

    render(
      <MemoryRouter initialEntries={['/']}>
        <HomeCelebrationHost />
        <p>Início</p>
      </MemoryRouter>,
    );

    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(screen.getByText('7')).toBeInTheDocument();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(680);
    });
    const fire = screen.getByTestId('fire-streak');
    const number = screen.getByText('8');
    expect(fire).toHaveAttribute('data-loop', 'false');
    expect(fire.compareDocumentPosition(number) & Node.DOCUMENT_POSITION_FOLLOWING).not.toBe(0);
    await act(async () => { await vi.advanceTimersByTimeAsync(2000); });
    expect(screen.queryByRole('status', { name: 'Sequência: 8 semanas' })).not.toBeInTheDocument();
  });
});
