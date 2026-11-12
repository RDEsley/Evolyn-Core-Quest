import { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'framer-motion';

interface CountUpProps {
  value: number;
  /** Duração da contagem em milissegundos. */
  duration?: number;
  format?: (value: number) => string;
  className?: string;
}

const defaultFormat = (value: number) => value.toLocaleString('pt-BR');

/** Número que conta do valor anterior até o novo. Com "reduzir movimento" troca direto. */
export function CountUp({ value, duration = 700, format = defaultFormat, className }: CountUpProps) {
  const reduceMotion = useReducedMotion();
  const [shown, setShown] = useState(value);
  const fromRef = useRef(value);

  useEffect(() => {
    const from = fromRef.current;
    if (reduceMotion || from === value || duration <= 0) {
      fromRef.current = value;
      setShown(value);
      return undefined;
    }

    let frame = 0;
    const startedAt = performance.now();
    const tick = (now: number) => {
      const progress = Math.min(1, (now - startedAt) / duration);
      const eased = 1 - (1 - progress) ** 3;
      const next = Math.round(from + (value - from) * eased);
      fromRef.current = next;
      setShown(next);
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, duration, reduceMotion]);

  return (
    <span className={className} aria-label={format(value)}>
      <span aria-hidden>{format(shown)}</span>
    </span>
  );
}
