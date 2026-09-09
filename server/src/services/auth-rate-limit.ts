import { createHash } from 'node:crypto';
import type { Request } from 'express';
import { getSupabase } from '../db.js';

interface RateLimitResult {
  allowed: boolean;
  retry_after_seconds: number;
}

export interface AuthRateLimitRule {
  bucket: string;
  limit: number;
  windowSeconds: number;
  blockSeconds: number;
}

function requestAddress(req: Request): string {
  return req.ip || req.socket.remoteAddress || 'unknown';
}

function hashKey(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

export async function consumeAuthRateLimit(
  req: Request,
  rule: AuthRateLimitRule,
  identity?: string,
): Promise<RateLimitResult> {
  const normalizedIdentity = identity?.trim().toLowerCase() || '-';
  const keyHash = hashKey(`${requestAddress(req)}:${normalizedIdentity}`);
  const { data, error } = await getSupabase().rpc('consume_auth_rate_limit', {
    p_bucket: rule.bucket,
    p_key_hash: keyHash,
    p_limit: rule.limit,
    p_window_seconds: rule.windowSeconds,
    p_block_seconds: rule.blockSeconds,
  });
  if (error) throw error;
  const result = data as Partial<RateLimitResult> | null;
  return {
    allowed: result?.allowed === true,
    retry_after_seconds: Math.max(0, Number(result?.retry_after_seconds) || 0),
  };
}
