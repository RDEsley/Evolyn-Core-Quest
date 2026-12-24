import { createHash } from 'node:crypto';
import { getDb } from '../db.js';

export function hashAuthToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

/** PK lookup only. No positive cache: a logout must revoke across server instances immediately. */
export async function isAuthTokenRevoked(token: string): Promise<boolean> {
  const { data, error } = await getDb().from('auth_token_revocations')
    .select('token_hash').eq('token_hash', hashAuthToken(token)).maybeSingle();
  if (error) throw error;
  return data != null;
}

export async function revokeAuthToken(token: string, expiresAt: number): Promise<void> {
  const { error } = await getDb().from('auth_token_revocations').upsert({
    token_hash: hashAuthToken(token), expires_at: new Date(expiresAt * 1000).toISOString(),
  }, { onConflict: 'token_hash', ignoreDuplicates: true });
  if (error) throw error;
}

/** Tokens já vencidos não precisam continuar na lista de revogados. */
export async function pruneExpiredAuthRevocations(now: Date): Promise<void> {
  const { error } = await getDb().from('auth_token_revocations').delete().lt('expires_at', now.toISOString());
  if (error) throw error;
}
