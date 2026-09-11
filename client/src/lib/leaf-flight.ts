/** Voo de Folhas / Folhas douradas até as pills da TopNavbar. */

export const LEAF_FLIGHT_EVENT = 'evolyn:leaf-flight';
export const LEAF_FLIGHT_LANDED_EVENT = 'evolyn:leaf-flight-landed';
export const LEAF_TARGET_ATTR = 'data-leaf-target';
export const GOLDEN_LEAF_TARGET_ATTR = 'data-golden-leaf-target';

export type LeafFlightTone = 'leaf' | 'golden';

export interface LeafFlightOriginRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface LeafFlightDetail {
  amount: number;
  tone: LeafFlightTone;
  originRect: LeafFlightOriginRect | null;
}

export interface LeafFlightLandedDetail {
  amount: number;
  tone: LeafFlightTone;
}

export function captureLeafOrigin(originEl?: Element | null): LeafFlightOriginRect | null {
  const rect = originEl?.getBoundingClientRect();
  return rect ? { left: rect.left, top: rect.top, width: rect.width, height: rect.height } : null;
}

export function emitLeafFlight(
  amount: number,
  tone: LeafFlightTone,
  origin?: Element | LeafFlightOriginRect | null,
): void {
  const rounded = Math.round(amount);
  if (rounded <= 0) return;
  const originRect = origin instanceof Element ? captureLeafOrigin(origin) : (origin ?? null);
  window.dispatchEvent(
    new CustomEvent<LeafFlightDetail>(LEAF_FLIGHT_EVENT, {
      detail: { amount: rounded, tone, originRect },
    }),
  );
}


