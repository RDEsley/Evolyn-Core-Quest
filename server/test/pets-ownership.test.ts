import { describe, expect, it } from 'vitest';
import { unlockEverythingForUser } from '../src/services/shop.js';
import { COSMETICS } from '../../shared/cosmetics.js';
import type { UserMutable } from '../src/repositories/user-repository.js';
import { sanitizeUser } from '../src/utils/sanitize-user.js';
import { PET_IDS, equippedPetId } from '../../shared/pets.js';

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
    for (const pet of PET_IDS) expect(user.cosmeticos.desbloqueados).toContain(`pet_${pet}`);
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

describe('estado do pet pelos dias parados', () => {
  it('conta só os dias inteiros entre o último dia ativo e hoje', async () => {
    const { missedActiveDays } = await import('../../shared/pets.js');
    expect(missedActiveDays('2026-12-03', '2026-12-03')).toBe(0);
    expect(missedActiveDays('2026-12-03', '2026-12-02')).toBe(0);
    expect(missedActiveDays('2026-12-03', '2026-12-01')).toBe(1);
    expect(missedActiveDays('2026-03-01', '2026-02-26')).toBe(2);
    expect(missedActiveDays('2026-12-03', null)).toBe(0);
    expect(missedActiveDays('2026-12-03', '2026-12-05')).toBe(0);
  });

  it('fica triste com 2 dias parados e cansado com 5', async () => {
    const { petConditionFor } = await import('../../shared/pets.js');
    expect(petConditionFor('2026-12-10', '2026-12-08')).toBe('ok');
    expect(petConditionFor('2026-12-10', '2026-12-07')).toBe('sad');
    expect(petConditionFor('2026-12-10', '2026-12-05')).toBe('sad');
    expect(petConditionFor('2026-12-10', '2026-12-04')).toBe('tired');
    expect(petConditionFor('2026-12-10', '2025-01-01')).toBe('tired');
  });
});

describe('ícone grande dos avisos no Android', () => {
  it('todo pet tem o recurso drawable que o plugin de avisos lê', async () => {
    const { existsSync } = await import('node:fs');
    const { PET_IDS } = await import('../../shared/pets.js');
    const dir = new URL('../../android/app/src/main/res/drawable-nodpi/', import.meta.url);
    for (const pet of PET_IDS) expect(existsSync(new URL(`pet_${pet}.png`, dir)), pet).toBe(true);
  });
});
