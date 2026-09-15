/** Visual passive leaves: 1 on-table green sprite ≈ 5 real Folhas. */
export const LEAVES_PER_VISUAL = 5;
/** Cap so the shelf stays readable. */
export const MAX_VISUAL_LEAVES = 10;
/** Each real Folha drop has this chance to become a Folha dourada (shown 1:1). */
export const GOLDEN_LEAF_CHANCE = 0.01;

export type LeafTone = 'green' | 'golden';

export type GroundLeafSpot = {
  id: string;
  slot: number;
  variantIndex: number;
  tone: LeafTone;
  xPct: number;
  yPct: number;
  rotateDeg: number;
  scale: number;
  originXPct: number;
  fallDurationMs: number;
  onPot: boolean;
};

export type LeafDropBuckets = {
  /** How many real Folhas already rolled into green/golden. */
  processed: number;
  green: number;
  golden: number;
};

export const EMPTY_LEAF_BUCKETS: LeafDropBuckets = { processed: 0, green: 0, golden: 0 };

/**
 * Spots are % inside `.myplant-ground-leaves` (faixa baixa: mesa + vaso).
 * y baixo = superfície da mesa; y alto + x centro = em cima do vaso/planta.
 */
const TABLE_LANES = [
  { x: 6, y: 10 }, { x: 12, y: 18 }, { x: 18, y: 8 }, { x: 22, y: 22 },
  { x: 8, y: 28 }, { x: 16, y: 14 }, { x: 74, y: 12 }, { x: 80, y: 20 },
  { x: 86, y: 10 }, { x: 92, y: 24 }, { x: 78, y: 30 }, { x: 88, y: 16 },
  { x: 10, y: 34 }, { x: 20, y: 30 }, { x: 82, y: 34 }, { x: 90, y: 28 },
  { x: 28, y: 8 }, { x: 70, y: 8 }, { x: 14, y: 24 }, { x: 84, y: 22 },
] as const;

/** Em cima do vaso / pedrinhas / base da planta (efeito 3D). */
const POT_LANES = [
  { x: 44, y: 52 }, { x: 50, y: 58 }, { x: 56, y: 52 },
  { x: 47, y: 64 }, { x: 53, y: 64 }, { x: 50, y: 48 },
  { x: 42, y: 56 }, { x: 58, y: 56 }, { x: 48, y: 70 }, { x: 52, y: 70 },
] as const;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function hashSlot(slot: number, salt: number): number {
  let n = (slot + 1) * 2654435761 ^ (salt + 1) * 1597334677;
  n = Math.imul(n ^ (n >>> 16), 2246822507);
  n = Math.imul(n ^ (n >>> 13), 3266489909);
  return (n >>> 0) / 4294967296;
}

/**
 * Advance drop rolls for newly accrued real Folhas.
 * Each leaf: 1% golden (individual sprite) / 99% green (groups of 5 visually).
 * Claiming (amount drop) resets buckets.
 */
export function syncLeafDropBuckets(
  realLeaves: number,
  previous: LeafDropBuckets,
  roll: () => number = Math.random,
): LeafDropBuckets {
  const target = Math.max(0, Math.floor(Number.isFinite(realLeaves) ? realLeaves : 0));
  if (target <= 0) return { ...EMPTY_LEAF_BUCKETS };
  if (target < previous.processed) return { ...EMPTY_LEAF_BUCKETS };

  let { processed, green, golden } = previous;
  while (processed < target) {
    processed += 1;
    if (roll() < GOLDEN_LEAF_CHANCE) golden += 1;
    else green += 1;
  }
  return { processed, green, golden };
}

export function visualSpritePlan(buckets: LeafDropBuckets): { greenCount: number; goldenCount: number } {
  const greenCount = Math.min(MAX_VISUAL_LEAVES, Math.floor(buckets.green / LEAVES_PER_VISUAL));
  const goldenCount = Math.min(MAX_VISUAL_LEAVES, buckets.golden);
  const total = greenCount + goldenCount;
  if (total <= MAX_VISUAL_LEAVES) return { greenCount, goldenCount };
  const overflow = total - MAX_VISUAL_LEAVES;
  return { greenCount: Math.max(0, greenCount - overflow), goldenCount };
}

export function visualLeafCount(realLeaves: number): number {
  if (!Number.isFinite(realLeaves) || realLeaves <= 0) return 0;
  return Math.min(MAX_VISUAL_LEAVES, Math.floor(realLeaves / LEAVES_PER_VISUAL));
}

/** Deterministic resting layout; pot-centered rolls land on the pot. */
export function spotForSlot(
  slot: number,
  salt: number,
  greenVariantCount: number,
  options: { golden?: boolean; preferPot?: boolean } = {},
): Omit<GroundLeafSpot, 'id' | 'slot'> {
  const r0 = hashSlot(slot, salt);
  const r1 = hashSlot(slot + 17, salt + 3);
  const r2 = hashSlot(slot + 41, salt + 9);
  const r3 = hashSlot(slot + 73, salt + 13);
  const onPot = options.preferPot ?? r0 > 0.58;
  const lanes = onPot ? POT_LANES : TABLE_LANES;
  const base = lanes[Math.floor(r1 * lanes.length) % lanes.length]!;
  const wobbleX = (r2 - 0.5) * (onPot ? 6 : 10);
  const wobbleY = (r3 - 0.5) * (onPot ? 6 : 8);
  const rotate = (r0 - 0.5) * (onPot ? 36 : 64);
  const scale = onPot ? 0.94 + r1 * 0.2 : 0.84 + r1 * 0.28;
  const variantIndex = Math.floor(r0 * Math.max(1, greenVariantCount) * 97) % Math.max(1, greenVariantCount);
  return {
    variantIndex,
    tone: options.golden ? 'golden' : 'green',
    xPct: clamp(base.x + wobbleX, onPot ? 38 : 4, onPot ? 62 : 96),
    // Mesa: faixa baixa. Vaso: um pouco acima, centrado.
    yPct: clamp(base.y + wobbleY, onPot ? 46 : 6, onPot ? 74 : 36),
    rotateDeg: rotate,
    scale: clamp(scale, 0.8, 1.18),
    originXPct: clamp(onPot ? 50 + (r2 - 0.5) * 20 : 35 + (r2 - 0.5) * 55, 8, 92),
    fallDurationMs: 2_200 + Math.floor(r3 * 1_200),
    onPot,
  };
}
