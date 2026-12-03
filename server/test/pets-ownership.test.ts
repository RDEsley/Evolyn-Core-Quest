import { describe, expect, it } from 'vitest';
import { unlockEverythingForUser } from '../src/services/shop.js';
import { COSMETICS } from '../../shared/cosmetics.js';
import type { UserMutable } from '../src/repositories/user-repository.js';

function adminUser(desbloqueados: string[]) {
  return {
    gamificacao: { nivel_xp: 0 },
    cosmeticos: { desbloqueados, moedas: 0, moedas_xp_blocos: 0 },
    dados_salvos: null,
  } as unknown as UserMutable;
}

describe('pets: posse', () => {
  it('liberar tudo para o ADM não apaga pets comprados ou ganhos', () => {
    const user = adminUser(['pet_violinista', 'pet_neko', 'borda_basica']);
    unlockEverythingForUser(user);
    expect(user.cosmeticos.desbloqueados).toEqual(expect.arrayContaining(['pet_violinista', 'pet_neko']));
    for (const item of COSMETICS) expect(user.cosmeticos.desbloqueados).toContain(item.id);
    expect(new Set(user.cosmeticos.desbloqueados).size).toBe(user.cosmeticos.desbloqueados.length);
  });
});
