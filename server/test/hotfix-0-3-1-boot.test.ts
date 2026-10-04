import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  isCelebrationNavLocked,
  setCelebrationNavLocked,
  subscribeCelebrationNavLock,
} from '../../client/src/lib/celebration-nav-lock.js';
import {
  acquireActivityCompletionLock,
  isActivityCompletionLocked,
  releaseActivityCompletionLock,
} from '../../client/src/lib/activity-completion-lock.js';

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const read = (path: string) => readFileSync(resolve(rootDir, path), 'utf8');

describe('hotfix 0.3.1 — white screen / BrowserRouter', () => {
  beforeEach(() => {
    vi.stubGlobal('window', {
      dispatchEvent: () => true,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    });
  });

  afterEach(() => {
    setCelebrationNavLocked(false);
    releaseActivityCompletionLock();
    vi.unstubAllGlobals();
  });

  it('App usa BrowserRouter e HomeCelebrationHost NÃO usa useBlocker', () => {
    expect(read('client/src/App.tsx')).toMatch(/BrowserRouter/);
    expect(read('client/src/App.tsx')).not.toMatch(/createBrowserRouter/);
    const host = read('client/src/components/dashboard/HomeCelebrationHost.tsx');
    expect(host).not.toMatch(/\buseBlocker\b/);
    expect(host).toContain('useLocation');
    expect(host).toMatch(/setCelebrationNavLocked/);
    expect(host).toMatch(/backButton/);
    expect(read('client/src/components/layout/PrimaryBottomNav.tsx')).toMatch(
      /isCelebrationNavLocked|celebration-nav-lock/,
    );
  });

  it('celebration nav lock liga e libera com cleanup (streak sem Data Router)', () => {
    const seen: boolean[] = [];
    const unsub = subscribeCelebrationNavLock(() => seen.push(isCelebrationNavLocked()));
    expect(isCelebrationNavLocked()).toBe(false);
    setCelebrationNavLocked(true);
    expect(isCelebrationNavLocked()).toBe(true);
    setCelebrationNavLocked(false);
    expect(isCelebrationNavLocked()).toBe(false);
    unsub();
    expect(seen).toEqual([true, false]);
  });

  it('activity completion lock serializa entrypoints (card/details/runner)', () => {
    expect(acquireActivityCompletionLock()).toBe(true);
    expect(isActivityCompletionLocked()).toBe(true);
    expect(acquireActivityCompletionLock()).toBe(false);
    releaseActivityCompletionLock();
    expect(acquireActivityCompletionLock()).toBe(true);
    releaseActivityCompletionLock();
    expect(read('client/src/features/activities/TodayTab.tsx')).toMatch(
      /acquireActivityCompletionLock/,
    );
    expect(read('client/src/features/activities/RoutineRunner.tsx')).toMatch(
      /acquireActivityCompletionLock/,
    );
    expect(read('client/src/features/activities/ActivityQuickCard.tsx')).toMatch(
      /acquireActivityCompletionLock/,
    );
  });

  it('RootErrorBoundary e shell watchdog existem', () => {
    expect(read('client/src/main.tsx')).toMatch(/RootErrorBoundary/);
    expect(read('client/index.html')).toContain('/boot-shell.js');
    expect(read('client/public/boot-shell.js')).toMatch(/evolyn-shell-boot/);
    expect(read('client/src/components/effects/GlobalEffectsHost.tsx')).toMatch(/MiniErrorBoundary/);
    expect(read('client/src/components/effects/GlobalEffectsHost.tsx')).toMatch(/lazyWithRecovery/);
  });

  it('meta orb target está na barra, não no gift CTA', () => {
    const card = read('client/src/components/activities/DailyActivityMetaCard.tsx');
    expect(card).toMatch(/daily-activity-meta__bar-target[\s\S]*ACTIVITY_META_TARGET_ATTR/);
    expect(card).not.toMatch(/gift-cta[\s\S]*ACTIVITY_META_TARGET_ATTR/);
  });

  it('DailyGift usa leaf flight (não só pulse) e OpeningGift tem safety', () => {
    const gift = read('client/src/components/effects/DailyGiftOverlay.tsx');
    expect(gift).toMatch(/emitLeafFlight/);
    expect(gift).toMatch(/OPENING_SAFETY_MS/);
    expect(gift).toMatch(/MiniErrorBoundary/);
  });

  it('push upsert usa RPC atômica', () => {
    const repo = read('server/src/repositories/push-subscription-repository.ts');
    expect(repo).toContain('upsert_push_subscription_atomic');
    expect(read('supabase/migrations/20260911171259_push_upsert_atomic.sql')).toContain(
      'upsert_push_subscription_atomic',
    );
  });
});
