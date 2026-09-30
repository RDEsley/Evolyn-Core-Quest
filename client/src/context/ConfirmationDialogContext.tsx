import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, CircleHelp } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { GameButton } from '@/components/ui/GameButton';
import { ConfirmationContext, type ConfirmActionOptions } from './confirmation-dialog-context';

export function ConfirmationDialogProvider({ children }: { children: React.ReactNode }) {
  const [options, setOptions] = useState<ConfirmActionOptions | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const resolveAction = useRef<((result: boolean) => void) | null>(null);

  const confirmAction = useCallback((next: ConfirmActionOptions) => new Promise<boolean>((resolve) => {
    resolveAction.current?.(false);
    resolveAction.current = resolve;
    setError('');
    setOptions(next);
  }), []);

  const finish = useCallback(async (result: boolean) => {
    if (pending) return;
    if (result && options?.onConfirm) {
      setPending(true);
      try {
        await options.onConfirm();
      } catch {
        setError('Não foi possível concluir agora. Tente novamente.');
        setPending(false);
        return;
      }
      setPending(false);
    }
    resolveAction.current?.(result);
    resolveAction.current = null;
    setOptions(null);
    setError('');
  }, [options, pending]);

  useEffect(() => () => {
    resolveAction.current?.(false);
    resolveAction.current = null;
  }, []);

  const value = useMemo(() => ({ confirmAction }), [confirmAction]);
  const Icon = options?.icon ?? (options?.variant === 'destructive' ? AlertTriangle : CircleHelp);

  return (
    <ConfirmationContext.Provider value={value}>
      {children}
      <Modal
        open={options !== null}
        onClose={() => finish(false)}
        role="alertdialog"
        labelledBy="confirmation-dialog-title"
        describedBy="confirmation-dialog-description"
        panelClassName="confirmation-dialog"
        disableDismiss={pending}
      >
        {options ? (
          <div className="confirmation-dialog__content">
            <span className={`confirmation-dialog__icon${options.variant === 'destructive' ? ' is-destructive' : ''}`} aria-hidden>
              <Icon size={21} />
            </span>
            <div className="confirmation-dialog__copy">
              <h2 id="confirmation-dialog-title">{options.title}</h2>
              <p id="confirmation-dialog-description">{options.description}</p>
              {error ? <p className="confirmation-dialog__error" role="alert">{error}</p> : null}
            </div>
            <div className="confirmation-dialog__actions">
              <GameButton variant="secondary" disabled={pending} onClick={() => finish(false)}>
                {options.cancelLabel ?? 'Cancelar'}
              </GameButton>
              <GameButton
                className={options.variant === 'destructive' ? 'confirmation-dialog__confirm--destructive' : ''}
                disabled={pending}
                aria-busy={pending}
                onClick={() => finish(true)}
              >
                {pending ? 'Aguarde…' : options.confirmLabel ?? 'Confirmar'}
              </GameButton>
            </div>
          </div>
        ) : null}
      </Modal>
    </ConfirmationContext.Provider>
  );
}
