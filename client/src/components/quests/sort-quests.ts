export function sortUnclaimedQuestsFirst<T extends { claimed: boolean }>(quests: readonly T[]): T[] {
  return [...quests].sort((a, b) => Number(a.claimed) - Number(b.claimed));
}
