/** Voo de Folhas / Folhas douradas até as pills da TopNavbar. */

export const LEAF_FLIGHT_EVENT = 'evolyn:leaf-flight';
export const LEAF_FLIGHT_LANDED_EVENT = 'evolyn:leaf-flight-landed';
export const LEAF_FLIGHT_CANCELLED_EVENT = 'evolyn:leaf-flight-cancelled';
export const LEAF_TARGET_ATTR = 'data-leaf-target';
export const GOLDEN_LEAF_TARGET_ATTR = 'data-golden-leaf-target';

export type LeafFlightTone = 'leaf' | 'golden';

export interface LeafFlightOriginRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** Origem individual (ex.: cada sprite na mesa do MyPlant). */
export interface LeafFlightSpawn {
  rect: LeafFlightOriginRect;
  tone?: LeafFlightTone;
  spriteUrl?: string;
}

export interface LeafFlightDetail {
  amount: number;
  tone: LeafFlightTone;
  originRect: LeafFlightOriginRect | null;
  /** Quando presente, um orb parte de cada origem (amount dividido). */
  origins?: LeafFlightSpawn[] | null;
}

export interface LeafFlightLandedDetail {
  amount: number;
  tone: LeafFlightTone;
}

export function captureLeafOrigin(originEl?: Element | null): LeafFlightOriginRect | null {
  const rect = originEl?.getBoundingClientRect();
  if (!rect || (rect.width <= 0 && rect.height <= 0)) return null;
  return { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
}

/** Captura todas as folhas visuais na mesa antes do clear otimista. */
export function captureGroundLeafSpawns(
  root?: ParentNode | null,
): LeafFlightSpawn[] {
  if (!root || typeof document === 'undefined') return [];
  const nodes = root.querySelectorAll<HTMLElement>('.myplant-ground-leaf');
  const spawns: LeafFlightSpawn[] = [];
  nodes.forEach((node) => {
    const rect = captureLeafOrigin(node);
    if (!rect) return;
    const img = node.querySelector('img');
    const golden = node.classList.contains('myplant-ground-leaf--golden');
    spawns.push({
      rect,
      tone: golden ? 'golden' : 'leaf',
      spriteUrl: img?.currentSrc || img?.src || undefined,
    });
  });
  return spawns;
}

type LeafFlightOriginInput =
  | Element
  | LeafFlightOriginRect
  | LeafFlightSpawn
  | Array<Element | LeafFlightOriginRect | LeafFlightSpawn>
  | null
  | undefined;

function normalizeOrigins(
  origin: LeafFlightOriginInput,
  fallbackTone: LeafFlightTone,
): { originRect: LeafFlightOriginRect | null; origins: LeafFlightSpawn[] | null } {
  if (origin == null) return { originRect: null, origins: null };

  const toSpawn = (item: Element | LeafFlightOriginRect | LeafFlightSpawn): LeafFlightSpawn | null => {
    if (item instanceof Element) {
      const rect = captureLeafOrigin(item);
      return rect ? { rect, tone: fallbackTone } : null;
    }
    if ('rect' in item) {
      return {
        rect: item.rect,
        tone: item.tone ?? fallbackTone,
        spriteUrl: item.spriteUrl,
      };
    }
    return { rect: item, tone: fallbackTone };
  };

  if (Array.isArray(origin)) {
    const origins = origin.map(toSpawn).filter((item): item is LeafFlightSpawn => Boolean(item));
    return {
      originRect: origins[0]?.rect ?? null,
      origins: origins.length > 0 ? origins : null,
    };
  }

  const single = toSpawn(origin);
  if (!single) return { originRect: null, origins: null };
  if (single.spriteUrl || (single.tone && single.tone !== fallbackTone)) {
    return { originRect: single.rect, origins: [single] };
  }
  return { originRect: single.rect, origins: null };
}

export function emitLeafFlight(
  amount: number,
  tone: LeafFlightTone,
  origin?: LeafFlightOriginInput,
): void {
  const rounded = Math.round(amount);
  if (rounded <= 0) return;
  const { originRect, origins } = normalizeOrigins(origin, tone);
  window.dispatchEvent(
    new CustomEvent<LeafFlightDetail>(LEAF_FLIGHT_EVENT, {
      detail: { amount: rounded, tone, originRect, origins },
    }),
  );
}
