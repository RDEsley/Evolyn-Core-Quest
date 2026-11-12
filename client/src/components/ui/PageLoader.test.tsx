import { StrictMode, Suspense, lazy } from 'react';
import { act, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PageLoader, PageLoadingProvider } from './PageLoader';

describe('carregamento padrão (Broto)', () => {
  it('mostra o Broto com um único status acessível, sem arquivo de animação', () => {
    const { container } = render(<PageLoader />);
    expect(screen.getAllByRole('status')).toHaveLength(1);
    expect(screen.getByRole('status')).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByText('Carregando')).toBeInTheDocument();
    expect(container.querySelector('.broto-loader .broto svg')).toBeInTheDocument();
  });

  it('o mesmo Broto atravessa o boot e a página sem ser recriado', () => {
    function Stages({ boot }: { boot: boolean }) {
      return (
        <PageLoadingProvider>
          <section data-testid="page"><PageLoader /></section>
          {boot && <section data-testid="boot"><PageLoader priority="boot" /></section>}
        </PageLoadingProvider>
      );
    }
    const view = render(<Stages boot />);
    const loader = screen.getByRole('status');
    expect(screen.getByTestId('boot')).toContainElement(loader);
    view.rerender(<Stages boot={false} />);
    expect(screen.getByTestId('page')).toContainElement(loader);
    expect(screen.getByRole('status')).toBe(loader);
  });

  it('continua o mesmo do fallback da rota até o carregamento de dados', async () => {
    let resolveModule!: (module: { default: () => React.ReactNode }) => void;
    const Page = lazy(() => new Promise<{ default: () => React.ReactNode }>((resolve) => { resolveModule = resolve; }));
    const view = render(
      <PageLoadingProvider>
        <Suspense fallback={<section data-testid="chunk"><PageLoader /></section>}>
          <Page />
        </Suspense>
      </PageLoadingProvider>,
    );
    const loader = screen.getByRole('status');
    await act(async () => resolveModule({ default: () => <section data-testid="data"><PageLoader /></section> }));
    expect(screen.getByTestId('data')).toContainElement(loader);
    view.rerender(<PageLoadingProvider><p>Página pronta</p></PageLoadingProvider>);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('mantém um só status no StrictMode', () => {
    render(
      <StrictMode>
        <PageLoadingProvider><PageLoader /><PageLoader /></PageLoadingProvider>
      </StrictMode>,
    );
    expect(screen.getAllByRole('status')).toHaveLength(1);
  });
});
