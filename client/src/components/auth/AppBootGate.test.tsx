import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppBootGate } from './AppBootGate';

const authState = { loading: true, isAuthenticated: false };
const readinessState = { dataReady: false, resetDataReady: vi.fn() };

vi.mock('@/hooks/useAuth', () => ({ useAuth: () => authState }));
vi.mock('@/context/boot-readiness', () => ({ useBootReadiness: () => readinessState }));
vi.mock('@/lib/platform/native-runtime', () => ({ hideNativeSplash: vi.fn() }));

describe('AppBootGate', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  beforeEach(() => {
    vi.useFakeTimers();
    document.documentElement.className = '';
    authState.loading = true;
    authState.isAuthenticated = false;
    readinessState.dataReady = false;
    readinessState.resetDataReady.mockClear();
    sessionStorage.clear();
  });

  it('keeps the app visible while boot dependencies settle', () => {
    const view = render(<AppBootGate><main>Aplicativo</main></AppBootGate>);
    expect(screen.getByText('Aplicativo')).toBeInTheDocument();
    expect(screen.queryByTestId('boot-screen')).not.toBeInTheDocument();

    authState.loading = false;
    readinessState.dataReady = true;
    view.rerender(<AppBootGate><main>Aplicativo</main></AppBootGate>);
    expect(document.documentElement).toHaveClass('evolyn-booted');

    authState.loading = true;
    readinessState.dataReady = false;
    view.rerender(<AppBootGate><main>Aplicativo</main></AppBootGate>);
    expect(screen.queryByTestId('boot-screen')).not.toBeInTheDocument();
  });

  it('does not replay after a remount in the same document', () => {
    document.documentElement.classList.add('evolyn-booted');
    render(<AppBootGate><main>Aplicativo</main></AppBootGate>);
    expect(screen.queryByTestId('boot-screen')).not.toBeInTheDocument();
    expect(sessionStorage.getItem('evolyn:boot-completed')).toBeNull();
  });

  it('releases the document boot even when a dependency stays pending', () => {
    render(<AppBootGate><main>Aplicativo</main></AppBootGate>);
    expect(screen.getByText('Aplicativo')).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(8_000));
    expect(screen.queryByTestId('boot-screen')).not.toBeInTheDocument();
    expect(document.documentElement).toHaveClass('evolyn-booted');
  });
});
