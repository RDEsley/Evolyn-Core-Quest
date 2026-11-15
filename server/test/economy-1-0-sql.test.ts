import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { beforeEach, describe, expect, it } from 'vitest';

const migration = readFileSync(new URL('../../supabase/migrations/20261112150000_economy_1_0.sql', import.meta.url), 'utf8');
const harvestV2 = readFileSync(new URL('../../supabase/migrations/20261115003947_daily_harvest_v2.sql', import.meta.url), 'utf8');
const missionGifts = readFileSync(new URL('../../supabase/migrations/20261115120000_mission_gifts.sql', import.meta.url), 'utf8');
const USER = '00000000-0000-4000-8000-000000000002';

function today(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
}

async function createDb() {
  const db = new PGlite();
  await db.exec(`create role anon; create role authenticated; create role service_role;
    create table public.profiles(id uuid primary key, gamificacao jsonb not null default '{"nivel_xp":0}',
      cosmeticos jsonb not null default '{"moedas":0,"desbloqueados":[]}', inventario jsonb not null default '{"itens":[]}',
      gems integer not null default 0, updated_at timestamptz default now());
    create table public.quest_claims(user_id uuid, quest_id text, period_key text, xp_awarded integer not null default 0,
      claimed_at timestamptz default now(), rewarded_at timestamptz, primary key (user_id, quest_id, period_key));
    insert into public.profiles(id) values ('${USER}');`);
  await db.exec(migration);
  await db.exec(harvestV2);
  await db.exec(missionGifts);
  return db;
}

async function rpc(db: PGlite, sql: string, params: unknown[] = []) {
  const { rows } = await db.query<{ r: Record<string, unknown> }>(`select ${sql} as r`, params);
  return rows[0]!.r;
}

async function wallet(db: PGlite) {
  const { rows } = await db.query<{ leaves: number; gems: number; xp: number; inv: unknown; prot: unknown }>(
    `select (cosmeticos->>'moedas')::int leaves, gems, (gamificacao->>'nivel_xp')::int xp, inventario inv,
      gamificacao->'semanas_protegidas' prot from public.profiles`,
  );
  return rows[0]!;
}

describe('economia 1.0 (SQL)', () => {
  let db: PGlite;
  beforeEach(async () => {
    db = await createDb();
  });

  it('colheita v2: uma por dia (hoje), credita só o que saiu', async () => {
    expect(await rpc(db, `public.claim_daily_harvest_v2($1, 42, 0, false)`, [USER])).toMatchObject({ status: 'claimed' });
    expect(await rpc(db, `public.claim_daily_harvest_v2($1, 0, 5, false)`, [USER])).toMatchObject({ status: 'already_claimed' });
    expect(await wallet(db)).toMatchObject({ leaves: 42, gems: 0 });
    const { rows } = await db.query<{ day_key: string }>(`select day_key::text from public.daily_harvest_claims`);
    expect(rows).toEqual([{ day_key: today() }]);
  });

  it('colheita v2 recusa Folhas e douradas juntas e valores fora da faixa', async () => {
    await expect(rpc(db, `public.claim_daily_harvest_v2($1, 50, 2, false)`, [USER])).rejects.toThrow(/invalid_harvest_amount/);
    await expect(rpc(db, `public.claim_daily_harvest_v2($1, 0, 0, false)`, [USER])).rejects.toThrow(/invalid_harvest_amount/);
    await expect(rpc(db, `public.claim_daily_harvest_v2($1, 201, 0, true)`, [USER])).rejects.toThrow(/invalid_harvest_amount/);
    await expect(rpc(db, `public.claim_daily_harvest_v2($1, 0, 21, true)`, [USER])).rejects.toThrow(/invalid_harvest_amount/);
    expect(await rpc(db, `public.claim_daily_harvest_v2($1, 0, 20, true)`, [USER])).toMatchObject({ status: 'claimed' });
    expect(await wallet(db)).toMatchObject({ leaves: 0, gems: 20 });
  });

  it('presente de missão: uma vez por missão/dia, credita Folhas e bordas', async () => {
    const rewards = JSON.stringify([{ type: 'leaves', leaves: 40 }, { type: 'border', cosmetic_id: 'borda_folha', rarity: 'comum' }, { type: 'leaves', leaves: 60 }]);
    const sql = `public.claim_mission_gift_atomic($1, 'daily_train', 'epico', $2::jsonb, 100, array['borda_folha'])`;
    expect(await rpc(db, sql, [USER, rewards])).toMatchObject({ status: 'claimed' });
    expect(await rpc(db, sql, [USER, rewards])).toMatchObject({ status: 'already_claimed', rewards: JSON.parse(rewards) });
    const { rows } = await db.query<{ leaves: number; owned: string[] }>(
      `select (cosmeticos->>'moedas')::int leaves, array(select jsonb_array_elements_text(cosmeticos->'desbloqueados')) owned from public.profiles`,
    );
    expect(rows[0]).toMatchObject({ leaves: 100, owned: ['borda_folha'] });
  });

  it('presente de missão recusa mais recompensas que o nível permite', async () => {
    const four = JSON.stringify([1, 2, 3, 4].map(() => ({ type: 'leaves', leaves: 30 })));
    await expect(rpc(db, `public.claim_mission_gift_atomic($1, 'daily_any_action', 'comum', $2::jsonb, 120, '{}'::text[])`, [USER, four])).rejects.toThrow(/invalid_mission_gift/);
    await expect(rpc(db, `public.claim_mission_gift_atomic($1, 'x', 'raro', $2::jsonb, 30, '{}'::text[])`, [USER, '[{}]'])).rejects.toThrow(/invalid_mission_gift/);
  });

  it('meta do dia: um presente por meta, XP sem virar Folhas', async () => {
    const reward = { type: 'xp', xp: 35 };
    await rpc(db, `public.claim_daily_goal_atomic($1, $2::date, 'rotina', $3::jsonb, 35, 0, 0, 0, null)`, [USER, today(), JSON.stringify(reward)]);
    expect(await rpc(db, `public.claim_daily_goal_atomic($1, $2::date, 'rotina', '{}'::jsonb, 999, 0, 0, 0, null)`, [USER, today()])).toMatchObject({ status: 'already_claimed', reward });
    expect(await wallet(db)).toMatchObject({ xp: 35, leaves: 0 });
  });

  it('missão: recompensa uma vez por período', async () => {
    expect(await rpc(db, `public.claim_quest_reward_v2($1, 'weekly_secured', 'W2026-11-09', 50, 100, 0)`, [USER])).toMatchObject({ status: 'awarded' });
    expect(await rpc(db, `public.claim_quest_reward_v2($1, 'weekly_secured', 'W2026-11-09', 50, 100, 0)`, [USER])).toMatchObject({ status: 'already_rewarded' });
    expect(await wallet(db)).toMatchObject({ xp: 50, leaves: 100 });
  });

  it('código: válido uma vez por conta, respeita limite e validade', async () => {
    await db.exec(`insert into public.reward_codes(code, leaves, golden, max_uses) values ('bemvindo', 300, 2, 1);
      insert into public.reward_codes(code, leaves, expires_at) values ('velho', 10, now() - interval '1 day');`);
    expect(await rpc(db, `public.redeem_reward_code_atomic($1, ' BemVindo ')`, [USER])).toMatchObject({ status: 'redeemed' });
    expect(await rpc(db, `public.redeem_reward_code_atomic($1, 'bemvindo')`, [USER])).toMatchObject({ status: 'invalid' });
    expect(await rpc(db, `public.redeem_reward_code_atomic($1, 'velho')`, [USER])).toMatchObject({ status: 'invalid' });
    expect(await wallet(db)).toMatchObject({ leaves: 300, gems: 2 });
  });

  it('Folga: só protege se houver para todas as semanas da ponte', async () => {
    await db.exec(`update public.profiles set inventario = '{"itens":[{"item_id":"frozen_streak","quantidade":1}]}'`);
    expect(await rpc(db, `public.apply_weekly_streak_protection_atomic($1, array['2026-11-02','2026-10-26'])`, [USER])).toMatchObject({ status: 'insufficient' });
    expect(await rpc(db, `public.apply_weekly_streak_protection_atomic($1, array['2026-11-02'])`, [USER])).toMatchObject({ status: 'protected', consumed: 1 });
    expect(await rpc(db, `public.apply_weekly_streak_protection_atomic($1, array['2026-11-02'])`, [USER])).toMatchObject({ status: 'none' });
    const state = await wallet(db);
    expect(state.prot).toEqual(['2026-11-02']);
    expect(state.inv).toEqual({ itens: [] });
  });
});
