import { MAX_ACCOUNT_LEVEL, xpFloorForLevel } from '../types/index.js';
import {
  LEVEL_REWARD_TRACK_VERSION,
  resolveLevelCheckpointTier,
  type LevelCheckpointTier,
  type LevelRewardDefinition,
  type LevelRewardItem,
  type LevelRewardLane,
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
  return level === 1 ? 24 : 9 + Math.floor((level - 1) / 25) * 3;
}

/** Ímpares = free; pares = Level Pass. Determinístico e óbvio na UI. */
export function laneForLevel(level: number): LevelRewardLane {
  return level % 2 === 1 ? 'free' : 'premium';
}

function buildEconomyItems(
  level: number,
  checkpoint: LevelCheckpointTier,
  lane: LevelRewardLane,
): LevelRewardItem[] {
  const base: LevelRewardItem[] = (() => {
    switch (checkpoint) {
      case 'final':
        return [
          { type: 'leaves', amount: 280 },
          { type: 'golden_leaves', amount: 12 },
        ];
      case 'prestige':
        return [
          { type: 'leaves', amount: 92 + Math.floor(level / 2) },
          { type: 'golden_leaves', amount: 4 },
          {
            type: 'frozen_streak',
            amount: 1,
            fallbackLeaves: LEVEL_REWARD_FROZEN_FALLBACK_LEAVES,
          },
        ];
      case 'major':
        return [
          { type: 'leaves', amount: 72 + Math.floor(level / 5) * 2 },
          { type: 'golden_leaves', amount: 3 },
          {
            type: 'frozen_streak',
            amount: 1,
            fallbackLeaves: LEVEL_REWARD_FROZEN_FALLBACK_LEAVES,
          },
        ];
      case 'checkpoint':
        return [
          { type: 'leaves', amount: 38 + Math.floor(level / 10) * 3 },
          { type: 'golden_leaves', amount: 2 },
        ];
      case 'minor':
        return [{ type: 'leaves', amount: 28 + Math.floor(level / 10) * 3 }];
      default:
        return [{ type: 'leaves', amount: leavesForStandardLevel(level) }];
    }
  })();

  if (lane !== 'premium') return base;

  // Level Pass: um pouco mais atraente que o free adjacente, sem explodir economia.
  return base.map((item) => {
    if (item.type === 'leaves') return { ...item, amount: Math.round(item.amount * 1.4) };
    if (item.type === 'golden_leaves') return { ...item, amount: item.amount + 1 };
    if (item.type === 'frozen_streak') return { ...item, amount: item.amount + 1 };
    return item;
  });
}

function buildLevelReward(level: number): LevelRewardDefinition {
  const checkpoint = resolveLevelCheckpointTier(level);
  const lane = laneForLevel(level);
  const cosmetics = TRACK_COSMETICS.get(level) ?? [];
  return Object.freeze({
    level,
    trackVersion: LEVEL_REWARD_TRACK_VERSION,
    lane,
    checkpoint,
    xpFloor: xpFloorForLevel(level),
    items: Object.freeze([
      ...buildEconomyItems(level, checkpoint, lane),
      ...cosmetics.map<LevelRewardItem>((item) => ({ type: 'cosmetic', ...item })),
    ]),
  });
}

/** Catálogo V2 com lanes; claims persistem em track_version=1 (compat V1). */
export const LEVEL_REWARD_TRACK_V1: readonly LevelRewardDefinition[] = Object.freeze(
  Array.from({ length: MAX_ACCOUNT_LEVEL }, (_, index) => buildLevelReward(index + 1)),
);

export function resolveLevelReward(level: number): LevelRewardDefinition | null {
  if (!Number.isInteger(level) || level < 1 || level > MAX_ACCOUNT_LEVEL) return null;
  return LEVEL_REWARD_TRACK_V1[level - 1] ?? null;
}

/**
 * Recompensa efetiva no claim:
 * - free / com pass → catálogo
 * - premium sem pass mas ≤ legacyThrough → montante free (sem boost), sem dívida
 */
export function resolveClaimableReward(
  level: number,
  options: { hasLevelPass: boolean; legacyThrough: number },
): LevelRewardDefinition | null {
  const reward = resolveLevelReward(level);
  if (!reward) return null;
  if (reward.lane === 'free' || options.hasLevelPass) return reward;
  if (level <= options.legacyThrough) {
    return Object.freeze({
      ...reward,
      lane: 'free' as const,
      items: Object.freeze(buildEconomyItems(level, reward.checkpoint, 'free')),
    });
  }
  return reward;
}

export function canClaimLevelReward(
  level: number,
  options: {
    currentLevel: number;
    claimed: boolean;
    hasLevelPass: boolean;
    legacyThrough: number;
  },
): boolean {
  if (options.claimed || level > options.currentLevel) return false;
  const lane = laneForLevel(level);
  if (lane === 'free') return true;
  if (options.hasLevelPass) return true;
  // V1 grandfather: níveis já alcançados na migração não viram dívida.
  return level <= options.legacyThrough;
}
