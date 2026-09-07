import { MAX_ACCOUNT_LEVEL, xpFloorForLevel } from '../types/index.js';
import {
  LEVEL_REWARD_TRACK_VERSION,
  resolveLevelCheckpointTier,
  type LevelCheckpointTier,
  type LevelRewardDefinition,
  type LevelRewardItem,
} from '../../../shared/progression/level-reward-types.js';

export const LEVEL_REWARD_FROZEN_FALLBACK_LEAVES = 25;

interface TrackCosmeticReward {
  cosmeticId: string;
  fallbackLeaves: number;
}

const TRACK_COSMETICS = new Map<number, readonly TrackCosmeticReward[]>([
  [3, [{ cosmeticId: 'titulo_atleta', fallbackLeaves: 40 }]],
  [5, [{ cosmeticId: 'titulo_guerreiro', fallbackLeaves: 50 }]],
  [10, [{ cosmeticId: 'titulo_campeao', fallbackLeaves: 75 }]],
  [15, [{ cosmeticId: 'titulo_mestre', fallbackLeaves: 100 }]],
  [50, [{ cosmeticId: 'titulo_raiz_firme', fallbackLeaves: 200 }]],
  [100, [{ cosmeticId: 'borda_caminho_esmeralda', fallbackLeaves: 300 }]],
  [150, [{ cosmeticId: 'titulo_guardiao_evolucao', fallbackLeaves: 450 }]],
  [200, [{ cosmeticId: 'borda_arvore_ancestral', fallbackLeaves: 600 }]],
  [
    250,
    [
      { cosmeticId: 'titulo_evolucao_plena', fallbackLeaves: 800 },
      { cosmeticId: 'borda_evolucao_plena', fallbackLeaves: 800 },
    ],
  ],
]);

function leavesForStandardLevel(level: number): number {
  return level === 1 ? 20 : 8 + Math.floor((level - 1) / 25) * 3;
}

function buildEconomyItems(level: number, checkpoint: LevelCheckpointTier): LevelRewardItem[] {
  switch (checkpoint) {
    case 'final':
      return [
        { type: 'leaves', amount: 250 },
        { type: 'golden_leaves', amount: 10 },
      ];
    case 'prestige':
      return [
        { type: 'leaves', amount: 80 + Math.floor(level / 2) },
        { type: 'golden_leaves', amount: 3 },
      ];
    case 'major':
      return [
        { type: 'leaves', amount: 60 + Math.floor(level / 5) },
        { type: 'golden_leaves', amount: 2 },
        {
          type: 'frozen_streak',
          amount: 1,
          fallbackLeaves: LEVEL_REWARD_FROZEN_FALLBACK_LEAVES,
        },
      ];
    case 'checkpoint':
      return [
        { type: 'leaves', amount: 30 + Math.floor(level / 10) * 2 },
        { type: 'golden_leaves', amount: 1 },
      ];
    case 'minor':
      return [{ type: 'leaves', amount: 24 + Math.floor(level / 10) * 2 }];
    default:
      return [{ type: 'leaves', amount: leavesForStandardLevel(level) }];
  }
}

function buildLevelReward(level: number): LevelRewardDefinition {
  const checkpoint = resolveLevelCheckpointTier(level);
  const cosmetics = TRACK_COSMETICS.get(level) ?? [];
  return Object.freeze({
    level,
    trackVersion: LEVEL_REWARD_TRACK_VERSION,
    checkpoint,
    xpFloor: xpFloorForLevel(level),
    items: Object.freeze([
      ...buildEconomyItems(level, checkpoint),
      ...cosmetics.map<LevelRewardItem>((item) => ({ type: 'cosmetic', ...item })),
    ]),
  });
}

export const LEVEL_REWARD_TRACK_V1: readonly LevelRewardDefinition[] = Object.freeze(
  Array.from({ length: MAX_ACCOUNT_LEVEL }, (_, index) => buildLevelReward(index + 1)),
);

export function resolveLevelReward(level: number): LevelRewardDefinition | null {
  if (!Number.isInteger(level) || level < 1 || level > MAX_ACCOUNT_LEVEL) return null;
  return LEVEL_REWARD_TRACK_V1[level - 1] ?? null;
}
