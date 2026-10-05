import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = resolve(import.meta.dirname, '../..');

function readSrc(relativePath: string): string {
  return readFileSync(resolve(root, relativePath), 'utf8');
}

/**
 * Impede regressão: activity-quick-card é estrutura de swipe da Activity,
 * não design token genérico para Routine / NextUp.
 */
describe('card structural namespaces', () => {
  it('ActivityQuickCard owns activity-quick-card + surface', () => {
    const source = readSrc('client/src/features/activities/ActivityQuickCard.tsx');
    expect(source).toContain('activity-quick-card');
    expect(source).toContain('activity-quick-card__surface');
  });

  it('SortableRoutineCard uses routine-card, not activity-quick-card', () => {
    const source = readSrc('client/src/features/activities/RoutinesTab.tsx');
    expect(source).toContain('routine-card');
    expect(source).toContain('routine-card__body');
    expect(source).toContain('routine-card__handle');
    expect(source).not.toMatch(/activity-quick-card/);
  });

  it('NextUp GuideCard uses next-up-card, not activity-quick-card', () => {
    const source = readSrc('client/src/features/home/NextUp.tsx');
    expect(source).toContain('next-up-card');
    expect(source).toContain('next-up-card__icon');
    expect(source).toContain('next-up-card__body');
    expect(source).toContain('next-up-card__cta');
    expect(source).not.toMatch(/activity-quick-card/);
  });

  it('missions track allows vertical pan and blocks primary nav swipe', () => {
    const css = readSrc('client/src/styles/quests.css');
    const tsx = readSrc('client/src/components/quests/QuestCard.tsx');
    expect(css).toMatch(/touch-action:\s*pan-x\s+pan-y/);
    expect(tsx).toContain('data-no-nav-swipe');
    expect(tsx).toContain('Não foi possível carregar suas missões');
    expect(tsx).toContain('missions-board__skeleton-pane');
    expect(tsx).toContain('initialLoading');
    expect(tsx).toContain('refreshing');
    expect(tsx).not.toMatch(/setLoading\(true\)/);
  });

  it('Activity details expose explicit close control', () => {
    const source = readSrc('client/src/features/activities/ActivityDetailsSheet.tsx');
    expect(source).toContain('Fechar detalhes');
    expect(source).toContain('closeButtonLabel="Fechar detalhes"');
    expect(readSrc('client/src/components/ui/AppSurface.tsx')).toContain('className="app-surface__close"');
  });

  it('renders a full done surface and restores it after optimistic completion settles', () => {
    const source = readSrc('client/src/features/activities/ActivityQuickCard.tsx');
    const css = readSrc('client/src/styles/routine.css');
    expect(source).toMatch(/occurrence\.status === ["']done["']/);
    expect(source).toContain('activity-quick-card__done-mark');
    expect(source).not.toContain('emitXpPreview');
    expect(source).not.toContain('activity-quick-card__xp');
    expect(source).toContain('activity-quick-card__points');
    expect(source).toContain('acquireActivityCompletionLock');
    expect(source).toMatch(/setExiting\(["']complete["']\)/);
    expect(source).toContain('onComplete(origin)');
    expect(source).toContain('INTERACTION_LOCK_MS');
    expect(source).not.toContain('waitActivityRewardFlights');
    expect(source).toContain('activity-quick-card--interaction-locked');
    expect(source).toContain('activity-quick-card__title');
    expect(css).toContain('activity-quick-card__strike');
    expect(css).toContain('activity-quick-card__done-mark');
    expect(css).not.toMatch(/activity-quick-card--done[\s\S]*196 181 253/);
    expect(css).toContain('activity-complete-sheen');
    expect(css).toContain('activity-strike-through');
    expect(css).toContain('activity-quick-card--rollback');
    expect(css).toContain('activity-quick-card--interaction-locked');
  });

  it('starts complete mutation immediately — not after strike/check timers', () => {
    const source = readSrc('client/src/features/activities/ActivityQuickCard.tsx');
    const lock = readSrc('client/src/lib/activity-completion-lock.ts');
    const data = readSrc('client/src/features/activities/useActivitiesData.ts');

    // onComplete must appear before any setTimeout that advances choreography.
    const commitIdx = source.indexOf('const commitComplete');
    const onCompleteIdx = source.indexOf('onComplete(origin)', commitIdx);
    const lockTimerIdx = source.indexOf('releaseHeldLock()', onCompleteIdx);
    const strikeTimerIdx = source.indexOf('setPhase((current)', onCompleteIdx);
    expect(commitIdx).toBeGreaterThan(-1);
    expect(onCompleteIdx).toBeGreaterThan(commitIdx);
    expect(lockTimerIdx).toBeGreaterThan(onCompleteIdx);
    expect(strikeTimerIdx).toBeGreaterThan(onCompleteIdx);
    expect(source).not.toMatch(/setTimeout\([\s\S]{0,120}onComplete\(/);

    const lockMs = Number(source.match(/const INTERACTION_LOCK_MS\s*=\s*(\d+)/)?.[1] ?? NaN);
    expect(lockMs).toBeGreaterThan(0);
    expect(lockMs).toBeLessThan(500);

    expect(source).not.toContain('waitActivityRewardFlights');
    expect(lock).toContain('Micro-lock');
    expect(data).toContain('inFlightCompletesRef');
    expect(data).toContain('reconcileNeededRef');
    expect(data).toContain('reloadSeqRef');
    expect(data).not.toContain('void refresh();');
  });
});
