/** Visual passive leaves: 1 on-table sprite ≈ 5 real Folhas. */
export const LEAVES_PER_VISUAL = 5;
/** Cap so the shelf stays readable (~50 real Folhas). */
export const MAX_VISUAL_LEAVES = 10;

export function visualLeafCount(realLeaves: number): number {
  if (!Number.isFinite(realLeaves) || realLeaves <= 0) return 0;
  return Math.min(MAX_VISUAL_LEAVES, Math.floor(realLeaves / LEAVES_PER_VISUAL));
}

export type LeafTone = 'green' | 'golden';

export type GroundLeafSpot = {
  id: string;
  /** Stable slot 0..MAX-1 for layout continuity. */
  slot: number;
  variantIndex: number;
  tone: LeafTone;
  xPct: number;
  yPct: number;
  rotateDeg: number;
  scale: number;
  originXPct: number;
  fallDurationMs: number;
};

const SHELF_LANES = [
  { x: 7, y: 16 },
  { x: 16, y: 38 },
  { x: 26, y: 12 },
  { x: 36, y: 44 },
  { x: 46, y: 20 },
  { x: 56, y: 48 },
  { x: 66, y: 14 },
  { x: 76, y: 40 },
  { x: 86, y: 22 },
  { x: 92, y: 46 },
] as const;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Deterministic layout for a slot so resting leaves do not reshuffle. */
export function spotForSlot(
  slot: number,
  salt: number,
  greenVariantCount: number,
): Omit<GroundLeafSpot, 'id' | 'slot' | 'tone'> & { tone: 'green' } {
  const base = SHELF_LANES[slot % SHELF_LANES.length] ?? SHELF_LANES[0];
  const wobbleX = ((slot * 17 + salt * 13) % 11) - 5;
  const wobbleY = ((slot * 11 + salt * 5) % 9) - 4;
  const rotate = ((slot * 23 + salt * 7) % 56) - 28;
  const scale = 0.92 + ((slot * 3 + salt) % 5) * 0.03;
  const variantIndex = Math.abs(slot * 31 + salt * 17) % Math.max(1, greenVariantCount);
  return {
    variantIndex,
    tone: 'green',
    xPct: clamp(base.x + wobbleX * 0.45, 4, 94),
    yPct: clamp(base.y + wobbleY * 0.55, 8, 62),
    rotateDeg: rotate,
    scale: clamp(scale, 0.9, 1.08),
    originXPct: clamp(base.x + ((slot % 3) - 1) * 10 + wobbleX, 14, 86),
    fallDurationMs: 980 + ((slot * 47 + salt * 19) % 280),
  };
}
