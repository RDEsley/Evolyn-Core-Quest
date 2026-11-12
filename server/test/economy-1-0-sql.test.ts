import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { beforeEach, describe, expect, it } from 'vitest';

const migration = readFileSync(new URL('../../supabase/migrations/20261112150000_economy_1_0.sql', import.meta.url), 'utf8');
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

  it('colheita: uma por dia, credita Folhas e douradas', async () => {
    expect(await rpc(db, `public.claim_daily_harvest_atomic($1, $2::date, 180, 1, false)`, [USER, today()])).toMatchObject({ status: 'claimed' });
    expect(await rpc(db, `public.claim_daily_harvest_atomic($1, $2::date, 250, 0, false)`, [USER, today()])).toMatchObject({ status: 'already_claimed' });
    expect(await wallet(db)).toMatchObject({ leaves: 180, gems: 1 });
  });

  it('colheita recusa valores fora da faixa e dias muito antigos', async () => {
    await expect(rpc(db, `public.claim_daily_harvest_atomic($1, $2::date, 5000, 0, false)`, [USER, today()])).rejects.toThrow(/invalid_harvest_amount/);
    await expect(rpc(db, `public.claim_daily_harvest_atomic($1, ($2::date - 3), 150, 0, false)`, [USER, today()])).rejects.toThrow(/invalid_harvest_day/);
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
