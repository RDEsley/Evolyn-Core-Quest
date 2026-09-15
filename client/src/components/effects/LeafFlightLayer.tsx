import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  GOLDEN_LEAF_TARGET_ATTR,
  LEAF_FLIGHT_EVENT,
  LEAF_FLIGHT_LANDED_EVENT,
  LEAF_TARGET_ATTR,
  type LeafFlightDetail,
  type LeafFlightSpawn,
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
  spriteUrl?: string;
  rotate: number;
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

function centerOf(spawn: LeafFlightSpawn): { x: number; y: number } {
  return {
    x: spawn.rect.left + spawn.rect.width / 2,
    y: spawn.rect.top + spawn.rect.height / 2,
  };
}

function buildFlights(detail: LeafFlightDetail): FlightSpec[] {
  const spawns: LeafFlightSpawn[] =
    detail.origins && detail.origins.length > 0
      ? detail.origins
      : detail.originRect
        ? [{ rect: detail.originRect, tone: detail.tone }]
        : [
            {
              rect: {
                left: window.innerWidth / 2 - 12,
                top: window.innerHeight * 0.45 - 12,
                width: 24,
                height: 24,
              },
              tone: detail.tone,
            },
          ];

  const active = spawns.slice(0, Math.max(1, Math.min(spawns.length, 10)));
  const amounts = Array.from({ length: active.length }, () => 0);
  for (let i = 0; i < detail.amount; i += 1) {
    amounts[i % active.length]! += 1;
  }

  return active.map((spawn, i) => {
    const tone = spawn.tone ?? detail.tone;
    const origin = centerOf(spawn);
    const target = resolvePill(tone);
    seq += 1;
    return {
      id: `leaf-flight-${seq}`,
      tone,
      amount: amounts[i] ?? 0,
      originX: origin.x,
      originY: origin.y,
      dx: target.x - origin.x,
      dy: target.y - origin.y,
      spriteUrl: spawn.spriteUrl,
      rotate: (Math.random() - 0.5) * 50,
    };
  });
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
        emitLeafPulse(detail.amount, detail.tone);
        window.dispatchEvent(
          new CustomEvent(LEAF_FLIGHT_LANDED_EVENT, {
            detail: { amount: detail.amount, tone: detail.tone },
          }),
        );
        return;
      }
      setFlights((prev) => [...prev, ...buildFlights(detail)]);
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
            className={`leaf-flight-layer__orb leaf-flight-layer__orb--${flight.tone}${
              flight.spriteUrl ? ' leaf-flight-layer__orb--sprite' : ''
            }`}
            style={{ left: flight.originX, top: flight.originY }}
            initial={{ x: 0, y: 0, opacity: 0, scale: 0.55, rotate: flight.rotate * 0.35 }}
            animate={{
              x: [0, flight.dx * 0.42, flight.dx],
              y: [0, Math.min(flight.dy * 0.55, flight.dy) - 36, flight.dy],
              opacity: [0, 1, 0.92, 0],
              scale: [0.55, 1.08, 0.82, 0.45],
              rotate: [flight.rotate * 0.35, flight.rotate, flight.rotate * -0.2],
            }}
            transition={{ duration: 0.92, ease: ['easeOut', 'easeIn'] }}
            onAnimationComplete={() => {
              if (flight.amount > 0) {
                window.dispatchEvent(
                  new CustomEvent(LEAF_FLIGHT_LANDED_EVENT, {
                    detail: { amount: flight.amount, tone: flight.tone },
                  }),
                );
                emitLeafPulse(flight.amount, flight.tone);
              }
              setFlights((prev) => prev.filter((item) => item.id !== flight.id));
            }}
          >
            {flight.spriteUrl ? (
              <img src={flight.spriteUrl} alt="" draggable={false} />
            ) : null}
          </motion.span>
        ))}
      </AnimatePresence>
    </div>,
    document.body,
  );
}
