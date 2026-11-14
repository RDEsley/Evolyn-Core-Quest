import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  ROUTINE_BLOCK_XP,
  ROUTINE_DAILY_XP_CAP,
  ROUTINE_EXTRA_BLOCK_XP,
  ROUTINE_FULL_XP_BLOCKS_PER_DAY,
  ROUTINE_ON_TIME_BONUS_XP,
  ROUTINE_PERFECT_DAY_MIN_TASKS,
  ROUTINE_PERFECT_DAY_XP,
  routineDayXp,
} from '../../shared/economy/xp-rules.js';

const baseMigration = readFileSync(
  new URL('../../supabase/migrations/20261112120000_routine_blocks.sql', import.meta.url),
  'utf8',
);
// Regra atual do XP da rotina (por dia completo).
const migration = readFileSync(
  new URL('../../supabase/migrations/20261113213052_routine_day_xp.sql', import.meta.url),
  'utf8',
);const USER = '00000000-0000-4000-8000-000000000001';

async function createDb() {
  const db = new PGlite();
  await db.exec(`create role anon; create role authenticated; create role service_role;
    create table public.profiles(id uuid primary key, gamificacao jsonb not null default '{"nivel_xp":0}',
      xp_diario jsonb not null default '{}', updated_at timestamptz default now());
    insert into public.profiles(id) values ('${USER}');`);
  await db.exec(baseMigration);
  await db.exec(migration);
  return db;
}

function today(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
}

function addDays(day: string, n: number): string {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n, 12)).toISOString().slice(0, 10);
}

async function addBlock(db: PGlite, kind: 'task' | 'notice' = 'task', day = today()) {
  const id = randomUUID();
  await db.query(
    `insert into public.routine_blocks(id,user_id,title,kind,start_time,weekdays) values ($1,$2,'Bloco',$3,'09:00',$4)`,
    [id, USER, kind, [new Date(`${day}T12:00:00Z`).getUTCDay()]],
  );
  return id;
}

async function complete(db: PGlite, block: string, status = 'done', day = today(), op = randomUUID(), onTime = false) {
  const { rows } = await db.query<{ r: Record<string, unknown> }>(
    `select public.complete_routine_block_atomic($1,$2,$3,$4,$5,now(),$6) as r`,
    [USER, block, op, day, status, onTime],
  );
  return rows[0]!.r as { xp: number; day_complete: boolean; duplicate: boolean; status: string };
}

async function xp(db: PGlite): Promise<number> {
  const { rows } = await db.query<{ x: number }>(`select (gamificacao->>'nivel_xp')::int as x from public.profiles`);
  return rows[0]!.x;
}

// PGlite sobe um Postgres em memória: em paralelo com a suíte inteira passa dos 5 s padrão.
describe('complete_routine_block_atomic', { timeout: 60_000 }, () => {
  let db: PGlite;
  beforeEach(async () => {
    db = await createDb();
  });

  it('usa os mesmos números de shared/economy/xp-rules.ts', () => {
    expect(migration).toContain(`c_block_xp constant integer := ${ROUTINE_BLOCK_XP};`);
    expect(migration).toContain(`c_on_time_xp constant integer := ${ROUTINE_ON_TIME_BONUS_XP};`);
    expect(migration).toContain(`c_full_blocks constant integer := ${ROUTINE_FULL_XP_BLOCKS_PER_DAY};`);
    expect(migration).toContain(`c_extra_xp constant integer := ${ROUTINE_EXTRA_BLOCK_XP};`);
    expect(migration).toContain(`c_daily_cap constant integer := ${ROUTINE_DAILY_XP_CAP};`);
    expect(migration).toContain(`c_perfect_xp constant integer := ${ROUTINE_PERFECT_DAY_XP};`);
    expect(migration).toContain(`c_perfect_min constant integer := ${ROUTINE_PERFECT_DAY_MIN_TASKS};`);
  });

  it('paga o XP quando o dia fica completo e repetir a operação não paga de novo', async () => {
    const block = await addBlock(db);
    const op = randomUUID();
    const first = await complete(db, block, 'done', today(), op, true);
    expect(first.day_complete).toBe(true);
    expect(first.xp).toBe(routineDayXp({ tasks: 1, onTime: 1 }));
    const again = await complete(db, block, 'done', today(), op, true);
    expect(again.duplicate).toBe(true);
    expect(await xp(db)).toBe(ROUTINE_BLOCK_XP + ROUTINE_ON_TIME_BONUS_XP);
  });

  it('não paga nada enquanto faltar tarefa no dia', async () => {
    const blocks = [await addBlock(db), await addBlock(db), await addBlock(db)];
    expect((await complete(db, blocks[0]!)).xp).toBe(0);
    expect((await complete(db, blocks[1]!, 'done', today(), randomUUID(), true)).xp).toBe(0);
    expect(await xp(db)).toBe(0);
    const last = await complete(db, blocks[2]!);
    expect(last.day_complete).toBe(true);
    expect(last.xp).toBe(routineDayXp({ tasks: 3, onTime: 1 }));
    expect(last.xp).toBe(3 * ROUTINE_BLOCK_XP + ROUTINE_ON_TIME_BONUS_XP + ROUTINE_PERFECT_DAY_XP);
  });

  it('desmarcar e marcar de novo não tira nem repete o XP do dia', async () => {
    const blocks = [await addBlock(db), await addBlock(db)];
    await complete(db, blocks[0]!);
    const paid = (await complete(db, blocks[1]!)).xp;
    expect(paid).toBe(routineDayXp({ tasks: 2, onTime: 0 }));
    for (const block of blocks) await complete(db, block, 'undone');
    expect(await xp(db)).toBe(paid);
    for (const block of blocks) expect((await complete(db, block)).xp).toBe(0);
    expect(await xp(db)).toBe(paid);
  });

  it('aviso não conta como tarefa do dia', async () => {
    const notice = await addBlock(db, 'notice');
    expect((await complete(db, notice)).xp).toBe(0);
    const task = await addBlock(db);
    expect((await complete(db, task)).xp).toBe(routineDayXp({ tasks: 1, onTime: 0 }));
  });

  it('depois de 10 tarefas o valor cai e o teto do dia segura', async () => {
    const blocks = [];
    for (let i = 0; i < 40; i += 1) blocks.push(await addBlock(db));
    let total = 0;
    for (const block of blocks) total += (await complete(db, block, 'done', today(), randomUUID(), true)).xp;
    expect(total).toBe(routineDayXp({ tasks: 40, onTime: 40 }));
    expect(total).toBeLessThanOrEqual(ROUTINE_DAILY_XP_CAP);
    expect(await xp(db)).toBe(total);
  });

  it('aceita até 7 dias atrás (sincronização offline) e recusa além disso ou no futuro', async () => {
    const past = addDays(today(), -7);
    const block = await addBlock(db, 'task', past);
    expect((await complete(db, block, 'done', past)).xp).toBe(ROUTINE_BLOCK_XP);
    await expect(complete(db, block, 'done', addDays(today(), -8))).rejects.toThrow(/invalid_routine_day/);
    await expect(complete(db, block, 'done', addDays(today(), 1))).rejects.toThrow(/invalid_routine_day/);
  });
  it('bloco de outra conta não existe para o usuário', async () => {
    await expect(complete(db, randomUUID())).rejects.toThrow(/routine_block_not_found/);
  });
});
