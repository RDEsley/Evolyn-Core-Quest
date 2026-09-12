/** Estado visual do Gift da meta — nunca claimable enquanto status não resolveu. */
export function resolveDailyGiftReadyState(
  gift: { unlocked: boolean; claimed: boolean } | null,
  _activityXp = 0,
  _activityCap = 0,
): { resolved: boolean; ready: boolean; claimed: boolean } {
  if (!gift) {
    return { resolved: false, ready: false, claimed: false };
  }
  return {
    resolved: true,
    ready: Boolean(gift.unlocked && !gift.claimed),
    claimed: Boolean(gift.claimed),
  };
}
