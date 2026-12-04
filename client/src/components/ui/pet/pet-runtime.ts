import { useEffect, useState, useSyncExternalStore, type RefObject } from 'react';

// ——— "Reduzir movimento", acompanhando a mudança em tempo real ———

const REDUCE_QUERY = '(prefers-reduced-motion: reduce)';

function reduceMedia(): MediaQueryList | null {
  try {
    return typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(REDUCE_QUERY) : null;
  } catch {
    return null;
  }
}

function subscribeReduce(listener: () => void) {
  const media = reduceMedia();
  if (!media) return () => undefined;
  media.addEventListener?.('change', listener);
  return () => media.removeEventListener?.('change', listener);
}

export function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(subscribeReduce, () => reduceMedia()?.matches ?? false, () => false);
}

// ——— Visível na tela: um observador para todos os pets ———

const visibility = new WeakMap<Element, (visible: boolean) => void>();
let observer: IntersectionObserver | null = null;

function sharedObserver(): IntersectionObserver | null {
  if (typeof IntersectionObserver === 'undefined') return null;
  observer ??= new IntersectionObserver(
    (entries) => {
      for (const entry of entries) visibility.get(entry.target)?.(entry.isIntersecting);
    },
    { rootMargin: '48px' },
  );
  return observer;
}

/** O pet só anima e reage quando está na tela e a aba está aberta. */
export function usePetVisible(ref: RefObject<Element | null>, enabled: boolean): boolean {
  const [inView, setInView] = useState(true);
  const [pageVisible, setPageVisible] = useState(() => typeof document === 'undefined' || document.visibilityState !== 'hidden');

  useEffect(() => {
    const node = ref.current;
    const io = enabled ? sharedObserver() : null;
    if (!node || !io) return undefined;
    visibility.set(node, setInView);
    io.observe(node);
    return () => {
      io.unobserve(node);
      visibility.delete(node);
    };
  }, [ref, enabled]);

  useEffect(() => {
    if (!enabled || typeof document === 'undefined') return undefined;
    const update = () => setPageVisible(document.visibilityState !== 'hidden');
    document.addEventListener('visibilitychange', update);
    return () => document.removeEventListener('visibilitychange', update);
  }, [enabled]);

  return inView && pageVisible;
}

/** Sorteio entre `min` e `max`. */
export function between(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

export function pick<T>(items: readonly T[]): T {
  return items[Math.floor(Math.random() * items.length)]!;
}
