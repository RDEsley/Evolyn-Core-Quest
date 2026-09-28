/** Visual passive leaves: one green sprite represents about five real Folhas. */
export const LEAVES_PER_VISUAL = 5;
/** Cap so the shelf stays readable. */
export const MAX_VISUAL_LEAVES = 10;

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
  onPlatform: boolean;
};

export type LeafDropBuckets = {
  /** How many real Folhas already rolled into green/golden. */
  processed: number;
  green: number;
  golden: number;
};

export const EMPTY_LEAF_BUCKETS: LeafDropBuckets = { processed: 0, green: 0, golden: 0 };

/**
 * Spots are percentages inside the lower overlay aligned to the island platform.
 */
const GRASS_LANES = [
  { x: 18, y: 11 }, { x: 25, y: 21 }, { x: 31, y: 12 }, { x: 36, y: 25 },
  { x: 21, y: 30 }, { x: 29, y: 17 }, { x: 69, y: 14 }, { x: 76, y: 22 },
  { x: 82, y: 11 }, { x: 79, y: 28 }, { x: 72, y: 31 }, { x: 64, y: 19 },
  { x: 38, y: 9 }, { x: 62, y: 9 }, { x: 24, y: 25 }, { x: 75, y: 17 },
] as const;

/** Occasional leaves resting on the grass tiles around the trunk. */
const PLATFORM_LANES = [
  { x: 40, y: 23 }, { x: 44, y: 27 }, { x: 47, y: 24 },
  { x: 54, y: 24 }, { x: 57, y: 27 }, { x: 60, y: 22 },
  { x: 42, y: 30 }, { x: 58, y: 30 },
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
  _legacyRoll?: () => number,
  serverGoldenLeaves = 0,
): LeafDropBuckets {
  const target = Math.max(0, Math.floor(Number.isFinite(realLeaves) ? realLeaves : 0));
  if (target <= 0) return { ...EMPTY_LEAF_BUCKETS };
  if (target < previous.processed) return { ...EMPTY_LEAF_BUCKETS };

  const golden = Math.min(target, Math.max(0, Math.floor(serverGoldenLeaves)));
  return { processed: target, green: target - golden, golden };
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

/** Deterministic resting layout; some leaves settle near the tree on its grass platform. */
export function spotForSlot(
  slot: number,
  salt: number,
  greenVariantCount: number,
  options: { golden?: boolean; preferPlatform?: boolean } = {},
): Omit<GroundLeafSpot, 'id' | 'slot'> {
  const r0 = hashSlot(slot, salt);
  const r1 = hashSlot(slot + 17, salt + 3);
  const r2 = hashSlot(slot + 41, salt + 9);
  const r3 = hashSlot(slot + 73, salt + 13);
  const onPlatform = options.preferPlatform ?? r0 > 0.58;
  const lanes = onPlatform ? PLATFORM_LANES : GRASS_LANES;
  const base = lanes[Math.floor(r1 * lanes.length) % lanes.length]!;
  const wobbleX = (r2 - 0.5) * (onPlatform ? 5 : 8);
  const wobbleY = (r3 - 0.5) * (onPlatform ? 5 : 8);
  const rotate = (r0 - 0.5) * (onPlatform ? 36 : 64);
  const scale = onPlatform ? 0.94 + r1 * 0.2 : 0.84 + r1 * 0.28;
  const variantIndex = Math.floor(r0 * Math.max(1, greenVariantCount) * 97) % Math.max(1, greenVariantCount);
  return {
    variantIndex,
    tone: options.golden ? 'golden' : 'green',
    xPct: clamp(base.x + wobbleX, onPlatform ? 36 : 14, onPlatform ? 64 : 86),
    yPct: clamp(base.y + wobbleY, onPlatform ? 20 : 6, onPlatform ? 34 : 36),
    rotateDeg: rotate,
    scale: clamp(scale, 0.8, 1.18),
    originXPct: clamp(onPlatform ? 50 + (r2 - 0.5) * 20 : 35 + (r2 - 0.5) * 55, 8, 92),
    fallDurationMs: 2_200 + Math.floor(r3 * 1_200),
    onPlatform,
  };
}
