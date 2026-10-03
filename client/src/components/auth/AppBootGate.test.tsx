import { useEffect } from 'react';
import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppBootGate } from './AppBootGate';
import { hideNativeSplash } from '@/lib/platform/native-runtime';

const authState = { loading: true, isAuthenticated: false };
const readinessState = { dataReady: false, resetDataReady: vi.fn() };
const frameCallbacks = new Map<number, FrameRequestCallback>();
let frameId = 0;

vi.mock('@/hooks/useAuth', () => ({ useAuth: () => authState }));
vi.mock('@/context/boot-readiness', () => ({ useBootReadiness: () => readinessState }));
vi.mock('@/lib/platform/native-runtime', () => ({
  hideNativeSplash: vi.fn(async () => undefined),
}));
vi.mock('./AppBootScreen', () => ({
  AppBootScreen: () => (
    <div role="status" aria-label="Carregando Evolyn">
      Novo loading
    </div>
  ),
}));

function paintFrame() {
  const callbacks = [...frameCallbacks.values()];
  frameCallbacks.clear();
  act(() => callbacks.forEach((callback) => callback(16)));
}

describe('AppBootGate', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  beforeEach(() => {
    vi.useFakeTimers();
    document.documentElement.className = '';
    authState.loading = true;
    authState.isAuthenticated = false;
    readinessState.dataReady = false;
    readinessState.resetDataReady.mockClear();
    vi.mocked(hideNativeSplash).mockClear();
    frameCallbacks.clear();
    frameId = 0;
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
      const id = ++frameId;
      frameCallbacks.set(id, callback);
      return id;
    });
    vi.stubGlobal('cancelAnimationFrame', (id: number) => frameCallbacks.delete(id));
    sessionStorage.clear();
  });

  it('keeps children mounted behind one accessible cold-start loading', () => {
    const mounted = vi.fn();
    const unmounted = vi.fn();
    function Content() {
      useEffect(() => {
        mounted();
        return unmounted;
      }, []);
      return (
        <main>
          <div role="status">Loading da rota</div>
        </main>
      );
    }
    const view = render(
      <AppBootGate>
        <Content />
      </AppBootGate>,
    );
    const content = screen.getByText('Loading da rota').closest('.app-boot-content');
    expect(mounted).toHaveBeenCalledTimes(1);
    expect(content).toHaveAttribute('inert');
    expect(content).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getAllByRole('status')).toHaveLength(1);
    expect(screen.getByRole('status', { name: 'Carregando Evolyn' })).toBeInTheDocument();

    authState.loading = false;
    view.rerender(
      <AppBootGate>
        <Content />
      </AppBootGate>,
    );
    expect(screen.queryByTestId('boot-screen')).not.toBeInTheDocument();
    expect(content).not.toHaveAttribute('inert');
    expect(content).not.toHaveAttribute('aria-hidden');
    expect(document.documentElement).toHaveClass('evolyn-booted');
    expect(unmounted).not.toHaveBeenCalled();

    authState.loading = true;
    readinessState.dataReady = false;
    view.rerender(
      <AppBootGate>
        <Content />
      </AppBootGate>,
    );
    expect(screen.queryByTestId('boot-screen')).not.toBeInTheDocument();
    expect(mounted).toHaveBeenCalledTimes(1);
  });

  it('waits for authenticated critical data after auth settles', () => {
    authState.isAuthenticated = true;
    const view = render(
      <AppBootGate>
        <main>Aplicativo</main>
      </AppBootGate>,
    );
    authState.loading = false;
    view.rerender(
      <AppBootGate>
        <main>Aplicativo</main>
      </AppBootGate>,
    );
    expect(screen.getByTestId('boot-screen')).toBeInTheDocument();
    expect(document.documentElement).not.toHaveClass('evolyn-booted');

    readinessState.dataReady = true;
    view.rerender(
      <AppBootGate>
        <main>Aplicativo</main>
      </AppBootGate>,
    );
    expect(screen.queryByTestId('boot-screen')).not.toBeInTheDocument();
    expect(document.documentElement).toHaveClass('evolyn-booted');
  });

  it('does not flash the overlay when boot dependencies are already ready', () => {
    authState.loading = false;
    render(
      <AppBootGate>
        <main>Aplicativo</main>
      </AppBootGate>,
    );
    expect(screen.queryByTestId('boot-screen')).not.toBeInTheDocument();
    expect(document.documentElement).toHaveClass('evolyn-booted');
    expect(frameCallbacks.size).toBe(0);
    expect(hideNativeSplash).toHaveBeenCalledTimes(1);
  });

  it('does not replay after a remount in the same document', () => {
    document.documentElement.classList.add('evolyn-booted');
    render(
      <AppBootGate>
        <main>Aplicativo</main>
      </AppBootGate>,
    );
    expect(screen.queryByTestId('boot-screen')).not.toBeInTheDocument();
    expect(frameCallbacks.size).toBe(0);
    expect(sessionStorage.getItem('evolyn:boot-completed')).toBeNull();
  });

  it('releases boot after eight seconds when a dependency stays pending', () => {
    render(
      <AppBootGate>
        <main>Aplicativo</main>
      </AppBootGate>,
    );
    expect(screen.getByTestId('boot-screen')).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(8_000));
    expect(screen.queryByTestId('boot-screen')).not.toBeInTheDocument();
    expect(screen.getByText('Aplicativo').closest('.app-boot-content')).not.toHaveAttribute(
      'inert',
    );
    expect(document.documentElement).toHaveClass('evolyn-booted');
    expect(hideNativeSplash).toHaveBeenCalledTimes(1);
  });

  it('hides the native splash after React paints without waiting for readiness', () => {
    const view = render(
      <AppBootGate>
        <main>Aplicativo</main>
      </AppBootGate>,
    );
    expect(hideNativeSplash).not.toHaveBeenCalled();
    paintFrame();
    expect(hideNativeSplash).not.toHaveBeenCalled();
    paintFrame();
    expect(hideNativeSplash).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('boot-screen')).toBeInTheDocument();

    authState.loading = false;
    view.rerender(
      <AppBootGate>
        <main>Aplicativo</main>
      </AppBootGate>,
    );
    expect(hideNativeSplash).toHaveBeenCalledTimes(2);
    expect(screen.queryByTestId('boot-screen')).not.toBeInTheDocument();
  });

  it('cleans up frames and the deadline when unmounted during boot', () => {
    const view = render(
      <AppBootGate>
        <main>Aplicativo</main>
      </AppBootGate>,
    );
    paintFrame();
    expect(frameCallbacks.size).toBe(1);
    view.unmount();
    expect(frameCallbacks.size).toBe(0);
    expect(document.documentElement).not.toHaveClass('evolyn-boot-active');
    act(() => vi.advanceTimersByTime(8_000));
    expect(hideNativeSplash).not.toHaveBeenCalled();
    expect(document.documentElement).not.toHaveClass('evolyn-booted');
  });
});
