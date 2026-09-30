import { describe, expect, it } from 'vitest';
import type { QuestStatus } from '@/lib/api/quests';
import { completesQuestScopeOnClaim } from './quest-claim-celebration';

const quests = (scope: QuestStatus['scope']): QuestStatus[] =>
  ['one', 'two', 'three'].map((id, index) => ({
    id: `${scope}-${id}`,
    scope,
    title: id,
    description: '',
    progress: 1,
    goal: 1,
    xp: 10,
    claimed: index < 2,
  }));

describe('completesQuestScopeOnClaim', () => {
  it.each(['daily', 'weekly', 'monthly'] as const)('celebrates only the final %s claim', (scope) => {
    const items = quests(scope);
    expect(completesQuestScopeOnClaim(items, `${scope}-one`)).toBe(false);
    expect(completesQuestScopeOnClaim(items, `${scope}-three`)).toBe(true);
    expect(completesQuestScopeOnClaim(items.map((quest) => ({ ...quest, claimed: true })), `${scope}-three`)).toBe(false);
  });

  it('does not treat another scope as part of this completion', () => {
    expect(completesQuestScopeOnClaim([...quests('daily'), ...quests('weekly')], 'weekly-three')).toBe(true);
  });
});
