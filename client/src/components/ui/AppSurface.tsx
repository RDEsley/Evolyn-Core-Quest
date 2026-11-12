import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { acquireBodyScrollLock } from '@/lib/body-scroll-lock';

interface Props {
  open: boolean;
  onClose: () => void;
  children: React.ReactNode;
  labelledBy: string;
  className?: string;
  coverBottomNav?: boolean;
  /** Fullscreen detail: navigation is hidden and focus stays inside the surface. */
  coverNavigation?: boolean;
  showCloseButton?: boolean;
  closeButtonLabel?: string;
}

interface SurfaceEntry {
  panel: HTMLDivElement;
  backdrop: HTMLDivElement;
  previousFocus: HTMLElement | null;
  onClose: () => void;
  coverNavigation: boolean;
}

const FOCUSABLE_SELECTOR = 'a[href], button, input, select, textarea, [tabindex]:not([tabindex="-1"])';
let nextSurfaceHistoryId = 0;

function getFocusableItems(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter((item) => {
    if (item.matches(':disabled, [aria-disabled="true"], [hidden]')) return false;
    if (item.closest('[inert], [aria-hidden="true"], [hidden]')) return false;
    for (let node: HTMLElement | null = item; node; node = node.parentElement) {
      const style = window.getComputedStyle(node);
      if (style.display === 'none' || style.visibility === 'hidden') return false;
    }
    return true;
  });
}

function getPersistentNavigationItems(): HTMLElement[] {
  if (surfaceStack.some((entry) => entry.coverNavigation)) return [];
  const selector = [
    '.game-app nav a[href]', '.game-app nav button', '.game-app nav input', '.game-app nav select', '.game-app nav textarea',
    '.game-app .top-navbar a[href]', '.game-app .top-navbar button', '.game-app .top-navbar input',
  ].join(',');
  return Array.from(document.querySelectorAll<HTMLElement>(selector)).filter((item) => {
    if (item.closest('.game-app main, [inert], [aria-hidden="true"], [hidden]')) return false;
    if (item.matches(':disabled, [aria-disabled="true"]')) return false;
    for (let node: HTMLElement | null = item; node; node = node.parentElement) {
      const style = window.getComputedStyle(node);
      if (style.display === 'none' || style.visibility === 'hidden') return false;
    }
    return true;
  });
}

const surfaceStack: SurfaceEntry[] = [];
let releaseBodyScroll: (() => void) | null = null;
let previousMainInert: boolean | null = null;

function syncSurfaceStack() {
  const main = document.querySelector<HTMLElement>('.game-app main');
  if (surfaceStack.length && previousMainInert === null && main) {
    previousMainInert = main.inert;
  }
  if (main && surfaceStack.length) main.inert = true;
  if (!surfaceStack.length && main && previousMainInert !== null) {
    main.inert = previousMainInert;
    previousMainInert = null;
  }

  const shouldLockBody = surfaceStack.length > 0;
  if (shouldLockBody && !releaseBodyScroll) releaseBodyScroll = acquireBodyScrollLock();
  else if (!shouldLockBody && releaseBodyScroll) {
    releaseBodyScroll();
    releaseBodyScroll = null;
  }

  const top = surfaceStack.at(-1);
  for (const entry of surfaceStack) {
    const isTop = entry === top;
    entry.panel.inert = !isTop;
    entry.backdrop.inert = !isTop;
    if (isTop) entry.backdrop.removeAttribute('aria-hidden');
    else entry.backdrop.setAttribute('aria-hidden', 'true');
  }
}

/** Page-like content; fullscreen details can also cover persistent navigation. */
export function AppSurface({
  open,
  onClose,
  children,
  labelledBy,
  className = '',
  coverBottomNav = false,
  coverNavigation = false,
  showCloseButton = false,
  closeButtonLabel = 'Fechar',
}: Props) {
  const panelRef = useRef<HTMLDivElement>(null);
  const backdropRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  const dismissRef = useRef<() => void>(() => closeRef.current());
  const historyIdRef = useRef<string | null>(null);
  const pendingHistoryCleanupRef = useRef<number | null>(null);

  useEffect(() => {
    closeRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) return undefined;
    if (pendingHistoryCleanupRef.current !== null) {
      window.clearTimeout(pendingHistoryCleanupRef.current);
      pendingHistoryCleanupRef.current = null;
    }
    const panel = panelRef.current;
    const backdrop = backdropRef.current;
    if (!panel || !backdrop) return undefined;

    const historyId = historyIdRef.current ?? `evolyn-surface-${++nextSurfaceHistoryId}`;
    historyIdRef.current = historyId;
    const pushHistoryEntry = () => {
      const currentState = window.history.state;
      const baseState = currentState && typeof currentState === 'object' ? currentState : {};
      window.history.pushState(
        { ...baseState, __evolynSurfaceEntry: historyId },
        '',
        window.location.href,
      );
    };
    if (window.history.state?.__evolynSurfaceEntry !== historyId) pushHistoryEntry();
    let historyEntryActive = true;
    let dismissed = false;
    let navigationTarget: HTMLElement | null = null;

    const entry: SurfaceEntry = {
      panel,
      backdrop,
      previousFocus: document.activeElement instanceof HTMLElement ? document.activeElement : null,
      onClose: () => {},
      coverNavigation,
    };
    const settleClose = (afterClosed?: () => void) => {
      window.setTimeout(() => {
        if (panel.isConnected && backdrop.isConnected) {
          pushHistoryEntry();
          historyEntryActive = true;
          dismissed = false;
          return;
        }
        afterClosed?.();
      }, 0);
    };
    entry.onClose = () => {
      if (dismissed) return;
      dismissed = true;
      if (historyEntryActive) {
        historyEntryActive = false;
        window.history.back();
      }
      closeRef.current();
      settleClose();
    };
    dismissRef.current = entry.onClose;
    surfaceStack.push(entry);
    syncSurfaceStack();
    panel.focus({ preventScroll: true });

    const onKeyDown = (event: KeyboardEvent) => {
      if (surfaceStack.at(-1) !== entry) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        entry.onClose();
        return;
      }
      if (event.key !== 'Tab') return;

      const surfaceItems = getFocusableItems(panel);
      const navItems = getPersistentNavigationItems();
      const firstSurface = surfaceItems[0];
      const lastSurface = surfaceItems.at(-1);
      const firstNav = navItems[0];
      const lastNav = navItems.at(-1);
      const active = document.activeElement;

      if (surfaceStack.some((layer) => layer.coverNavigation)) {
        if (!firstSurface) {
          event.preventDefault();
          panel.focus();
        } else if (event.shiftKey && (active === firstSurface || active === panel || !panel.contains(active))) {
          event.preventDefault();
          lastSurface?.focus();
        } else if (!event.shiftKey && (active === lastSurface || active === panel || !panel.contains(active))) {
          event.preventDefault();
          firstSurface.focus();
        }
        return;
      }

      if (!event.shiftKey && active === panel && firstSurface) {
        event.preventDefault();
        firstSurface.focus();
      } else if (!event.shiftKey && lastSurface && active === lastSurface && firstNav) {
        event.preventDefault();
        firstNav.focus();
      } else if (event.shiftKey && firstSurface && active === firstSurface && lastNav) {
        event.preventDefault();
        lastNav.focus();
      } else if (event.shiftKey && firstNav && active === firstNav && lastSurface) {
        event.preventDefault();
        lastSurface.focus();
      } else if (!event.shiftKey && lastNav && active === lastNav && firstSurface) {
        event.preventDefault();
        firstSurface.focus();
      }
    };
    const onNativeBack = (event: Event) => {
      if (surfaceStack.at(-1) !== entry) return;
      event.preventDefault();
      entry.onClose();
    };
    const onPopState = () => {
      if (surfaceStack.at(-1) !== entry) return;
      historyEntryActive = false;
      if (navigationTarget) {
        const target = navigationTarget;
        navigationTarget = null;
        dismissed = true;
        closeRef.current();
        settleClose(() => target.click());
        return;
      }
      if (dismissed) return;
      dismissed = true;
      closeRef.current();
      settleClose();
    };
    const onNavigationClick = (event: MouseEvent) => {
      if (surfaceStack.at(-1) !== entry || !historyEntryActive || dismissed) return;
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const target = event.target instanceof Element
        ? event.target.closest<HTMLElement>('.game-app nav a, .game-app nav button, .top-navbar a, .top-navbar button')
        : null;
      if (!target) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      navigationTarget = target;
      historyEntryActive = false;
      window.history.back();
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('click', onNavigationClick, true);
    window.addEventListener('popstate', onPopState);
    window.addEventListener('evolyn:back', onNativeBack);

    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('click', onNavigationClick, true);
      window.removeEventListener('popstate', onPopState);
      window.removeEventListener('evolyn:back', onNativeBack);
      if (historyEntryActive && window.history.state?.__evolynSurfaceEntry === historyId) {
        // StrictMode replays effects in development. Let the next setup reuse this entry.
        pendingHistoryCleanupRef.current = window.setTimeout(() => {
          if (window.history.state?.__evolynSurfaceEntry === historyId) window.history.back();
          historyIdRef.current = null;
          pendingHistoryCleanupRef.current = null;
        }, 0);
      } else {
        historyIdRef.current = null;
      }
      dismissRef.current = () => closeRef.current();
      const index = surfaceStack.indexOf(entry);
      if (index >= 0) surfaceStack.splice(index, 1);
      syncSurfaceStack();
      entry.previousFocus?.focus({ preventScroll: true });
    };
  }, [open, coverNavigation]);

  if (!open) return null;

  return createPortal(
    <div className={`app-surface-layer${coverBottomNav ? ' app-surface-layer--cover-bottom-nav' : ''}${coverNavigation ? ' app-surface-layer--cover-navigation' : ''}`}>
      <div
        ref={backdropRef}
        className="app-surface-scrim"
        aria-hidden="true"
        onMouseDown={(event) => {
          if (event.target === event.currentTarget && surfaceStack.at(-1)?.backdrop === event.currentTarget) {
            dismissRef.current();
          }
        }}
      />
      <div
        ref={panelRef}
        className={`ev app-surface${showCloseButton ? ' app-surface--with-close' : ''} ${className}`.trim()}
        role="dialog"
        aria-modal={coverNavigation ? 'true' : 'false'}
        aria-labelledby={labelledBy}
        tabIndex={-1}
      >
        {showCloseButton ? (
          <button type="button" className="app-surface__close" aria-label={closeButtonLabel} onClick={() => dismissRef.current()}>
            <X size={20} aria-hidden />
          </button>
        ) : null}
        <div className="app-surface__content">{children}</div>
      </div>
    </div>,
    document.body,
  );
}
