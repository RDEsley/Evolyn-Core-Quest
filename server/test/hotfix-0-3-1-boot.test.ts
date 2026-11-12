import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  isCelebrationNavLocked,
  setCelebrationNavLocked,
  subscribeCelebrationNavLock,
} from '../../client/src/lib/celebration-nav-lock.js';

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


  it('RootErrorBoundary e shell watchdog existem', () => {
    expect(read('client/src/main.tsx')).toMatch(/RootErrorBoundary/);
    expect(read('client/index.html')).toContain('/boot-shell.js');
    expect(read('client/public/boot-shell.js')).toMatch(/evolyn-shell-boot/);
    expect(read('client/src/components/effects/GlobalEffectsHost.tsx')).toMatch(/MiniErrorBoundary/);
    expect(read('client/src/components/effects/GlobalEffectsHost.tsx')).toMatch(/lazyWithRecovery/);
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
