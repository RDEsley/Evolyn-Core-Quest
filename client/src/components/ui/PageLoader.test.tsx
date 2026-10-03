import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PageLoader } from './PageLoader';

const state = vi.hoisted(() => ({ style: 'evolyn', reduceMotion: false }));
const useAsset = vi.hoisted(() => vi.fn());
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
  LottieView: ({ data, fallback, loop, contain }: {
    data: unknown; fallback: React.ReactNode; loop: boolean; contain: boolean;
  }) => data ? <span data-testid="loading-animation" data-loop={loop} data-contain={contain} /> : fallback,
}));

describe('carregamento padrão Evolyn', () => {
  beforeEach(() => {
    state.style = 'evolyn';
    state.reduceMotion = false;
    useAsset.mockReset().mockReturnValue({ layers: [] });
  });

  it('usa a animação do sistema em loop e um único status acessível', () => {
    render(<PageLoader />);
    expect(screen.getAllByRole('status')).toHaveLength(1);
    expect(screen.getByRole('status')).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByText('Carregando...')).toBeInTheDocument();
    expect(screen.getByTestId('loading-animation')).toHaveAttribute('data-loop', 'true');
    expect(screen.getByTestId('loading-animation')).toHaveAttribute('data-contain', 'true');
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
});
