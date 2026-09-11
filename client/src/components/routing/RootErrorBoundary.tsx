import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
  onReset?: () => void;
}

interface State {
  hasError: boolean;
  message: string;
}

/**
 * Boundary de raiz — fora do Router. Sem Link/hooks de navegação.
 * Evita tela branca silenciosa quando providers/hosts autenticados quebram.
 */
export class RootErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: unknown): State {
    const message = error instanceof Error ? error.message : 'Erro inesperado';
    return { hasError: true, message };
  }

  componentDidCatch(error: unknown, info: ErrorInfo) {
    console.error('RootErrorBoundary:', error, info.componentStack);
  }

  private handleRetry = () => {
    this.setState({ hasError: false, message: '' });
    this.props.onReset?.();
  };

  private handleReload = () => {
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) return this.props.children;

    return (
      <div className="root-fatal" role="alert">
        <div className="root-fatal__card">
          <img
            src="/brand/app-icon-192.png"
            alt=""
            width={64}
            height={64}
            className="root-fatal__logo"
          />
          <h1 className="root-fatal__title">Não foi possível iniciar o Evolyn</h1>
          <p className="root-fatal__copy">
            Algo falhou ao abrir o app. Seus dados continuam salvos — tente de novo ou
            recarregue.
          </p>
          <div className="root-fatal__actions">
            <button type="button" className="root-fatal__btn root-fatal__btn--primary" onClick={this.handleRetry}>
              Tentar novamente
            </button>
            <button type="button" className="root-fatal__btn" onClick={this.handleReload}>
              Recarregar app
            </button>
          </div>
        </div>
      </div>
    );
  }
}
