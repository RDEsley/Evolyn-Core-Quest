import { render, screen } from '@testing-library/react';
import { useContext } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppProvider } from './AppContext';
import { AppContext } from './app-context';

const mocks = vi.hoisted(() => ({
  getDashboardStats: vi.fn(),
  getDaySnapshot: vi.fn(),
  applyUser: vi.fn(),
  markDataReady: vi.fn(),
  authUser: { id: 'qa-user' },
}));

vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({ user: mocks.authUser, applyUser: mocks.applyUser }),
}));
vi.mock('@/context/boot-readiness', () => ({
  useBootReadiness: () => ({ markDataReady: mocks.markDataReady }),
}));
vi.mock('@/lib/api', () => ({
  completeWorkout: vi.fn(),
  getDashboardRecommendations: vi.fn(),
  getDashboardStats: mocks.getDashboardStats,
  getExercises: vi.fn(),
  getMe: vi.fn(),
  getWorkoutHistory: vi.fn(),
  updateUserDados: vi.fn(),
}));
vi.mock('@/lib/api/day', () => ({
  getDaySnapshot: mocks.getDaySnapshot,
}));
vi.mock('@/lib/user-dados', () => ({
  buildMigrationPatch: vi.fn(() => null),
  clearLegacyLocalData: vi.fn(),
  getRepSchemesForNivel: vi.fn(() => []),
  hydrateUserDadosFromAccount: vi.fn(() => ({})),
  mergeUserDadosSalvos: vi.fn(() => ({})),
}));
vi.mock('@/lib/game-toast', () => ({ showGameToast: vi.fn() }));

function ReadinessProbe() {
  const value = useContext(AppContext);
  return (
    <div>
      <span>{value?.loading ? 'global-loading' : 'global-ready'}</span>
      <span>{value?.daySnapshotLoading ? 'day-loading' : 'day-ready'}</span>
    </div>
  );
}

describe('AppProvider optional day snapshot', () => {
  beforeEach(() => {
    mocks.getDashboardStats.mockReset();
    mocks.getDaySnapshot.mockReset();
    mocks.applyUser.mockReset();
    mocks.getDashboardStats.mockResolvedValue({ streak_frozen_notice: false, streak_atual: 0 });
    mocks.getDaySnapshot.mockImplementation(() => new Promise(() => undefined));
  });

  it('releases essential app readiness while the optional day summary is still pending', async () => {
    render(<AppProvider><ReadinessProbe /></AppProvider>);

    expect(await screen.findByText('global-ready')).toBeInTheDocument();
    expect(screen.getByText('day-loading')).toBeInTheDocument();
    expect(mocks.getDaySnapshot).toHaveBeenCalledOnce();
  });
});
