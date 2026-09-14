import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  resolveHomeQuestTeaserState,
  stickyClaimSurvivesQuestsChanged,
  type HomeQuestFeatured,
} from '../../client/src/features/home/home-quest-teaser-state.ts';

const root = resolve(import.meta.dirname, '../..');

function readSrc(relativePath: string): string {
  return readFileSync(resolve(root, relativePath), 'utf8');
}

const claimable: HomeQuestFeatured = {
  id: 'quest-a',
  claimed: false,
  progress: 3,
  goal: 3,
};

describe('HomeQuestTeaser sticky claim state', () => {
  it('keeps claimed id blocked while props still show the same featured.id', () => {
    const view = resolveHomeQuestTeaserState({
      ready: true,
      featured: claimable,
      stickyClaimedId: 'quest-a',
      local: { ...claimable, claimed: true },
    });
    expect(view.phase).toBe('waiting-next');
    expect(view.canClaim).toBe(false);
  });

  it('sticky claim survives quests-changed clearing local override', () => {
    expect(stickyClaimSurvivesQuestsChanged('quest-a')).toBe(true);
    const afterExternalClear = resolveHomeQuestTeaserState({
      ready: true,
      featured: claimable,
      stickyClaimedId: 'quest-a',
      local: undefined,
    });
    expect(afterExternalClear.phase).toBe('waiting-next');
    expect(afterExternalClear.canClaim).toBe(false);
  });

  it('shows the next quest when parent featured id changes', () => {
    const next: HomeQuestFeatured = {
      id: 'quest-b',
      claimed: false,
      progress: 1,
      goal: 2,
    };
    const view = resolveHomeQuestTeaserState({
      ready: true,
      featured: next,
      stickyClaimedId: 'quest-a',
      local: { ...claimable, claimed: true },
    });
    expect(view.phase).toBe('quest');
    expect(view.quest?.id).toBe('quest-b');
    expect(view.canClaim).toBe(false);
  });

  it('shows empty when parent featured becomes null after claim', () => {
    const view = resolveHomeQuestTeaserState({
      ready: true,
      featured: null,
      stickyClaimedId: null,
      local: undefined,
    });
    expect(view.phase).toBe('empty');
    expect(view.canClaim).toBe(false);
  });

  it('source: does not clear sticky/local on evolyn:quests-changed', () => {
    const source = readSrc('client/src/features/home/HomeQuestTeaser.tsx');
    expect(source).toContain('stickyClaimedId');
    expect(source).toContain('resolveHomeQuestTeaserState');
    expect(source).toMatch(/dispatchEvent\(new Event\(["']evolyn:quests-changed["']\)\)/);
    expect(source).not.toMatch(/addEventListener\(\s*['"]evolyn:quests-changed['"][\s\S]*setLocal\(undefined\)/);
  });
});
