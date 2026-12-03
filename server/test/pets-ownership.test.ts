import { describe, expect, it } from 'vitest';
import { unlockEverythingForUser } from '../src/services/shop.js';
import { COSMETICS } from '../../shared/cosmetics.js';
import type { UserMutable } from '../src/repositories/user-repository.js';
import { sanitizeUser } from '../src/utils/sanitize-user.js';
import { equippedPetId } from '../../shared/pets.js';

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

describe('pets: pet exibido', () => {
  it('só mostra o pet escolhido se ele for da conta', () => {
    expect(equippedPetId({ pet_equipado: 'violinista', desbloqueados: [] })).toBe('classico');
    expect(equippedPetId({ pet_equipado: 'violinista', desbloqueados: ['pet_violinista'] })).toBe('violinista');
    expect(equippedPetId({ pet_equipado: 'zen', conquistas: ['atividades_25'] })).toBe('zen');
    expect(equippedPetId({ pet_equipado: 'companheiro' })).toBe('companheiro');
    expect(equippedPetId({ pet_equipado: 'inexistente' })).toBe('classico');
  });

  it('o usuário enviado ao app não carrega pet que a conta não tem', () => {
    const base = { id: 'u1', gamificacao: { nivel_xp: 0, conquistas: [] }, preferencias: {} };
    const notOwned = sanitizeUser({ ...base, cosmeticos: { pet_equipado: 'luminho', desbloqueados: [] } }) as { cosmeticos: { pet_equipado?: string } };
    expect(notOwned.cosmeticos.pet_equipado).toBe('classico');
    const owned = sanitizeUser({ ...base, cosmeticos: { pet_equipado: 'luminho', desbloqueados: ['pet_luminho'] } }) as { cosmeticos: { pet_equipado?: string } };
    expect(owned.cosmeticos.pet_equipado).toBe('luminho');
    const unchosen = sanitizeUser({ ...base, cosmeticos: { desbloqueados: [] } }) as { cosmeticos: { pet_equipado?: string } };
    expect(unchosen.cosmeticos.pet_equipado).toBeUndefined();
  });
});
