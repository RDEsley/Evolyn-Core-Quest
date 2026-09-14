import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  advanceBootPhraseState,
  BOOT_PHRASES,
  createInitialBootPhraseState,
  reshuffleBootPhrasesAvoidingRepeat,
  shuffleBootPhrases,
} from '../../client/src/lib/app-boot-phrases.js';

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const read = (path: string) => readFileSync(resolve(rootDir, path), 'utf8');

describe('AppBootScreen phrase shuffle', () => {
  it('shuffleBootPhrases is a complete permutation', () => {
    const shuffled = shuffleBootPhrases(BOOT_PHRASES);
    expect(shuffled).toHaveLength(BOOT_PHRASES.length);
    expect(new Set(shuffled).size).toBe(BOOT_PHRASES.length);
    for (const phrase of BOOT_PHRASES) {
      expect(shuffled).toContain(phrase);
    }
  });

  it('reshuffle after cycle avoids immediate repeat when possible', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const last = BOOT_PHRASES[0];
    const next = reshuffleBootPhrasesAvoidingRepeat(BOOT_PHRASES, last);
    expect(next).toHaveLength(BOOT_PHRASES.length);
    if (BOOT_PHRASES.length > 1) {
      expect(next[0]).not.toBe(last);
    }
    vi.restoreAllMocks();
  });

  it('advanceBootPhraseState walks the order then reshuffles at end', () => {
    const order = [...BOOT_PHRASES];
    const lastIndex = order.length - 1;
    const mid = advanceBootPhraseState(order, 0);
    expect(mid.index).toBe(1);
    expect(mid.order).toEqual(order);

    const wrapped = advanceBootPhraseState(order, lastIndex);
    expect(wrapped.index).toBe(0);
    expect(wrapped.order).toHaveLength(BOOT_PHRASES.length);
    if (BOOT_PHRASES.length > 1) {
      expect(wrapped.order[0]).not.toBe(order[lastIndex]);
    }
  });

  it('initial state picks a random index within shuffled order', () => {
    const state = createInitialBootPhraseState();
    expect(state.order).toHaveLength(BOOT_PHRASES.length);
    expect(state.index).toBeGreaterThanOrEqual(0);
    expect(state.index).toBeLessThan(BOOT_PHRASES.length);
    expect(state.order[state.index]).toBeTruthy();
  });

  it('boot phrases have no trailing period', () => {
    for (const phrase of BOOT_PHRASES) {
      expect(phrase.endsWith('.')).toBe(false);
      expect(phrase.trim().length).toBeGreaterThan(12);
    }
  });
});

describe('AppBootScreen reduced motion', () => {
  it('does not start phrase interval when reduceMotion is on', () => {
    const source = read('client/src/components/auth/AppBootScreen.tsx');
    expect(source).toMatch(/if \(reduceMotion\) return undefined/);
    expect(source).toMatch(/useReducedMotion/);
    expect(source).toMatch(/randomBootPhrase/);
    expect(source).not.toMatch(/setInterval\([^)]*reduceMotion/);
  });
});
