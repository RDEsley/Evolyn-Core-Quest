import { beforeEach, describe, expect, it } from 'vitest';
import { clearCurrentPet, getCurrentPet, setCurrentPet } from './pet-store';

describe('pet do aparelho', () => {
  beforeEach(() => localStorage.clear());

  it('sair da conta volta ao pet padrão e apaga o salvo no aparelho', () => {
    setCurrentPet('violinista');
    expect(localStorage.getItem('evolyn:pet')).toBe('violinista');
    clearCurrentPet();
    expect(getCurrentPet()).toBe('classico');
    expect(localStorage.getItem('evolyn:pet')).toBeNull();
  });
});
