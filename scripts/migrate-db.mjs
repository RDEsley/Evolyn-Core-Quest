/** Aplica as migrations de db/migrations que ainda faltam no banco de DATABASE_URL. */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import 'dotenv/config';
import pg from 'pg';

const directory = join(import.meta.dirname, '..', 'db', 'migrations');
const connectionString = process.env.DATABASE_URL?.trim();
if (!connectionString) {
  console.error('Defina DATABASE_URL.');
  process.exit(1);
}

const client = new pg.Client({ connectionString });
await client.connect();
try {
  await client.query('create schema if not exists migrations');
  await client.query('create table if not exists migrations.applied (name text primary key, applied_at timestamptz not null default now())');
  const { rows } = await client.query('select name from migrations.applied');
  const applied = new Set(rows.map((row) => row.name));
  const pending = readdirSync(directory).filter((name) => name.endsWith('.sql') && !applied.has(name)).sort();
  for (const name of pending) {
    await client.query('begin');
    try {
      await client.query(readFileSync(join(directory, name), 'utf8'));
      await client.query('insert into migrations.applied (name) values ($1)', [name]);
      await client.query('commit');
    } catch (error) {
      await client.query('rollback');
      throw error;
    }
    console.log(`Aplicada: ${name}`);
  }
  console.log(pending.length ? `${pending.length} migration(s) aplicada(s).` : 'Banco já está atualizado.');
} finally {
  await client.end();
}
