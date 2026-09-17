import { describe, expect, it, vi } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  advanceBootPhraseState,
  BOOT_PHRASES,
  createInitialBootPhraseState,
  reshuffleBootPhrasesAvoidingRepeat,
  shuffleBootPhrases,
} from '../../client/src/lib/app-boot-phrases.js';
import {
  BOOT_TIP_ROTATE_MS,
  BOOT_TIPS,
  BOOT_TIPS_HALLOWEEN,
  createBootTipPool,
} from '../../client/src/lib/boot-tips.js';
import { approachBootPercent, resolveBootProgress } from '../../client/src/lib/boot-progress.js';
import {
  BOOT_BACKGROUND_SRC,
  isHalloweenBootWindow,
  resolveBootTheme,
} from '../../client/src/lib/boot-theme.js';

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const read = (path: string) => readFileSync(resolve(rootDir, path), 'utf8');

describe('AppBootScreen phrase shuffle (legacy pool)', () => {
  it('shuffleBootPhrases is a complete permutation', () => {
    const shuffled = shuffleBootPhrases(BOOT_PHRASES);
    expect(shuffled).toHaveLength(BOOT_PHRASES.length);
    expect(new Set(shuffled).size).toBe(BOOT_PHRASES.length);
  });

  it('reshuffle after cycle avoids immediate repeat when possible', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const last = BOOT_PHRASES[0];
    const next = reshuffleBootPhrasesAvoidingRepeat(BOOT_PHRASES, last);
    expect(next).toHaveLength(BOOT_PHRASES.length);
    if (BOOT_PHRASES.length > 1) expect(next[0]).not.toBe(last);
    vi.restoreAllMocks();
  });

  it('advanceBootPhraseState walks the order then reshuffles at end', () => {
    const order = [...BOOT_PHRASES];
    const mid = advanceBootPhraseState(order, 0);
    expect(mid.index).toBe(1);
    const wrapped = advanceBootPhraseState(order, order.length - 1);
    expect(wrapped.index).toBe(0);
  });

  it('initial state picks a random index within shuffled order', () => {
    const state = createInitialBootPhraseState();
    expect(state.index).toBeGreaterThanOrEqual(0);
    expect(state.index).toBeLessThan(state.order.length);
  });
});

describe('boot tips', () => {
  it('keeps a valid tip list without medical claims', () => {
    expect(BOOT_TIPS.length).toBeGreaterThanOrEqual(10);
    for (const tip of BOOT_TIPS) {
      expect(tip.trim().length).toBeGreaterThan(12);
      expect(tip.toLowerCase()).not.toMatch(/cura|diagnóstico|medicamento/);
    }
    expect(BOOT_TIPS_HALLOWEEN.length).toBeGreaterThanOrEqual(2);
    expect(createBootTipPool(true).length).toBeGreaterThan(BOOT_TIPS.length);
  });

  it('does not rotate tips frantically', () => {
    expect(BOOT_TIP_ROTATE_MS).toBeGreaterThanOrEqual(4000);
    const screen = read('client/src/components/auth/AppBootScreen.tsx');
    expect(screen).toContain('BOOT_TIP_ROTATE_MS');
    expect(screen).toMatch(/if \(reduceMotion \|\| exiting/);
  });
});

describe('boot theme / Halloween', () => {
  it('stores both provided backgrounds under public/media/boot', () => {
    for (const path of Object.values(BOOT_BACKGROUND_SRC)) {
      expect(existsSync(resolve(rootDir, 'client/public', path.replace(/^\//, '')))).toBe(true);
    }
    expect(BOOT_BACKGROUND_SRC.default).toBe('/media/boot/evolyn-initialization.png');
    expect(BOOT_BACKGROUND_SRC.halloween).toBe('/media/boot/evolyn-initialization-halloween.png');
    expect(read('client/index.html')).not.toContain('evolyn-initialization.jpg');
  });

  it('resolves Halloween in America/Sao_Paulo window Oct 24–Nov 1', () => {
    expect(isHalloweenBootWindow(new Date('2026-10-23T15:00:00-03:00'))).toBe(false);
    expect(isHalloweenBootWindow(new Date('2026-10-24T00:30:00-03:00'))).toBe(true);
    expect(isHalloweenBootWindow(new Date('2026-10-31T20:00:00-03:00'))).toBe(true);
    expect(isHalloweenBootWindow(new Date('2026-11-01T23:30:00-03:00'))).toBe(true);
    expect(isHalloweenBootWindow(new Date('2026-11-02T00:30:00-03:00'))).toBe(false);
    expect(resolveBootTheme(new Date('2026-09-14T12:00:00-03:00'))).toBe('default');
    expect(resolveBootTheme(new Date('2026-10-31T12:00:00-03:00'))).toBe('halloween');
  });
});

describe('boot progress', () => {
  it('never exceeds 100 and caps while blocked', () => {
    const auth = resolveBootProgress({
      authLoading: true,
      isAuthenticated: false,
      dataReady: false,
    });
    expect(auth.percent).toBeLessThanOrEqual(90);
    expect(auth.percent).toBeGreaterThan(0);

    const profile = resolveBootProgress({
      authLoading: false,
      isAuthenticated: true,
      dataReady: false,
    });
    expect(profile.percent).toBeLessThanOrEqual(90);
    expect(profile.phase).toBe('profile');

    const ready = resolveBootProgress({
      authLoading: false,
      isAuthenticated: true,
      dataReady: true,
      exiting: true,
    });
    expect(ready.percent).toBe(100);
    expect(ready.phase).toBe('ready');
  });

  it('error does not report 100%', () => {
    const errored = resolveBootProgress({
      authLoading: false,
      isAuthenticated: true,
      dataReady: false,
      hasError: true,
    });
    expect(errored.percent).toBeLessThan(100);
    expect(errored.phase).toBe('error');
  });

  it('approachBootPercent only moves toward the real target', () => {
    expect(approachBootPercent(20, 62, 10)).toBe(30);
    expect(approachBootPercent(90, 62, 10)).toBe(62);
    expect(approachBootPercent(95, 100, 24)).toBe(100);
  });
});

describe('AppBootScreen legacy assets', () => {
  it('keeps the legacy component accessible while the gate renders no splash', () => {
    const screen = read('client/src/components/auth/AppBootScreen.tsx');
    const css = read('client/src/styles/app-boot.css');
    const gate = read('client/src/components/auth/AppBootGate.tsx');
    expect(screen).toContain('role="progressbar"');
    expect(screen).toContain('aria-valuemin={0}');
    expect(screen).toContain('aria-valuemax={100}');
    expect(screen).toContain('aria-valuenow={percent}');
    expect(screen).not.toMatch(/APP_BOOT_MARK_SRC|app-boot-screen__mark/);
    expect(css).toContain('background-size: cover');
    expect(css).toContain('env(safe-area-inset-bottom');
    expect(css).toContain('prefers-reduced-motion');
    expect(gate).not.toContain('AppBootScreen');
    expect(gate).not.toContain('resolveBootProgress');
    expect(gate).not.toContain('resolveBootTheme');
  });

  it('does not connect opening.mp3 on boot', () => {
    const screen = read('client/src/components/auth/AppBootScreen.tsx');
    const gate = read('client/src/components/auth/AppBootGate.tsx');
    const html = read('client/index.html');
    const assets = read('client/src/lib/sounds/event-assets.ts');
    expect(screen).not.toContain('opening.mp3');
    expect(gate).not.toContain('opening.mp3');
    expect(html).not.toContain('opening.mp3');
    expect(assets).toContain('Staged — sem hook');
  });
});
