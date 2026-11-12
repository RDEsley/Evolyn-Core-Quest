import { createContext, useCallback, useContext, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { motion, useReducedMotion } from 'framer-motion';
import { LoadingMascot } from './LoadingMascot';
import { SYSTEM_LOADING_STYLE } from '@/config/system-loading';
import { EvolynLoadingAnimation } from './EvolynLoadingAnimation';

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

/** A configuração antiga continua disponível, inclusive dentro do coordenador. */
function PageLoaderVisual({ embedded = false, visibilityRoot }: { embedded?: boolean; visibilityRoot?: HTMLElement }) {
  if (SYSTEM_LOADING_STYLE === 'legacy') return <LegacyPageLoader embedded={embedded} />;
  return (
    <div className={`${embedded ? '' : 'page-loader '}flex w-full flex-col items-center justify-center gap-3 px-4 py-4 text-center`} role="status" aria-live="polite" aria-busy="true">
      <EvolynLoadingAnimation visibilityRoot={visibilityRoot} />
      <p className="text-sm font-bold tracking-wide text-stone-500">Carregando...</p>
    </div>
  );
}

/** Preservado para reativação pela configuração compartilhada. */
function LegacyPageLoader({ embedded = false }: { embedded?: boolean }) {
  const reduceMotion = useReducedMotion();
  return (
    <div className={`${embedded ? '' : 'page-loader '}flex w-full flex-col items-center justify-center gap-6 px-4 py-8 text-center`} role="status" aria-live="polite" aria-busy="true">
      <div className="relative flex h-36 w-36 items-center justify-center">
        <motion.div
          className="absolute inset-0 rounded-full bg-emerald-400/15 blur-2xl"
          animate={reduceMotion ? { opacity: 0.55, scale: 1 } : { opacity: [0.45, 0.85, 0.45], scale: [0.96, 1.04, 0.96] }}
          transition={reduceMotion ? { duration: 0 } : { duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
        />
        <LoadingMascot className="relative h-28 w-28" />
      </div>

      <div className="w-full max-w-md space-y-3 rounded-3xl border border-stone-200/80 bg-white/70 p-4 shadow-[0_18px_50px_rgba(15,23,42,0.08)] backdrop-blur-sm">
        <motion.div
          className="h-4 w-40 rounded-full bg-stone-200/90"
          animate={reduceMotion ? { opacity: 0.72 } : { opacity: [0.45, 1, 0.45], scaleX: [0.98, 1, 0.98] }}
          transition={reduceMotion ? { duration: 0 } : { duration: 1.45, repeat: Infinity, ease: 'easeInOut' }}
        />
        <motion.div
          className="h-3 w-full rounded-full bg-stone-200/80"
          animate={reduceMotion ? { opacity: 0.72 } : { opacity: [0.5, 0.95, 0.5] }}
          transition={reduceMotion ? { duration: 0 } : { duration: 1.25, repeat: Infinity, ease: 'easeInOut', delay: 0.08 }}
        />
        <motion.div
          className="h-3 w-5/6 rounded-full bg-stone-200/80"
          animate={reduceMotion ? { opacity: 0.72 } : { opacity: [0.45, 0.9, 0.45] }}
          transition={reduceMotion ? { duration: 0 } : { duration: 1.25, repeat: Infinity, ease: 'easeInOut', delay: 0.16 }}
        />
        <div className="grid grid-cols-3 gap-3 pt-2">
          {Array.from({ length: 3 }).map((_, index) => (
            <motion.span
              key={index}
              className="h-16 rounded-2xl bg-stone-200/75"
              animate={reduceMotion ? { opacity: 0.72 } : { opacity: [0.4, 0.95, 0.4] }}
              transition={reduceMotion ? { duration: 0 } : {
                duration: 1.1,
                repeat: Infinity,
                ease: 'easeInOut',
                delay: index * 0.12,
              }}
            />
          ))}
        </div>
      </div>

      <p className="text-sm font-bold tracking-wide text-stone-500">Carregando...</p>
    </div>
  );
}
