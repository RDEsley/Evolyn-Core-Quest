import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { describe, expect, it } from 'vitest';
import { FOLGA_MAX_STOCK, FOLGA_PRICE_LEAVES } from '../../shared/economy/folga.js';

const migration = readFileSync(
  new URL('../../supabase/migrations/20261113091000_folga_purchase.sql', import.meta.url),
  'utf8',
);
const USER = '00000000-0000-4000-8000-0000000000f1';

async function buy(db: PGlite) {
  const { rows } = await db.query<{ r: { status: string; folgas: number } }>(
    'select public.purchase_folga_atomic($1, $2, $3) as r',
    [USER, FOLGA_PRICE_LEAVES, FOLGA_MAX_STOCK],
  );
  return rows[0]!.r;
}

// PGlite sobe um Postgres em memória: em paralelo com a suíte inteira passa dos 5 s padrão.
describe('compra de Folga', { timeout: 30_000 }, () => {
  it('desconta Folhas, respeita o estoque máximo e recusa sem saldo', async () => {
    const db = new PGlite();
    await db.exec(`create role anon; create role authenticated;
      create table public.profiles(id uuid primary key, cosmeticos jsonb, inventario jsonb, updated_at timestamptz);
      insert into public.profiles values ('${USER}', '{"moedas":${FOLGA_PRICE_LEAVES * 3 + 10}}',
        '{"itens":[{"item_id":"energy_drink","quantidade":1}]}', now());`);
    await db.exec(migration);

    expect(await buy(db)).toMatchObject({ status: 'purchased', folgas: 2 });
    expect(await buy(db)).toMatchObject({ status: 'full', folgas: 2 });
    const { rows } = await db.query<{ moedas: number; itens: unknown }>(
      `select (cosmeticos->>'moedas')::int as moedas, inventario->'itens' as itens from public.profiles`,
    );
    expect(rows[0]).toEqual({ moedas: FOLGA_PRICE_LEAVES * 2 + 10, itens: [{ item_id: 'frozen_streak', quantidade: 2 }] });

    await db.exec(`update public.profiles set cosmeticos = '{"moedas":5}', inventario = '{"itens":[]}'`);
    expect(await buy(db)).toMatchObject({ status: 'insufficient' });
  });
});
