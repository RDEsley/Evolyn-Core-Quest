import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  GOLDEN_LEAF_TARGET_ATTR,
  LEAF_FLIGHT_EVENT,
  LEAF_FLIGHT_LANDED_EVENT,
  LEAF_TARGET_ATTR,
  type LeafFlightDetail,
  type LeafFlightTone,
} from '@/lib/leaf-flight';
import { emitLeafPulse } from '@/lib/daily-gift-ui';

interface FlightSpec {
  id: string;
  tone: LeafFlightTone;
  amount: number;
  originX: number;
  originY: number;
  dx: number;
  dy: number;
}

let seq = 0;

function resolvePill(tone: LeafFlightTone): { x: number; y: number } {
  const attr = tone === 'golden' ? GOLDEN_LEAF_TARGET_ATTR : LEAF_TARGET_ATTR;
  const el = document.querySelector(`[${attr}]`);
  if (el) {
    const rect = el.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    }
  }
  return {
    x: Math.max(80, window.innerWidth - (tone === 'golden' ? 56 : 110)),
    y: 44,
  };
}

/** Partículas de Folhas / Folhas douradas até as pills do HUD. */
export function LeafFlightLayer() {
  const [flights, setFlights] = useState<FlightSpec[]>([]);
  const reduceMotion = Boolean(useReducedMotion());

  useEffect(() => {
    const onFlight = (event: Event) => {
      const detail = (event as CustomEvent<LeafFlightDetail>).detail;
      if (!detail || detail.amount <= 0) return;
      if (reduceMotion) {
        emitLeafPulse(detail.amount);
        window.dispatchEvent(
          new CustomEvent(LEAF_FLIGHT_LANDED_EVENT, {
            detail: { amount: detail.amount, tone: detail.tone },
          }),
        );
        return;
      }
      const origin = detail.originRect
        ? {
            x: detail.originRect.left + detail.originRect.width / 2,
            y: detail.originRect.top + detail.originRect.height / 2,
          }
        : { x: window.innerWidth / 2, y: window.innerHeight * 0.45 };
      const target = resolvePill(detail.tone);
      const count = Math.max(1, Math.min(6, Math.round(detail.amount / 2) || 1));
      const base = Math.floor(detail.amount / count);
      const remainder = detail.amount - base * count;
      const spawned: FlightSpec[] = [];
      for (let i = 0; i < count; i += 1) {
        seq += 1;
        spawned.push({
          id: `leaf-flight-${seq}`,
          tone: detail.tone,
          amount: base + (i === count - 1 ? remainder : 0),
          originX: origin.x + (Math.random() - 0.5) * 24,
          originY: origin.y + (Math.random() - 0.5) * 18,
          dx: target.x - origin.x,
          dy: target.y - origin.y,
        });
      }
      setFlights((prev) => [...prev, ...spawned]);
    };
    window.addEventListener(LEAF_FLIGHT_EVENT, onFlight);
    return () => window.removeEventListener(LEAF_FLIGHT_EVENT, onFlight);
  }, [reduceMotion]);

  if (flights.length === 0) return null;

  return createPortal(
    <div className="leaf-flight-layer" aria-hidden>
      <AnimatePresence>
        {flights.map((flight) => (
          <motion.span
            key={flight.id}
            className={`leaf-flight-layer__orb leaf-flight-layer__orb--${flight.tone}`}
            style={{ left: flight.originX, top: flight.originY }}
            initial={{ x: 0, y: 0, opacity: 0, scale: 0.4 }}
            animate={{
              x: [0, flight.dx * 0.45, flight.dx],
              y: [0, flight.dy - 48, flight.dy],
              opacity: [0, 1, 0.85],
              scale: [0.4, 1.05, 0.7],
            }}
            transition={{ duration: 0.85, ease: ['easeOut', 'easeIn'] }}
            onAnimationComplete={() => {
              window.dispatchEvent(
                new CustomEvent(LEAF_FLIGHT_LANDED_EVENT, {
                  detail: { amount: flight.amount, tone: flight.tone },
                }),
              );
              if (flight.tone === 'leaf') emitLeafPulse(flight.amount);
              setFlights((prev) => prev.filter((item) => item.id !== flight.id));
            }}
          />
        ))}
      </AnimatePresence>
    </div>,
    document.body,
  );
}
