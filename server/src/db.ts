import { attachDatabasePool } from '@vercel/functions';
import { Pool } from 'pg';
import { createDbClient, toDbError, type DbClient } from './db/query-client.js';

let cached: { url: string; client: DbClient } | null = null;

/** `NEON_DATABASE_URL` é a variável criada pela integração Neon ↔ Vercel; `DATABASE_URL` é a do ambiente local. */
export function readDatabaseUrl(): string {
  return process.env.DATABASE_URL?.trim() || process.env.NEON_DATABASE_URL?.trim() || '';
}

export function getDb(): DbClient {
  const url = readDatabaseUrl();
  if (!url) throw new Error('Defina DATABASE_URL nas variáveis de ambiente.');
  if (cached?.url === url) return cached.client;

  // A conexão com o Neon passa pelo pooler dele; poucas conexões por instância bastam.
  const pool = new Pool({ connectionString: url, max: 5, idleTimeoutMillis: 5_000, connectionTimeoutMillis: 10_000 });
  pool.on('error', (error) => console.error('Conexão ociosa com o banco caiu:', error.message));
  attachDatabasePool(pool);
  cached = { url, client: createDbClient(pool) };
  return cached.client;
}

export async function probeDatabase(): Promise<{
  status: 'connected' | 'disconnected';
  error?: string;
}> {
  try {
    const { error } = await getDb().from('profiles').select('id').limit(1);
    if (error) return { status: 'disconnected', error: error.message };
    return { status: 'connected' };
  } catch (error) {
    return { status: 'disconnected', error: toDbError(error).message };
  }
}

export async function connectDB(): Promise<DbClient> {
  return getDb();
}
