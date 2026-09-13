import { describe, expect, it } from 'vitest';
import {
  FOOD_EMOJI_FALLBACK,
  resolveFoodEmoji,
} from '../../shared/nutrition/food-emoji.js';
import { foldFoodName } from '../../shared/nutrition/macros.js';

const SAMPLE_NAMES = [
  'Melancia',
  'Banana prata',
  'Arroz branco cozido',
  'Feijão carioca cozido',
  'Ovo cozido',
  'Frango grelhado',
  'Cuscuz de milho cozido',
  'Granola',
  'Queijo cottage',
  'Whey protein',
  'Smoothie de morango',
  'Wrap de frango',
  'Sanduíche natural',
  'Atum em água',
  'Carne moída magra',
  'Salada verde',
  'Legumes refogados',
  'Ovos mexidos',
  'Overnight oats',
  'Pasta de amendoim',
  'Castanha de caju',
  'Batata-doce cozida',
  'Quinoa cozida',
  'Tofu grelhado',
  'Hummus',
  'Vitamina de banana',
  'Iogurte com granola',
  'Macarrão com frango',
  'Sopa de legumes',
  'Mix de frutas',
  'Comida misteriosa XYZ',
  'asdfghjkl qwerty',
  '',
];

describe('resolveFoodEmoji', () => {
  it('mapeia catálogo conhecido', () => {
    expect(resolveFoodEmoji({ name: 'Melancia' })).toBe('🍉');
    expect(resolveFoodEmoji({ name: 'Banana prata' })).toBe('🍌');
    expect(resolveFoodEmoji({ name: 'Arroz branco cozido' })).toBe('🍚');
    expect(resolveFoodEmoji({ name: 'Feijão carioca cozido' })).toBe('🫘');
    expect(resolveFoodEmoji({ name: 'Ovo cozido' })).toBe('🥚');
    expect(resolveFoodEmoji({ name: 'Frango grelhado' })).toBe('🍗');
    expect(resolveFoodEmoji({ name: 'Cuscuz de milho cozido' })).toBe('🌽');
    expect(resolveFoodEmoji({ name: 'Granola' })).toBe('🥣');
    expect(resolveFoodEmoji({ name: 'Queijo cottage' })).toBe('🧀');
    expect(resolveFoodEmoji({ name: 'Pasta de amendoim' })).toBe('🥜');
    expect(resolveFoodEmoji({ name: 'Batata-doce cozida' })).toBe('🍠');
  });

  it('respeita emoji persistido e fallback', () => {
    expect(resolveFoodEmoji({ emoji: '🍍', name: 'Melancia' })).toBe('🍍');
    expect(resolveFoodEmoji({ name: 'Comida misteriosa XYZ' })).toBe(FOOD_EMOJI_FALLBACK);
    expect(resolveFoodEmoji({ name: 'asdfghjkl qwerty' })).toBe(FOOD_EMOJI_FALLBACK);
  });

  it('infere user food pelo nome (sem alterar name)', () => {
    const name = 'frango da minha mãe';
    expect(foldFoodName(name)).toContain('frango');
    expect(resolveFoodEmoji({ name })).toBe('🍗');
    expect(resolveFoodEmoji({ name: 'vitamina hipercalórica' })).toBe('🥤');
    expect(resolveFoodEmoji({ name: 'ovo cozido caseiro' })).toBe('🥚');
    expect(resolveFoodEmoji({ name: 'salada completa' })).toBe('🥬');
    expect(resolveFoodEmoji({ name: 'sobremesa leve' })).toBe('🍮');
  });

  it('nunca retorna string vazia para amostras variadas', () => {
    for (const name of SAMPLE_NAMES) {
      const emoji = resolveFoodEmoji({ name: name || undefined });
      expect(emoji.length).toBeGreaterThan(0);
      expect(emoji).not.toBe('');
    }
    expect(resolveFoodEmoji({})).toBe(FOOD_EMOJI_FALLBACK);
    expect(resolveFoodEmoji({ emoji: '   ', name: 'Banana' })).toBe('🍌');
  });

  it('busca continua independente de emoji (name limpo)', () => {
    const name = 'Melancia';
    expect(name.includes('🍉')).toBe(false);
    expect(foldFoodName(name)).toBe('melancia');
  });
});
