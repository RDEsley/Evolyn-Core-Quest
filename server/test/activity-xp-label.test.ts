import { describe, expect, it } from 'vitest';
import { formatActivityXpLabel } from '../../shared/economy/activity-xp-label.js';

describe('formatActivityXpLabel', () => {
  it('esconde label em ocorrência já concluída', () => {
    expect(formatActivityXpLabel('a1', [], 0, 'done')).toBeNull();
  });

  it('mostra valor cheio quando ainda cabe recompensa', () => {
    expect(formatActivityXpLabel('a1', [], 0, 'pending')).toBe('+30 XP');
  });

  it('mostra parcial quando o cap limita', () => {
    expect(formatActivityXpLabel('a1', [], 240, 'pending')).toBe('até +10 XP');
  });

  it('esconde XP quando meta diária está cheia', () => {
    expect(formatActivityXpLabel('a1', [], 250, 'pending')).toBeNull();
  });

  it('esconde XP quando já há log do mesmo activity_id no dia', () => {
    expect(
      formatActivityXpLabel('a1', [{ activity_id: 'a1' }], 30, 'pending'),
    ).toBeNull();
  });
});
