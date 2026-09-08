import { Fragment, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Check } from 'lucide-react';

export interface CycleProgressItem {
  id: string;
  label: string;
  title?: string;
  done: boolean;
  active: boolean;
  suggested: boolean;
  onSelect: () => void;
}

interface Props {
  items: CycleProgressItem[];
  ariaLabel: string;
}

/**
 * Sequência de ciclos/dias — uma linha com scroll horizontal em telas estreitas.
 * Animação de entrada ao entrar na viewport; check “completa” nos feitos.
 * `touch-action: pan-x pan-y` + `data-no-nav-swipe` preservam scroll vertical da página.
 */
export function CycleProgressStrip({ items, ariaLabel }: Props) {
  const reduceMotion = Boolean(useReducedMotion());
  const rootRef = useRef<HTMLDivElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(false);
  const [celebratingId, setCelebratingId] = useState<string | null>(null);
  const prevDoneRef = useRef<Set<string>>(new Set());
  const didInitDoneRef = useRef(false);

  useEffect(() => {
    const node = rootRef.current;
    if (!node || reduceMotion) {
      setInView(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setInView(true);
          observer.disconnect();
        }
      },
      { threshold: 0.45, rootMargin: '0px 0px -8% 0px' },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [reduceMotion]);

  const doneKey = items
    .filter((item) => item.done)
    .map((item) => item.id)
    .join(',');

  // Detecta ciclo recém-concluído para animar check → avanço.
  useEffect(() => {
    const doneIds = new Set(
      doneKey ? doneKey.split(',').filter(Boolean) : [],
    );
    if (!didInitDoneRef.current) {
      prevDoneRef.current = doneIds;
      didInitDoneRef.current = true;
      return;
    }
    let newest: string | null = null;
    for (const id of doneIds) {
      if (!prevDoneRef.current.has(id)) newest = id;
    }
    prevDoneRef.current = doneIds;
    if (!newest || reduceMotion) return;
    setCelebratingId(newest);
    const timer = window.setTimeout(() => setCelebratingId(null), 1400);
    return () => window.clearTimeout(timer);
  }, [doneKey, reduceMotion]);

  const scrollKey = items
    .map((item) => `${item.id}:${item.active ? 1 : 0}:${item.suggested ? 1 : 0}:${item.done ? 1 : 0}`)
    .join('|');

  // Mantém o ativo (ou sugerido) visível no scroll horizontal.
  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const target =
      scroller.querySelector<HTMLElement>('[data-cycle-active="true"]') ??
      scroller.querySelector<HTMLElement>('[data-cycle-suggested="true"]');
    if (!target) return;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    target.scrollIntoView({
      behavior: prefersReduced ? 'auto' : 'smooth',
      inline: 'center',
      block: 'nearest',
    });
  }, [scrollKey]);

  return (
    <div ref={rootRef} className="cycle-progress-strip" data-no-nav-swipe>
      <div
        ref={scrollerRef}
        className="cycle-progress-strip__scroller"
        role="tablist"
        aria-label={ariaLabel}
      >
        {items.map((item, index) => {
          const celebrate = celebratingId === item.id;
          return (
            <Fragment key={item.id}>
              {index > 0 && (
                <motion.span
                  className="cycle-progress-strip__arrow"
                  aria-hidden
                  initial={reduceMotion || !inView ? false : { opacity: 0, scale: 0.6 }}
                  animate={inView ? { opacity: 1, scale: 1 } : { opacity: 0 }}
                  transition={{ delay: reduceMotion ? 0 : 0.08 + index * 0.07, duration: 0.28 }}
                >
                  →
                </motion.span>
              )}
              <motion.button
                type="button"
                role="tab"
                aria-selected={item.active}
                title={item.title ?? item.label}
                data-cycle-active={item.active ? 'true' : undefined}
                data-cycle-suggested={!item.active && item.suggested ? 'true' : undefined}
                className={[
                  'game-builder-cycle-chip',
                  item.done ? 'game-builder-cycle-chip--done' : '',
                  item.active ? 'game-builder-cycle-chip--active' : '',
                  !item.active && item.suggested ? 'game-builder-cycle-chip--next' : '',
                  celebrate ? 'game-builder-cycle-chip--celebrate' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                onClick={item.onSelect}
                initial={
                  reduceMotion || !inView
                    ? false
                    : { opacity: 0, x: 18, scale: 0.92 }
                }
                animate={
                  inView
                    ? {
                        opacity: 1,
                        x: 0,
                        scale: celebrate ? [1, 1.08, 1] : 1,
                      }
                    : { opacity: 0, x: 18 }
                }
                transition={{
                  delay: reduceMotion ? 0 : 0.05 + index * 0.08,
                  type: 'spring',
                  stiffness: 420,
                  damping: 28,
                }}
                layout={!reduceMotion}
              >
                <AnimatePresence initial={false}>
                  {item.done && (
                    <motion.span
                      key="check"
                      className="cycle-progress-strip__check"
                      initial={
                        reduceMotion
                          ? false
                          : { scale: 0, opacity: 0, rotate: -40 }
                      }
                      animate={{ scale: 1, opacity: 1, rotate: 0 }}
                      exit={{ scale: 0, opacity: 0 }}
                      transition={{ type: 'spring', stiffness: 520, damping: 22 }}
                    >
                      <Check size={10} strokeWidth={3} aria-hidden />
                    </motion.span>
                  )}
                </AnimatePresence>
                <span>{item.label}</span>
              </motion.button>
            </Fragment>
          );
        })}
      </div>
    </div>
  );
}
