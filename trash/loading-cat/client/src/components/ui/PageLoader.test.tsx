import { StrictMode, Suspense, lazy, useEffect } from 'react';
import { act, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PageLoader, PageLoadingProvider } from './PageLoader';

const state = vi.hoisted(() => ({ style: 'evolyn', reduceMotion: false }));
const useAsset = vi.hoisted(() => vi.fn());
const animationLifecycle = vi.hoisted(() => ({ mounted: vi.fn(), unmounted: vi.fn() }));
vi.mock('@/config/system-loading', () => ({
  get SYSTEM_LOADING_STYLE() { return state.style; },
  SYSTEM_LOADING_ASSET: '/assets/loading_evolyn.json?v=test',
}));
vi.mock('@/hooks/useLottieAsset', () => ({ useLottieAsset: useAsset }));
vi.mock('framer-motion', async (importOriginal) => ({
  ...await importOriginal<typeof import('framer-motion')>(),
  useReducedMotion: () => state.reduceMotion,
}));
vi.mock('./LottieView', () => ({
  LottieView: function MockLottieView({ data, fallback, loop, contain, subframes }: {
    data: unknown; fallback: React.ReactNode; loop: boolean; contain: boolean; subframes?: boolean;
  }) {
    useEffect(() => {
      animationLifecycle.mounted();
      return animationLifecycle.unmounted;
    }, []);
    return data ? <span data-testid="loading-animation" data-loop={loop} data-contain={contain} data-subframes={subframes} /> : fallback;
  },
}));

describe('carregamento padrão Evolyn', () => {
  beforeEach(() => {
    state.style = 'evolyn';
    state.reduceMotion = false;
    useAsset.mockReset().mockReturnValue({ layers: [] });
    animationLifecycle.mounted.mockClear();
    animationLifecycle.unmounted.mockClear();
  });

  it('usa a animação do sistema em loop e um único status acessível', () => {
    render(<PageLoader />);
    expect(screen.getAllByRole('status')).toHaveLength(1);
    expect(screen.getByRole('status')).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByText('Carregando...')).toBeInTheDocument();
    expect(screen.getByTestId('loading-animation')).toHaveAttribute('data-loop', 'true');
    expect(screen.getByTestId('loading-animation')).toHaveAttribute('data-contain', 'true');
    expect(screen.getByTestId('loading-animation')).toHaveAttribute('data-subframes', 'false');
    expect(useAsset).toHaveBeenCalledWith('/assets/loading_evolyn.json?v=test', true);
  });

  it('mantém marca estática visível durante falha ou carregamento do asset', () => {
    useAsset.mockReturnValue(null);
    const { container } = render(<PageLoader />);
    expect(container.querySelector('img[alt=""]')).toBeInTheDocument();
    expect(screen.queryByTestId('loading-animation')).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toBeInTheDocument();
  });

  it('respeita movimento reduzido mesmo com o JSON já em cache', () => {
    state.reduceMotion = true;
    const { container } = render(<PageLoader />);
    expect(useAsset).toHaveBeenCalledWith('/assets/loading_evolyn.json?v=test', false);
    expect(screen.queryByTestId('loading-animation')).not.toBeInTheDocument();
    expect(container.querySelector('img[alt=""]')).toBeInTheDocument();
  });

  it('permite reativar o loader anterior sem carregar a nova animação', () => {
    state.style = 'legacy';
    const { container } = render(<PageLoader />);
    expect(container.querySelector('.game-loading-mark')).toBeInTheDocument();
    expect(useAsset).not.toHaveBeenCalled();
    expect(screen.getAllByRole('status')).toHaveLength(1);
  });

  it('shares one player between boot and page slots, preserving it when boot finishes', () => {
    function Stages({ boot }: { boot: boolean }) {
      return (
        <PageLoadingProvider>
          <section data-testid="page"><PageLoader /></section>
          {boot && <section data-testid="boot"><PageLoader priority="boot" /></section>}
        </PageLoadingProvider>
      );
    }
    const view = render(<Stages boot />);
    const animation = screen.getByTestId('loading-animation');
    expect(screen.getAllByRole('status')).toHaveLength(1);
    expect(screen.getByTestId('boot')).toContainElement(animation);
    expect(screen.getByTestId('page')).not.toContainElement(animation);
    expect(animationLifecycle.mounted).toHaveBeenCalledTimes(1);

    view.rerender(<Stages boot={false} />);
    expect(screen.getByTestId('page')).toContainElement(animation);
    expect(screen.getByTestId('loading-animation')).toBe(animation);
    expect(animationLifecycle.mounted).toHaveBeenCalledTimes(1);
    expect(animationLifecycle.unmounted).not.toHaveBeenCalled();
    view.unmount();
    expect(animationLifecycle.unmounted).toHaveBeenCalledTimes(1);
  });

  it('preserves the same player from the route Suspense fallback to data loading', async () => {
    let resolveModule!: (module: { default: () => React.ReactNode }) => void;
    const Page = lazy(() => new Promise<{ default: () => React.ReactNode }>((resolve) => { resolveModule = resolve; }));
    const view = render(
      <PageLoadingProvider>
        <Suspense fallback={<section data-testid="chunk"><PageLoader /></section>}>
          <Page />
        </Suspense>
      </PageLoadingProvider>,
    );
    const animation = screen.getByTestId('loading-animation');
    expect(screen.getByTestId('chunk')).toContainElement(animation);
    await act(async () => resolveModule({ default: () => <section data-testid="data"><PageLoader /></section> }));
    expect(screen.getByTestId('data')).toContainElement(animation);
    expect(screen.getByTestId('loading-animation')).toBe(animation);
    expect(animationLifecycle.mounted).toHaveBeenCalledTimes(1);
    expect(animationLifecycle.unmounted).not.toHaveBeenCalled();
    view.rerender(<PageLoadingProvider><p>Página pronta</p></PageLoadingProvider>);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(animationLifecycle.unmounted).toHaveBeenCalledTimes(1);
  });

  it('keeps one active slot through StrictMode and cleans up every player after completion', () => {
    const view = render(
      <StrictMode>
        <PageLoadingProvider><PageLoader /><PageLoader /></PageLoadingProvider>
      </StrictMode>,
    );
    expect(screen.getAllByRole('status')).toHaveLength(1);
    expect(screen.getAllByTestId('loading-animation')).toHaveLength(1);
    view.rerender(<StrictMode><PageLoadingProvider><p>Pronto</p></PageLoadingProvider></StrictMode>);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(animationLifecycle.unmounted.mock.calls.length).toBe(animationLifecycle.mounted.mock.calls.length);
  });
});
