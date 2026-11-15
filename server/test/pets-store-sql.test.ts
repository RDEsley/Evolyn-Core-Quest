import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { beforeEach, describe, expect, it } from 'vitest';
import { ownedPetIds, PETS } from '../../shared/pets.js';

const migration = readFileSync(
  new URL('../../supabase/migrations/20261114172039_pets_and_store.sql', import.meta.url),
  'utf8',
);
const USER = '00000000-0000-4000-8000-000000000001';

async function createDb(leaves: number, golden: number) {
  const db = new PGlite();
  await db.exec(`create role anon; create role authenticated; create role service_role;
    create table public.profiles(id uuid primary key, cosmeticos jsonb, gems integer, updated_at timestamptz default now());
    insert into public.profiles(id, cosmeticos, gems) values ('${USER}', '{"moedas": ${leaves}, "desbloqueados": ["borda_basica"]}', ${golden});`);
  await db.exec(migration);
  return db;
}

async function buy(db: PGlite, key: string, currency: string, price: number) {
  const { rows } = await db.query<{ r: { status: string; leaves?: number; golden?: number } }>(
    'select public.purchase_pet_atomic($1, $2, $3, $4) as r',
    [USER, key, currency, price],
  );
  return rows[0]!.r;
}

async function profile(db: PGlite) {
  const { rows } = await db.query<{ cosmeticos: { moedas: number; desbloqueados: string[] }; gems: number }>(
    'select cosmeticos, gems from public.profiles where id = $1',
    [USER],
  );
  return rows[0]!;
}

describe('compra de pets', { timeout: 30_000 }, () => {
  let db: PGlite;
  beforeEach(async () => {
    db = await createDb(2000, 10);
  });

  it('desconta Folhas, guarda o pet e não cobra duas vezes', async () => {
    expect(await buy(db, 'pet_vasinho', 'leaves', 1500)).toMatchObject({ status: 'purchased', leaves: 500 });
    expect(await buy(db, 'pet_vasinho', 'leaves', 1500)).toMatchObject({ status: 'already_owned' });
    const after = await profile(db);
    expect(after.cosmeticos.moedas).toBe(500);
    expect(after.cosmeticos.desbloqueados).toContain('pet_vasinho');
  });

  it('recusa saldo insuficiente sem mexer em nada', async () => {
    expect(await buy(db, 'pet_luminho', 'golden', 60)).toMatchObject({ status: 'insufficient' });
    expect((await profile(db)).gems).toBe(10);
  });

  it('troca Folhas douradas por Folhas', async () => {
    const { rows } = await db.query<{ r: { status: string; leaves: number; golden: number } }>(
      'select public.exchange_golden_leaves_atomic($1, 5, 500) as r',
      [USER],
    );
    expect(rows[0]!.r).toMatchObject({ status: 'exchanged', leaves: 2500, golden: 5 });
  });
});

describe('posse de pets', () => {
  it('grátis sempre, conquista quando tem, compra quando está guardada', () => {
    const owned = ownedPetIds({ desbloqueados: ['pet_tech'], conquistas: ['early_bird'] });
    expect([...owned].sort()).toEqual(['classico', 'companheiro', 'passaro', 'tech']);
    expect(PETS).toHaveLength(20);
  });

  it('Luminho, Espírito e Violinista só com dinheiro; Violinista também sai na caixa', () => {
    const paid = PETS.filter((pet) => pet.unlock.tipo === 'dinheiro').map((pet) => pet.id).sort();
    expect(paid).toEqual(['espirito', 'luminho', 'violinista']);
    expect(PETS.find((pet) => pet.id === 'violinista')).toMatchObject({
      raridade: 'secreto',
      unlock: { tipo: 'dinheiro', price_cents: 3900, caixa: true },
    });
    // Quem já comprou com douradas continua com o pet.
    expect(ownedPetIds({ desbloqueados: ['pet_luminho'] }).has('luminho')).toBe(true);
  });
});
