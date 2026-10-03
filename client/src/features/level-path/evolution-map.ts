import { COSMETIC_BY_ID } from '@shared/cosmetics';
import type {
  LevelRewardItem,
  LevelRewardTrackNode,
  LevelRewardTrackResponse,
} from '@shared/progression/level-reward-types';

export const LEVELS_PER_REGION = 10;
export const EVOLUTION_REGIONS = [
  {
    name: 'Bosque dos começos',
    description: 'Toda grande jornada começa com uma pequena semente.',
    theme: 'grove',
  },
  {
    name: 'Lago da constância',
    description: 'Encontre seu ritmo. Cada passo deixa uma marca.',
    theme: 'lagoon',
  },
  {
    name: 'Vale dos cristais',
    description: 'Seu esforço começa a revelar novos tesouros.',
    theme: 'crystal',
  },
  {
    name: 'Jardim das alturas',
    description: 'Olhe até onde chegou. Ainda há muito para descobrir.',
    theme: 'sunrise',
  },
  {
    name: 'Santuário da evolução',
    description: 'Pequenos hábitos. Uma jornada extraordinária.',
    theme: 'sanctuary',
  },
] as const;

export function regionForLevel(level: number): number {
  return Math.floor((Math.max(1, level) - 1) / LEVELS_PER_REGION);
}

export function regionAppearance(region: number) {
  return EVOLUTION_REGIONS[region % EVOLUTION_REGIONS.length];
}

export function isRewardConcealed(
  node: LevelRewardTrackNode,
  track: LevelRewardTrackResponse,
): boolean {
  return (
    node.status === 'hidden' ||
    (track.cloudFromLevel != null &&
      node.level >= track.cloudFromLevel &&
      node.level > track.currentLevel &&
      !node.claimed)
  );
}

export function rewardItemAriaLabel(item: LevelRewardItem): string {
  if (item.type === 'xp') return `+${item.amount} XP`;
  if (item.type === 'leaves') return `${item.amount} Folhas`;
  if (item.type === 'golden_leaves')
    return `${item.amount} Folha${item.amount === 1 ? '' : 's'} dourada${item.amount === 1 ? '' : 's'}`;
  if (item.type === 'frozen_streak') return `${item.amount} Frozen Streak`;
  return COSMETIC_BY_ID[item.cosmeticId]?.nome ?? 'Cosmético exclusivo';
}
