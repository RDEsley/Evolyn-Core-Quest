import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

interface Props {
  open: boolean;
  onClose: () => void;
  children: React.ReactNode;
  /** `wide` usa `.game-modal--wide`; `bare` não aplica nenhuma classe de painel (o filho controla o próprio layout). */
  variant?: 'default' | 'wide' | 'bare';
  overlayClassName?: string;
  panelClassName?: string;
  labelledBy?: string;
  describedBy?: string;
  role?: 'dialog' | 'alertdialog';
  /** Desliga fechar por Escape/clique fora — útil durante uma ação em andamento (ex.: compra). */
  disableDismiss?: boolean;
  /** Quando false, o diálogo recebe o foco (sem abrir teclado em um input). */
  autoFocus?: boolean;
  /** Quando false, não trava o scroll do body (útil para superfícies de página). */
  lockScroll?: boolean;
  /** Quando false, não faz focus trap — a navegação principal continua usável. */
  trapFocus?: boolean;
}

const FOCUSABLE_SELECTOR =
  'a[href], button, textarea, input, select, [tabindex]:not([tabindex="-1"])';

interface ModalEntry {
  panel: HTMLDivElement;
  overlay: HTMLDivElement;
  previouslyFocused: HTMLElement | null;
  lockScroll: boolean;
  trapFocus: boolean;
  previousOverlayInert: boolean;
  previousOverlayAriaHidden: string | null;
}

const modalStack: ModalEntry[] = [];
let previousBodyOverflow: string | null = null;
let previousRootInert: boolean | null = null;

function syncBodyScrollLock() {
  const shouldLock = modalStack.some((entry) => entry.lockScroll);
  if (shouldLock && previousBodyOverflow === null) {
    previousBodyOverflow = document.body.style.overflow;
  }
  if (shouldLock) {
    document.body.style.overflow = 'hidden';
  } else if (previousBodyOverflow !== null) {
    document.body.style.overflow = previousBodyOverflow;
    previousBodyOverflow = null;
  }
}

function syncModalLayers() {
  const root = document.getElementById('root');
  const shouldInertRoot = modalStack.some((entry) => entry.trapFocus);
  if (root && shouldInertRoot && previousRootInert === null) {
    previousRootInert = root.inert;
  }
  if (root && shouldInertRoot) {
    root.inert = true;
  } else if (root && previousRootInert !== null) {
    root.inert = previousRootInert;
    previousRootInert = null;
  }

  const top = modalStack.at(-1);
  for (const entry of modalStack) {
    const isTop = entry === top;
    entry.overlay.inert = !isTop;
    if (!isTop) entry.overlay.setAttribute('aria-hidden', 'true');
    else entry.overlay.removeAttribute('aria-hidden');
  }
}

function getFocusableItems(panel: HTMLElement) {
  return Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter((item) => {
    if (item.matches(':disabled, [aria-disabled="true"], [aria-hidden="true"], [hidden]')) return false;
    if (item.closest('[inert], [aria-hidden="true"], [hidden]')) return false;
    const style = window.getComputedStyle(item);
    return style.visibility !== 'hidden' && style.display !== 'none';
  });
}

/**
 * Primitivo de modal: portal + scroll lock + Escape + trap de foco.
 * Reaproveita as classes visuais `.game-modal-overlay`/`.game-modal` já existentes
 * para não introduzir nenhuma mudança visual nos modais migrados.
 */
export function Modal({
  open,
  onClose,
  children,
  variant = 'default',
  overlayClassName = '',
  panelClassName = '',
  labelledBy,
  describedBy,
  role = 'dialog',
  disableDismiss = false,
  autoFocus = true,
  lockScroll = true,
  trapFocus = true,
}: Props) {
  const panelRef = useRef<HTMLDivElement>(null);
  const previouslyFocused = useRef<HTMLElement | null>(null);

  // `onClose`/`disableDismiss` quase sempre chegam como closure nova a cada
  // render do dono do modal (ex.: `onClose={() => setX(null)}`). Se o efeito
  // abaixo dependesse deles, qualquer re-render do pai (inclusive um efeito
  // colateral irrelevante, tipo um `applyUser` em progresso) reexecutava o
  // "roubo de foco" (linha do `.focus()`) e derrubava o teclado numérico
  // do celular no meio da digitação — por isso ficam numa ref, só pra sempre
  // ler a versão mais recente sem disparar o efeito de novo.
  const onCloseRef = useRef(onClose);
  const disableDismissRef = useRef(disableDismiss);
  const autoFocusRef = useRef(autoFocus);
  const lockScrollRef = useRef(lockScroll);
  const trapFocusRef = useRef(trapFocus);
  useEffect(() => {
    onCloseRef.current = onClose;
    disableDismissRef.current = disableDismiss;
    autoFocusRef.current = autoFocus;
    lockScrollRef.current = lockScroll;
    trapFocusRef.current = trapFocus;
    const activeEntry = modalStack.find((entry) => entry.panel === panelRef.current);
    if (activeEntry) {
      activeEntry.lockScroll = lockScroll;
      activeEntry.trapFocus = trapFocus;
      syncBodyScrollLock();
      syncModalLayers();
    }
  });

  useEffect(() => {
    if (!open) return undefined;

    previouslyFocused.current = document.activeElement as HTMLElement | null;
    const panel = panelRef.current;
    if (!panel) return undefined;
    const overlay = panel.parentElement;
    if (!(overlay instanceof HTMLDivElement)) return undefined;
    const entry: ModalEntry = {
      panel,
      overlay,
      previouslyFocused: previouslyFocused.current,
      lockScroll: lockScrollRef.current,
      trapFocus: trapFocusRef.current,
      previousOverlayInert: overlay.inert,
      previousOverlayAriaHidden: overlay.getAttribute('aria-hidden'),
    };
    modalStack.push(entry);
    syncBodyScrollLock();
    syncModalLayers();

    if (autoFocusRef.current) {
      const focusable = getFocusableItems(panel)[0];
      (focusable ?? panel).focus();
    } else {
      panel.focus();
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (modalStack.at(-1) !== entry) return;
      if (event.key === 'Escape') {
        if (!disableDismissRef.current) onCloseRef.current();
        return;
      }
      if (!trapFocusRef.current || event.key !== 'Tab') return;

      const items = getFocusableItems(panel);
      if (items.length === 0) {
        event.preventDefault();
        panel.focus();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];

      if (event.shiftKey && (document.activeElement === first || !panel.contains(document.activeElement))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !panel.contains(document.activeElement))) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      const wasTop = modalStack.at(-1) === entry;
      const index = modalStack.indexOf(entry);
      if (index >= 0) {
        for (const laterEntry of modalStack.slice(index + 1)) {
          if (entry.overlay.contains(laterEntry.previouslyFocused)) {
            laterEntry.previouslyFocused = entry.previouslyFocused;
          }
        }
        modalStack.splice(index, 1);
      }
      overlay.inert = entry.previousOverlayInert;
      if (entry.previousOverlayAriaHidden === null) overlay.removeAttribute('aria-hidden');
      else overlay.setAttribute('aria-hidden', entry.previousOverlayAriaHidden);
      syncBodyScrollLock();
      syncModalLayers();
      if (wasTop && entry.previouslyFocused?.isConnected) entry.previouslyFocused.focus();
    };
  }, [open]);

  if (!open) return null;

  const panelClass =
    variant === 'bare'
      ? panelClassName
      : `game-modal ${variant === 'wide' ? 'game-modal--wide' : ''} ${panelClassName}`.trim();

  return createPortal(
    // `game-app` no overlay: o portal renderiza fora da árvore do app, e sem
    // essa classe os tokens --game-* não resolvem dentro do modal.
    <div
      className={`game-app game-modal-overlay ${overlayClassName}`.trim()}
      role="presentation"
      onClick={disableDismiss ? undefined : onClose}
    >
      <div
        ref={panelRef}
        className={panelClass}
        role={role}
        aria-modal={trapFocus || undefined}
        aria-labelledby={labelledBy}
        aria-describedby={describedBy}
        tabIndex={-1}
        onClick={(event) => event.stopPropagation()}
      >
        {children}
      </div>
    </div>,
    document.body,
  );
}
