import { describe, expect, it } from 'vitest';
import { PET_IDS } from '@shared/pets';
import { resolveIdentityBorder } from '@/lib/identity-border';
import { PET_IDLE_EXPRESSIONS } from './pet-moods';

describe('pets', () => {
  it('cada pet tem pelo menos 2 expressões além de piscar', () => {
    for (const pet of PET_IDS) {
      const expressions = PET_IDLE_EXPRESSIONS[pet];
      expect(expressions.length, pet).toBeGreaterThanOrEqual(2);
      expect(expressions, pet).not.toContain('happy');
    }
  });
});

describe('borda de identidade', () => {
  it('molduras de pódio saíram; a Especial vira a borda Especial', () => {
    expect(resolveIdentityBorder({ moldura_equipada: 'ouro' })).toEqual({ moldura: null, borderLoja: null });
    expect(resolveIdentityBorder({ moldura_equipada: 'especial' })).toEqual({ moldura: null, borderLoja: 'borda_especial' });
    expect(resolveIdentityBorder({ borda_perfil_fonte: 'loja', moldura_loja_equipada: 'borda_aurora' })).toEqual({
      moldura: null,
      borderLoja: 'borda_aurora',
    });
  });
});
