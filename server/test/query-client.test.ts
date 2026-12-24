import { readFileSync, readdirSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createDbClient, type DbClient } from '../src/db/query-client.js';

const directory = new URL('../../db/migrations/', import.meta.url);
const ANA = '00000000-0000-4000-8000-000000000001';
const BIA = '00000000-0000-4000-8000-000000000002';

/** Roda sobre as migrations reais: valida ao mesmo tempo a base do Neon e o cliente. */
describe('cliente de consultas sobre as migrations do Neon', () => {
  let pg: PGlite;
  let db: DbClient;

  beforeAll(async () => {
    pg = new PGlite();
    await pg.exec("set timezone to 'UTC'");
    for (const name of readdirSync(directory).filter((file) => file.endsWith('.sql')).sort()) {
      await pg.transaction((tx) => tx.exec(readFileSync(new URL(name, directory), 'utf8')));
    }
    db = createDbClient({ query: (text, values) => pg.query(text, values) as never });
    const { error } = await db.from('profiles').insert([
      { id: ANA, email: 'ana@example.test', password_hash: 'x', nome: 'Ana', gamificacao: { nivel_xp: 9 } },
      { id: BIA, email: 'bia@example.test', password_hash: 'x', nome: 'Bia', gamificacao: { nivel_xp: 10 } },
    ]);
    expect(error).toBeNull();
  }, 60_000);

  afterAll(() => pg.close());

  it('devolve datas em ISO e JSON como objeto', async () => {
    const { data } = await db.from('profiles').select('id,created_at,gamificacao').eq('id', ANA).single();
    expect(data.created_at).toMatch(/^\d{4}-\d\d-\d\dT.*\+00:00$/);
    expect(data.gamificacao).toEqual({ nivel_xp: 9 });
  });

  it('compara e ordena caminhos JSON como número', async () => {
    const { data } = await db.from('profiles').select('nome').order('gamificacao->nivel_xp', { ascending: false });
    expect(data).toEqual([{ nome: 'Bia' }, { nome: 'Ana' }]);
    const { count, data: head } = await db.from('profiles').select('id', { count: 'exact', head: true }).gt('gamificacao->nivel_xp', 9);
    expect([count, head]).toEqual([1, null]);
  });

  it('combina or, in, not, ilike e paginação sem aceitar SQL no valor', async () => {
    const found = await db.from('profiles').select('nome').or('nome.ilike.*an*,email.ilike.*bia*').order('nome').range(1, 5);
    expect(found.data).toEqual([{ nome: 'Bia' }]);
    expect((await db.from('profiles').select('nome').in('id', [])).data).toEqual([]);
    expect((await db.from('profiles').select('nome').not('nome', 'is', null)).data).toHaveLength(2);
    expect((await db.from('profiles').select('nome').eq('nome', "x' or '1'='1")).data).toEqual([]);
    expect((await db.from('profiles').select('id"; drop table profiles')).error?.message).toMatch(/Identificador SQL inválido/);
  });

  it('filtra arrays e embute a tabela relacionada', async () => {
    const food = await db.from('foods').select('id,name').eq('source', 'global').limit(1).single();
    expect((await db.from('food_favorites').insert({ user_id: ANA, food_id: food.data.id })).error).toBeNull();
    const favorite = await db.from('food_favorites').select('food_id, foods(*)').eq('user_id', ANA).single();
    expect(favorite.data.foods.name).toBe(food.data.name);
    const recipes = await db.from('nutrition_recipes').select('meal_types').contains('meal_types', ['breakfast']);
    expect(recipes.error).toBeNull();
    expect(recipes.data!.every((row) => row.meal_types.includes('breakfast'))).toBe(true);
  });

  it('atualiza só os campos enviados, inclusive para null', async () => {
    const { data } = await db.from('profiles').update({ descricao: 'oi', avatar_url: null, nome: undefined }).eq('id', ANA).select('nome,descricao').single();
    expect(data).toEqual({ nome: 'Ana', descricao: 'oi' });
    expect((await db.from('profiles').select('descricao').eq('id', BIA).single()).data.descricao).not.toBe('oi');
  });

  it('faz upsert pela chave primária e respeita ignoreDuplicates', async () => {
    const photo = (hex: string) => ({ user_id: ANA, content_type: 'image/png', data: `\\x${hex}` });
    await db.from('profile_avatars').upsert(photo('01'));
    await db.from('profile_avatars').upsert(photo('02'));
    await db.from('profile_avatars').upsert(photo('03'), { onConflict: 'user_id', ignoreDuplicates: true });
    expect((await db.from('profile_avatars').select('data').eq('user_id', ANA).maybeSingle()).data).toEqual({ data: '\\x02' });
  });

  it('mantém os códigos de erro que os repositórios tratam', async () => {
    expect((await db.from('profiles').insert({ id: ANA, email: 'c@example.test', password_hash: 'x', nome: 'C' })).error?.code).toBe('23505');
    expect((await db.from('nao_existe').select('id')).error?.code).toBe('42P01');
    expect((await db.from('profiles').select('nao_existe')).error?.code).toBe('42703');
    expect((await db.from('profiles').select('id').single()).error?.code).toBe('PGRST116');
    expect((await db.from('profiles').select('id').eq('nome', 'Zé').maybeSingle())).toMatchObject({ data: null, error: null });
    expect((await db.rpc('nao_existe', {})).error?.code).toBe('PGRST202');
  });

  it('chama funções com retorno json, conjunto, escalar e void', async () => {
    const limit = await db.rpc('consume_auth_rate_limit', {
      p_bucket: 'teste', p_key_hash: 'a'.repeat(64), p_limit: 5, p_window_seconds: 60, p_block_seconds: 60,
    });
    expect(limit.error).toBeNull();
    expect(typeof limit.data).toBe('object');
    expect((await db.rpc('evolyn_xp_level_from_total', { p_total: 0 })).error).toBeNull();
    expect(await db.rpc('disconnect_google_calendar', { p_user_id: ANA })).toMatchObject({ data: null, error: null });
  });
});
