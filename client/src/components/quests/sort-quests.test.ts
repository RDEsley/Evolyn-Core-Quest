import { describe, expect, it } from 'vitest';
import { sortUnclaimedQuestsFirst } from './sort-quests';

describe('sortUnclaimedQuestsFirst', () => {
  it('moves completed quests after incomplete quests and preserves order in each group', () => {
    const quests = [
      { id: 'claimed-first', claimed: true },
      { id: 'open-first', claimed: false },
      { id: 'claimed-second', claimed: true },
      { id: 'open-second', claimed: false },
    ];

    expect(sortUnclaimedQuestsFirst(quests).map((quest) => quest.id)).toEqual([
      'open-first', 'open-second', 'claimed-first', 'claimed-second',
    ]);
  });
});
