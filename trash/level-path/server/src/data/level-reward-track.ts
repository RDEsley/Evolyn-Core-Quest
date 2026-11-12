import { randomInt } from 'node:crypto';
import { MAX_ACCOUNT_LEVEL, xpFloorForLevel } from '../types/index.js';
import {
  LEVEL_REWARD_TRACK_VERSION,
  isMegaPlantLevel,
  resolveLevelCheckpointTier,
  type LevelCheckpointTier,
  type LevelRewardDefinition,
  type LevelRewardItem,
  type LevelRewardLane,
  type MegaPlantDrop,
  type MegaPlantDropRarity,
} from '../../../shared/progression/level-reward-types.js';

export const LEVEL_REWARD_FROZEN_FALLBACK_LEAVES = 25;

export const MEGA_PLANT_MAX_SLOTS = 5 as const;
export const MEGA_PLANT_SLOT_CHANCES = Object.freeze([1, 1, 1, 0.55, 0.25] as const);

interface MegaPlantPoolEntry {
  id: string;
  rarity: MegaPlantDropRarity;
  weight: number;
  resolveItem: (level: number, lane: LevelRewardLane) => MegaPlantDrop['item'];
}

/** Pool V1 publicado em um único lugar. Somente tipos já suportados pela economia. */
export const MEGA_PLANT_DROP_POOL: readonly MegaPlantPoolEntry[] = Object.freeze<MegaPlantPoolEntry[]>([
  {
    id: 'leaves_common', rarity: 'common', weight: 58,
    resolveItem: (level, lane) => ({
      type: 'leaves',
      amount: Math.round((18 + Math.floor(level / 25) * 4) * (lane === 'premium' ? 1.25 : 1)),
    }),
  },
  {
    id: 'leaves_uncommon', rarity: 'uncommon', weight: 25,
    resolveItem: (level, lane) => ({
      type: 'leaves',
      amount: Math.round((34 + Math.floor(level / 25) * 7) * (lane === 'premium' ? 1.25 : 1)),
    }),
  },
  {
    id: 'golden_rare', rarity: 'rare', weight: 12,
    resolveItem: (level) => ({
      type: 'golden_leaves',
      amount: level === MAX_ACCOUNT_LEVEL ? 5 : level >= 150 ? 3 : level >= 50 ? 2 : 1,
    }),
  },
  {
    id: 'frozen_very_rare', rarity: 'very_rare', weight: 5,
    resolveItem: () => ({
      type: 'frozen_streak', amount: 1, fallbackLeaves: LEVEL_REWARD_FROZEN_FALLBACK_LEAVES,
    }),
  },
]);

const MEGA_PLANT_POOL_WEIGHT = MEGA_PLANT_DROP_POOL.reduce((total, entry) => total + entry.weight, 0);

function secureRandomUnit(): number {
  return randomInt(0, 1_000_000) / 1_000_000;
}

function selectMegaPlantPoolEntry(randomUnit: number): MegaPlantPoolEntry {
  let cursor = Math.min(Math.max(randomUnit, 0), 0.999999999) * MEGA_PLANT_POOL_WEIGHT;
  for (const entry of MEGA_PLANT_DROP_POOL) {
    cursor -= entry.weight;
    if (cursor < 0) return entry;
  }
  return MEGA_PLANT_DROP_POOL[MEGA_PLANT_DROP_POOL.length - 1]!;
}

function aggregateMegaPlantItems(drops: readonly MegaPlantDrop[]): LevelRewardItem[] {
  const leaves = drops.reduce((total, drop) => total + (drop.item.type === 'leaves' ? drop.item.amount : 0), 0);
  const golden = drops.reduce((total, drop) => total + (drop.item.type === 'golden_leaves' ? drop.item.amount : 0), 0);
  const frozen = drops.reduce((total, drop) => total + (drop.item.type === 'frozen_streak' ? drop.item.amount : 0), 0);
  return [
    ...(leaves > 0 ? [{ type: 'leaves' as const, amount: leaves }] : []),
    ...(golden > 0 ? [{ type: 'golden_leaves' as const, amount: golden }] : []),
    ...(frozen > 0 ? [{ type: 'frozen_streak' as const, amount: frozen, fallbackLeaves: LEVEL_REWARD_FROZEN_FALLBACK_LEAVES }] : []),
  ];
}

export function resolveMegaPlantReward(
  reward: LevelRewardDefinition,
  randomUnit: () => number = secureRandomUnit,
): LevelRewardDefinition {
  if (!isMegaPlantLevel(reward.level)) return reward;
  const drops: MegaPlantDrop[] = [];
  for (let index = 0; index < MEGA_PLANT_SLOT_CHANCES.length; index += 1) {
    if (randomUnit() >= MEGA_PLANT_SLOT_CHANCES[index]!) continue;
    const entry = selectMegaPlantPoolEntry(randomUnit());
    drops.push({
      slot: index + 1,
      poolId: entry.id,
      rarity: entry.rarity,
      item: entry.resolveItem(reward.level, reward.lane),
    });
  }
  const fixedEconomy = reward.items.filter((item) => item.type !== 'cosmetic');
  const fixedCosmetics = reward.items.filter((item) => item.type === 'cosmetic');
  return Object.freeze({
    ...reward,
    // Presente Mega é JUNTO da recompensa fixa — não substitui economia base.
    items: Object.freeze([...fixedEconomy, ...aggregateMegaPlantItems(drops), ...fixedCosmetics]),
    megaPlant: Object.freeze({
      maxSlots: MEGA_PLANT_MAX_SLOTS,
      resolved: true,
      drops: Object.freeze(drops),
    }),
  });
}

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
  return level === 1 ? 32 : 20 + Math.floor((level - 1) / 25) * 4;
}

/** Ímpares = free; pares = anúncio (identificador premium preservado nos receipts). */
export function laneForLevel(level: number): LevelRewardLane {
  return level % 2 === 1 ? 'free' : 'premium';
}

function buildEconomyItems(
  level: number,
  checkpoint: LevelCheckpointTier,
  lane: LevelRewardLane,
): LevelRewardItem[] {
  // Valores garantidos crescem com a jornada; presentes e RNG mantêm seus pools.
  // Só novos claims usam este catálogo. Retry sempre lê o snapshot persistido,
  // sem uma nova track_version que tornaria níveis já coletados resgatáveis.
  const base: LevelRewardItem[] = (() => {
    switch (checkpoint) {
      case 'final':
        return [
          { type: 'leaves', amount: 420 },
          { type: 'golden_leaves', amount: 18 },
        ];
      case 'prestige':
        return [
          { type: 'leaves', amount: 140 + Math.floor(level / 2) },
          { type: 'golden_leaves', amount: 6 },
          {
            type: 'frozen_streak',
            amount: 1,
            fallbackLeaves: LEVEL_REWARD_FROZEN_FALLBACK_LEAVES,
          },
        ];
      case 'major':
        return [
          { type: 'leaves', amount: 100 + Math.floor(level / 5) * 3 },
          { type: 'golden_leaves', amount: 5 },
          {
            type: 'frozen_streak',
            amount: 1,
            fallbackLeaves: LEVEL_REWARD_FROZEN_FALLBACK_LEAVES,
          },
        ];
      case 'checkpoint':
        return [
          { type: 'leaves', amount: 60 + Math.floor(level / 10) * 4 },
          { type: 'golden_leaves', amount: 3 },
        ];
      case 'minor':
        // Mega Plant (a cada 5): folhas + 1 dourada — UI apresenta como presente especial.
        return [
          { type: 'leaves', amount: 45 + Math.floor(level / 10) * 4 },
          { type: 'golden_leaves', amount: 1 },
        ];
      default: {
        // Folhas douradas “espalhadas” em níveis comuns (determinístico, ~1/7).
        const sprinkleGolden = level > 1 && ((level * 11 + 5) % 7 === 0);
        if (sprinkleGolden) {
          return [
            { type: 'leaves', amount: leavesForStandardLevel(level) },
            { type: 'golden_leaves', amount: 1 },
          ];
        }
        return [{ type: 'leaves', amount: leavesForStandardLevel(level) }];
      }
    }
  })();

  if (lane !== 'premium') return base;

  // Lane com anúncio mantém o bônus proporcional sobre o valor garantido.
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
    ...(isMegaPlantLevel(level)
      ? { megaPlant: Object.freeze({ maxSlots: MEGA_PLANT_MAX_SLOTS, resolved: false, drops: Object.freeze([]) }) }
      : {}),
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
 * - free → catálogo
 * - lane com anúncio ≤ legacyThrough → montante free do direito V1 já adquirido
 */
export function resolveClaimableReward(
  level: number,
  options: { legacyThrough: number },
): LevelRewardDefinition | null {
  const reward = resolveLevelReward(level);
  if (!reward) return null;
  if (reward.lane === 'free') return reward;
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
    /** Compatibilidade do parâmetro V1; não autoriza um resgate novo. */
    legacyThrough: number;
  },
): boolean {
  if (options.claimed || level > options.currentLevel) return false;
  const lane = laneForLevel(level);
  if (lane === 'free') return true;
  // Receipts anteriores são preservados pelo serviço. Um resgate novo desta
  // lane exige anúncio verificado, mesmo com pass ou watermark antigos.
  return false;
}
