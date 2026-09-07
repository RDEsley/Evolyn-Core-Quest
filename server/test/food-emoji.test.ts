import { describe, expect, it } from 'vitest';
import {
  FOOD_EMOJI_FALLBACK,
  resolveFoodEmoji,
} from '../../shared/nutrition/food-emoji.js';
import { foldFoodName } from '../../shared/nutrition/macros.js';

describe('resolveFoodEmoji', () => {
  it('mapeia catálogo conhecido', () => {
    expect(resolveFoodEmoji({ name: 'Melancia' })).toBe('🍉');
    expect(resolveFoodEmoji({ name: 'Banana prata' })).toBe('🍌');
    expect(resolveFoodEmoji({ name: 'Arroz branco cozido' })).toBe('🍚');
    expect(resolveFoodEmoji({ name: 'Feijão carioca cozido' })).toBe('🫘');
    expect(resolveFoodEmoji({ name: 'Ovo cozido' })).toBe('🥚');
    expect(resolveFoodEmoji({ name: 'Frango grelhado' })).toBe('🍗');
    expect(resolveFoodEmoji({ name: 'Cuscuz de milho cozido' })).toBe('🌽');
  });

  it('respeita emoji persistido e fallback', () => {
    expect(resolveFoodEmoji({ emoji: '🍍', name: 'Melancia' })).toBe('🍍');
    expect(resolveFoodEmoji({ name: 'Comida misteriosa XYZ' })).toBe(FOOD_EMOJI_FALLBACK);
  });

  it('infere user food pelo nome (sem alterar name)', () => {
    const name = 'frango da minha mãe';
    expect(foldFoodName(name)).toContain('frango');
    expect(resolveFoodEmoji({ name })).toBe('🍗');
    expect(resolveFoodEmoji({ name: 'vitamina hipercalórica' })).toBe('🥤');
    expect(resolveFoodEmoji({ name: 'ovo cozido caseiro' })).toBe('🥚');
  });

  it('busca continua independente de emoji (name limpo)', () => {
    const name = 'Melancia';
    expect(name.includes('🍉')).toBe(false);
    expect(foldFoodName(name)).toBe('melancia');
  });
});
