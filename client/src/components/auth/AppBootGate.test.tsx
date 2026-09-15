import { act, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppBootGate } from './AppBootGate';

const authState = { loading: true, isAuthenticated: false };
const readinessState = { dataReady: false, resetDataReady: vi.fn() };

vi.mock('@/hooks/useAuth', () => ({ useAuth: () => authState }));
vi.mock('@/context/boot-readiness', () => ({ useBootReadiness: () => readinessState }));
vi.mock('@/components/auth/AppBootScreen', () => ({
  AppBootScreen: () => <div data-testid="boot-screen">Inicializando</div>,
}));
vi.mock('@/lib/platform/native-runtime', () => ({ hideNativeSplash: vi.fn() }));

describe('AppBootGate', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    document.documentElement.className = '';
    authState.loading = true;
    authState.isAuthenticated = false;
    readinessState.dataReady = false;
    readinessState.resetDataReady.mockClear();
  });

  it('shows once at document start and never returns after a later blocking state', () => {
    sessionStorage.clear();
    const view = render(<AppBootGate><main>Aplicativo</main></AppBootGate>);
    expect(screen.getByTestId('boot-screen')).toBeInTheDocument();

    authState.loading = false;
    readinessState.dataReady = true;
    view.rerender(<AppBootGate><main>Aplicativo</main></AppBootGate>);
    act(() => vi.advanceTimersByTime(250));
    expect(screen.queryByTestId('boot-screen')).not.toBeInTheDocument();
    expect(document.documentElement).toHaveClass('evolyn-booted');
    expect(sessionStorage.getItem('evolyn:boot-completed')).toBe('1');

    authState.loading = true;
    readinessState.dataReady = false;
    view.rerender(<AppBootGate><main>Aplicativo</main></AppBootGate>);
    expect(screen.queryByTestId('boot-screen')).not.toBeInTheDocument();
  });
});
