import { describe, expect, it } from 'vitest';
import { parseRewardCodeInput } from '../src/utils/reward-code-input.js';

const now = new Date('2026-11-12T12:00:00Z');

describe('parseRewardCodeInput', () => {
  it('normaliza o código e aceita uma recompensa simples', () => {
    const result = parseRewardCodeInput({ code: ' Natal2026 ', leaves: '500', note: ' campanha ' }, now);
    expect(result).toEqual({
      ok: true,
      value: { code: 'natal2026', leaves: 500, golden: 0, xp: 0, frozen: 0, max_uses: null, expires_at: null, note: 'campanha' },
    });
  });

  it('recusa código inválido, sem recompensa, valores fora do limite e validade passada', () => {
    expect(parseRewardCodeInput({ code: 'a b', leaves: 1 }, now).ok).toBe(false);
    expect(parseRewardCodeInput({ code: 'vazio' }, now).ok).toBe(false);
    expect(parseRewardCodeInput({ code: 'muito', golden: 5000 }, now).ok).toBe(false);
    expect(parseRewardCodeInput({ code: 'neg', leaves: -1 }, now).ok).toBe(false);
    expect(parseRewardCodeInput({ code: 'velho', xp: 10, expires_at: '2026-01-01' }, now).ok).toBe(false);
    expect(parseRewardCodeInput({ code: 'usos', xp: 10, max_uses: 0 }, now).ok).toBe(false);
  });
});
