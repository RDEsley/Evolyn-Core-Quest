/** Nível máximo alcançável (1.0). Contas acima de 100 ficam em 100; o XP vitalício continua. */
export const MAX_ACCOUNT_LEVEL = 100;
/** A partir deste nível, cada nível custa o mesmo XP (fim de jogo alcançável). */
export const FLAT_XP_FROM_LEVEL = 50;
export const FLAT_XP_PER_LEVEL = 7500;

/** Step de incremento do requisito de XP ao subir de nível (tier a cada 10 níveis). */
export function xpStepForLevel(currentLevel: number): number {
  const level = Math.max(1, Math.floor(currentLevel));
  const tier = Math.floor((level - 1) / 10);
  return 50 * (tier + 1);
}

/** XP necessário para sair do nível atual e ir ao próximo. */
export function xpRequiredForNextLevel(currentLevel: number): number {
  const level = Math.max(1, Math.floor(currentLevel));
  if (level >= FLAT_XP_FROM_LEVEL) return FLAT_XP_PER_LEVEL;
  if (level === 1) return 100;
  return xpRequiredForNextLevel(level - 1) + xpStepForLevel(level);
}

export function xpLevelFromTotal(totalXp: number): number {
  let level = 1;
  let remaining = Math.max(0, totalXp);

  while (level < MAX_ACCOUNT_LEVEL && remaining >= xpRequiredForNextLevel(level)) {
    remaining -= xpRequiredForNextLevel(level);
    level += 1;
  }

  return level;
}

export interface XpLevelProgress {
  level: number;
  xpInLevel: number;
  xpToNext: number;
  isMaxLevel: boolean;
}

export function xpProgressFromTotal(totalXp: number): XpLevelProgress {
  let level = 1;
  let remaining = Math.max(0, totalXp);

  while (level < MAX_ACCOUNT_LEVEL && remaining >= xpRequiredForNextLevel(level)) {
    remaining -= xpRequiredForNextLevel(level);
    level += 1;
  }

  const isMaxLevel = level === MAX_ACCOUNT_LEVEL;

  return {
    level,
    xpInLevel: remaining,
    xpToNext: isMaxLevel ? 0 : xpRequiredForNextLevel(level),
    isMaxLevel,
  };
}

/** XP gastável na loja: progresso do nível atual (0%–99%), sem cair de level. */
export function spendableXpForShop(totalXp: number): number {
  const { xpInLevel, xpToNext, isMaxLevel } = xpProgressFromTotal(totalXp);
  if (isMaxLevel) return xpInLevel;
  const cap = Math.floor((xpToNext * 99) / 100);
  return Math.min(xpInLevel, cap);
}

export function xpFloorForLevel(level: number): number {
  const target = Math.min(MAX_ACCOUNT_LEVEL, Math.max(1, Math.floor(level)));
  let floor = 0;
  for (let current = 1; current < target; current += 1) {
    floor += xpRequiredForNextLevel(current);
  }
  return floor;
}

export function xpFloorForCurrentLevel(totalXp: number): number {
  const { level } = xpProgressFromTotal(totalXp);
  return xpFloorForLevel(level);
}
