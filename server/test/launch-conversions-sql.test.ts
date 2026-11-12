import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { describe, expect, it } from 'vitest';
import { COSMETICS } from '../../shared/cosmetics.js';

const migration = readFileSync(
  new URL('../../supabase/migrations/20261113090000_launch_conversions.sql', import.meta.url),
  'utf8',
);
const A = '00000000-0000-4000-8000-00000000000a';
const B = '00000000-0000-4000-8000-00000000000b';

async function createDb() {
  const db = new PGlite();
  await db.exec(`create role anon; create role authenticated;
    create table public.profiles(id uuid primary key, cosmeticos jsonb, inventario jsonb, updated_at timestamptz default now());
    insert into public.profiles(id, cosmeticos, inventario) values
      ('${A}', '{"moedas":100,"desbloqueados":["som_classico","som_pop","fundo_galaxia","fundo_galaxia"]}',
               '{"itens":[{"item_id":"frozen_streak","quantidade":16},{"item_id":"outro","quantidade":1}]}'),
      ('${B}', '{"moedas":0}', null);`);
  await db.exec(migration);
  return db;
}

async function profile(db: PGlite, id: string) {
  const { rows } = await db.query<{ cosmeticos: Record<string, unknown>; inventario: { itens: { item_id: string; quantidade: number }[] } }>(
    'select cosmeticos, inventario from public.profiles where id = $1',
    [id],
  );
  return rows[0]!;
}

// PGlite sobe um Postgres em memória: em paralelo com a suíte inteira passa dos 5 s padrão.
describe('conversões de lançamento', { timeout: 30_000 }, () => {
  it('troca Frozen por Folgas, reembolsa itens pagos e roda uma vez só', async () => {
    const db = await createDb();
    const { rows } = await db.query<{ r: Record<string, unknown> }>('select public.evolyn_apply_launch_conversions_all() as r');
    expect(rows[0]!.r).toEqual({ applied: 2, skipped: 0 });

    const a = await profile(db, A);
    // 16 Frozen → 2 Folgas (14) + 2 que sobram × 25 = 50; som_pop 1 + fundo_galaxia 743 (duplicado conta uma vez).
    expect(a.inventario.itens).toEqual([
      { item_id: 'outro', quantidade: 1 },
      { item_id: 'frozen_streak', quantidade: 2 },
    ]);
    expect(a.cosmeticos.moedas).toBe(100 + 50 + 1 + 743);
    expect(a.cosmeticos.desbloqueados).toContain('fundo_galaxia');

    const again = await db.query<{ r: Record<string, unknown> }>('select public.evolyn_apply_launch_conversions_all() as r');
    expect(again.rows[0]!.r).toEqual({ applied: 0, skipped: 2 });
    expect((await profile(db, A)).cosmeticos.moedas).toBe(894);
  });

  it('usa os mesmos preços da loja para sons e banners pagos', () => {
    const paid = COSMETICS.filter((c) => (c.kind === 'som' || c.kind === 'banner') && c.unlock.tipo === 'moedas');
    for (const item of paid) {
      expect(migration).toContain(`'${item.id}', ${item.unlock.preco_moedas}`);
    }
  });
});
