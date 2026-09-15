import { isMegaPlantLevel, type LevelRewardLane } from './level-reward-types.js';

/**
 * Presentes RNG normais do Caminho (além da recompensa fixa / Mega).
 * FREE normal: 1 · PREMIUM normal: 3 · FREE×5: 0 (+Mega) · PREMIUM×5: 2 (+Mega)
 */
export function levelPathNormalGiftRollCount(level: number, lane: LevelRewardLane): number {
  const mega = isMegaPlantLevel(level);
  if (lane === 'premium') return mega ? 2 : 3;
  return mega ? 0 : 1;
}
