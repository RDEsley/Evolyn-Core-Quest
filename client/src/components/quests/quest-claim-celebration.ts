import type { QuestStatus } from '@/lib/api/quests';

export function completesQuestScopeOnClaim(
  quests: QuestStatus[],
  claimedQuestId: string,
): boolean {
  const claimedQuest = quests.find((quest) => quest.id === claimedQuestId);
  if (!claimedQuest || claimedQuest.claimed) return false;

  const scopeQuests = quests.filter((quest) => quest.scope === claimedQuest.scope);
  return scopeQuests.length > 0 && scopeQuests.every((quest) => quest.claimed || quest.id === claimedQuestId);
}
