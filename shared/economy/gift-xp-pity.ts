/**
 * Pity global de XP para rolls RNG de presentes.
 * Conta XP consecutivos; no 5º roll (após streak 4) XP é proibido.
 * Recompensas fixas/determinísticas NÃO devem chamar este helper.
 */

export const GIFT_XP_PITY_MAX_STREAK = 4 as const;

export function clampGiftXpPityStreak(value: unknown): number {
  const n = Math.floor(Number(value));
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.min(GIFT_XP_PITY_MAX_STREAK, n);
}

export function giftRewardIsXp(reward: { type?: string; xp?: number } | null | undefined): boolean {
  if (!reward) return false;
  if ((reward.xp ?? 0) > 0) return true;
  return reward.type === 'xp';
}

/** Após streak 4, o próximo roll RNG não pode ser XP. */
export function mustForceNonXpGift(pityStreak: number): boolean {
  return clampGiftXpPityStreak(pityStreak) >= GIFT_XP_PITY_MAX_STREAK;
}

/**
 * Escolhe o reward final e o próximo streak.
 * `candidate` = roll livre; `nonXp` = roll sem XP (pool renormalizado).
 */
export function resolveGiftRewardWithPity<T extends { type?: string; xp?: number }>(
  pityStreak: number,
  candidate: T,
  nonXp: T,
): { reward: T; nextPity: number; forcedNonXp: boolean } {
  const pity = clampGiftXpPityStreak(pityStreak);
  if (mustForceNonXpGift(pity)) {
    return { reward: nonXp, nextPity: 0, forcedNonXp: true };
  }
  if (giftRewardIsXp(candidate)) {
    return { reward: candidate, nextPity: pity + 1, forcedNonXp: false };
  }
  return { reward: candidate, nextPity: 0, forcedNonXp: false };
}

/** Aplica um drop/roll já final (ex.: Mega Plant) ao pity — não-XP zera. */
export function advancePityForResolvedReward(
  pityStreak: number,
  reward: { type?: string; xp?: number },
): number {
  if (giftRewardIsXp(reward)) {
    return Math.min(GIFT_XP_PITY_MAX_STREAK, clampGiftXpPityStreak(pityStreak) + 1);
  }
  return 0;
}
