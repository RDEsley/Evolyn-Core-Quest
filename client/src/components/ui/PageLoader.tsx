import { createContext, useCallback, useContext, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { BrotoLoader } from './BrotoLoader';

interface LoadingSlot {
  node: HTMLDivElement;
  priority: number;
}

const PageLoadingContext = createContext<{
  register: (slot: LoadingSlot) => () => void;
} | null>(null);

/** Um único player atravessa boot, import da rota e dados sem reiniciar a arte. */
export function PageLoadingProvider({ children }: { children: ReactNode }) {
  const slots = useRef(new Map<symbol, LoadingSlot>());
  const [target, setTarget] = useState<HTMLDivElement | null>(null);
  const [container] = useState(() => {
    if (typeof document === 'undefined') return null;
    const node = document.createElement('div');
    node.className = 'w-full';
    return node;
  });
  const register = useCallback((slot: LoadingSlot) => {
    const id = Symbol('page-loading');
    const publish = () => {
      let selected: LoadingSlot | null = null;
      for (const candidate of slots.current.values()) {
        if (!selected || candidate.priority > selected.priority) selected = candidate;
      }
      setTarget(selected?.node ?? null);
    };
    slots.current.set(id, slot);
    publish();
    return () => {
      slots.current.delete(id);
      publish();
    };
  }, []);
  const value = useMemo(() => ({ register }), [register]);

  useLayoutEffect(() => {
    if (target && container) target.appendChild(container);
    return () => container?.remove();
  }, [target, container]);

  return (
    <PageLoadingContext.Provider value={value}>
      {children}
      {target && container ? createPortal(<PageLoaderVisual embedded visibilityRoot={target} />, container) : null}
    </PageLoadingContext.Provider>
  );
}

/** Conserva o espaço de cada página; só o destino ativo recebe o player. */
export function PageLoader({ priority = 'page' }: { priority?: 'page' | 'boot' }) {
  const scope = useContext(PageLoadingContext);
  return scope ? <PageLoadingSlot register={scope.register} priority={priority} /> : <PageLoaderVisual />;
}

function PageLoadingSlot({ register, priority }: {
  register: (slot: LoadingSlot) => () => void;
  priority: 'page' | 'boot';
}) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!ref.current) return;
    return register({ node: ref.current, priority: priority === 'boot' ? 1 : 0 });
  }, [register, priority]);
  return <div ref={ref} className="page-loader flex w-full items-center justify-center" />;
}

/** Carregamento padrão: o Broto pulando, com um único status acessível. */
function PageLoaderVisual({ embedded = false }: { embedded?: boolean; visibilityRoot?: HTMLElement }) {
  return (
    <div
      className={`${embedded ? '' : 'page-loader '}flex w-full flex-col items-center justify-center text-center`}
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      <BrotoLoader />
    </div>
  );
}
