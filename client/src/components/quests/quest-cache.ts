import type { QuestStatus } from '@/lib/api/quests';

export const questCache = new Map<string, QuestStatus[]>();

export function hasCachedQuests(userId: string | undefined): boolean {
  return Boolean(userId && questCache.has(userId));
}
