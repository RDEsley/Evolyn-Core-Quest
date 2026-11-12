import { MAX_ACCOUNT_LEVEL } from '../types/xp-level.js';

export type LevelCheckpointTier =
  | 'standard'
  | 'minor'
  | 'checkpoint'
  | 'major'
  | 'prestige'
  | 'final';

export function resolveLevelCheckpointTier(level: number): LevelCheckpointTier {
  if (level === MAX_ACCOUNT_LEVEL) return 'final';
  if (level % 50 === 0) return 'prestige';
  if (level % 25 === 0) return 'major';
  if (level % 10 === 0) return 'checkpoint';
  if (level % 5 === 0) return 'minor';
  return 'standard';
}

export type LevelCelebrationRange =
  | 'sprout'
  | 'growing'
  | 'flourishing'
  | 'canopy'
  | 'ancient'
  | 'legendary'
  | 'maximum';

export type LevelCelebrationVisualTier =
  | 'common'
  | 'enhanced'
  | 'checkpoint'
  | 'major'
  | 'prestige'
  | 'final';

export interface LevelCelebrationResolution {
  range: LevelCelebrationRange;
  checkpoint: LevelCheckpointTier;
  durationMs: number;
  reducedDurationMs: number;
  crossedLevels: readonly number[];
  highlightLevel: number;
  visualTier: LevelCelebrationVisualTier;
}

const CHECKPOINT_WEIGHT: Record<LevelCheckpointTier, number> = {
  standard: 0,
  minor: 1,
  checkpoint: 2,
  major: 3,
  prestige: 4,
  final: 5,
};

function rangeForLevel(level: number): { range: LevelCelebrationRange; durationMs: number } {
  if (level >= MAX_ACCOUNT_LEVEL) return { range: 'maximum', durationMs: 7_600 };
  if (level >= 200) return { range: 'legendary', durationMs: 6_000 };
  if (level >= 150) return { range: 'ancient', durationMs: 5_500 };
  if (level >= 100) return { range: 'canopy', durationMs: 5_000 };
  if (level >= 50) return { range: 'flourishing', durationMs: 4_500 };
  if (level >= 25) return { range: 'growing', durationMs: 3_800 };
  return { range: 'sprout', durationMs: level >= 10 ? 3_000 : 2_500 };
}

export function resolveLevelCelebrationTier(
  previousLevel: number,
  nextLevel: number,
): LevelCelebrationResolution {
  const from = Math.max(1, Math.min(MAX_ACCOUNT_LEVEL, Math.floor(previousLevel)));
  const to = Math.max(from, Math.min(MAX_ACCOUNT_LEVEL, Math.floor(nextLevel)));
  const crossedLevels = Array.from({ length: Math.max(0, to - from) }, (_, index) => from + index + 1);
  const levelsToInspect = crossedLevels.length > 0 ? crossedLevels : [to];
  let highlightLevel = levelsToInspect[0] ?? to;
  let checkpoint = resolveLevelCheckpointTier(highlightLevel);

  for (const level of levelsToInspect) {
    const candidate = resolveLevelCheckpointTier(level);
    if (
      CHECKPOINT_WEIGHT[candidate] > CHECKPOINT_WEIGHT[checkpoint] ||
      (CHECKPOINT_WEIGHT[candidate] === CHECKPOINT_WEIGHT[checkpoint] && level > highlightLevel)
    ) {
      checkpoint = candidate;
      highlightLevel = level;
    }
  }

  const range = rangeForLevel(to);
  const checkpointFloor =
    checkpoint === 'final'
      ? 7_600
      : checkpoint === 'prestige'
        ? 4_700
        : checkpoint === 'major'
          ? 4_000
          : checkpoint === 'checkpoint'
            ? 3_200
            : checkpoint === 'minor'
              ? 2_700
              : 0;

  const rangeWeight =
    range.range === 'maximum'
      ? 5
      : range.range === 'legendary' || range.range === 'ancient'
        ? 4
        : range.range === 'canopy'
          ? 3
          : range.range === 'flourishing'
            ? 2
            : range.range === 'growing' || to >= 10
              ? 1
              : 0;
  const tierWeight = Math.max(rangeWeight, CHECKPOINT_WEIGHT[checkpoint]);
  const visualTier = (
    ['common', 'enhanced', 'checkpoint', 'major', 'prestige', 'final'] as const
  )[tierWeight];

  return {
    ...range,
    checkpoint,
    durationMs: Math.max(range.durationMs, checkpointFloor),
    reducedDurationMs: 1_100,
    crossedLevels,
    highlightLevel,
    visualTier,
  };
}
