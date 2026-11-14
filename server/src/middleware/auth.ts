import type { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { randomUUID } from 'node:crypto';
import { isAuthTokenRevoked } from '../services/auth-token-revocations.js';

function readJwtSecret(): string {
  const configured = process.env.JWT_SECRET?.trim();
  if (configured) return configured;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('JWT_SECRET é obrigatório em produção.');
  }
  return 'evolyn-local-development-only-secret';
}

const JWT_SECRET = readJwtSecret();

export interface AuthRequest extends Request {
  userId?: string;
  authToken?: string;
  tokenExpiresAt?: number;
}

/** Gera token JWT com o ID do usuário no claim `sub`. */
export function signToken(userId: string): string {
  const expiresIn = process.env.JWT_EXPIRES_IN ?? '7d';
  return jwt.sign({ sub: userId, jti: randomUUID() }, JWT_SECRET, { expiresIn, algorithm: 'HS256' } as jwt.SignOptions);
}

/**
 * Token de uso restrito para concluir UM bloco num dia pela notificação (PWA), sem abrir o app.
 * Usa uma chave derivada: nunca serve como token de sessão, e vice-versa.
 */
const ROUTINE_ACTION_SECRET = `${JWT_SECRET}:routine-action-v1`;
const ROUTINE_ACTION_TTL_SECONDS = 36 * 60 * 60;

export interface RoutineActionClaims {
  userId: string;
  blockId: string;
  dayKey: string;
}

export function signRoutineActionToken(claims: RoutineActionClaims): string {
  return jwt.sign(
    { sub: claims.userId, blk: claims.blockId, day: claims.dayKey },
    ROUTINE_ACTION_SECRET,
    { expiresIn: ROUTINE_ACTION_TTL_SECONDS, algorithm: 'HS256' },
  );
}

export function verifyRoutineActionToken(token: string): RoutineActionClaims {
  const payload = jwt.verify(token, ROUTINE_ACTION_SECRET, { algorithms: ['HS256'] });
  if (
    typeof payload === 'string' ||
    typeof payload.sub !== 'string' ||
    typeof payload.blk !== 'string' ||
    typeof payload.day !== 'string'
  ) {
    throw new Error('Invalid action token claims');
  }
  return { userId: payload.sub, blockId: payload.blk, dayKey: payload.day };
}

function verifyToken(token: string): { sub: string; exp: number } {
  const payload = jwt.verify(token, JWT_SECRET, { algorithms: ['HS256'] });
  if (typeof payload === 'string' || typeof payload.sub !== 'string' || !payload.sub.trim()
    || typeof payload.exp !== 'number' || !Number.isFinite(payload.exp)) throw new Error('Invalid token claims');
  return { sub: payload.sub, exp: payload.exp };
}

/** Valida Bearer token e injeta `userId` na requisição. */
export async function requireAuth(req: AuthRequest, res: Response, next: NextFunction): Promise<void> {
  const header = req.headers.authorization;
  const token = header?.startsWith('Bearer ') ? header.slice(7) : null;

  if (!token) {
    res.status(401).json({ error: 'Autenticação necessária.' });
    return;
  }

  let payload: { sub: string; exp: number };
  try { payload = verifyToken(token); } catch {
    res.status(401).json({ error: 'Token inválido ou expirado.' });
    return;
  }
  try {
    if (await isAuthTokenRevoked(token)) {
      res.status(401).json({ error: 'Sessão encerrada. Entre novamente.' });
      return;
    }
  } catch {
    res.status(503).json({ error: 'Não foi possível validar a sessão. Tente novamente.' });
    return;
  }
  req.userId = payload.sub;
  req.authToken = token;
  req.tokenExpiresAt = payload.exp;
  next();
}

/** Injeta userId quando há token válido; segue sem autenticar se ausente/inválido. */
export async function optionalAuth(req: AuthRequest, res: Response, next: NextFunction): Promise<void> {
  const header = req.headers.authorization;
  const token = header?.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) {
    next();
    return;
  }
  let payload: { sub: string; exp: number };
  try { payload = verifyToken(token); } catch {
    next();
    return;
  }
  try {
    if (!(await isAuthTokenRevoked(token))) req.userId = payload.sub;
  } catch {
    res.status(503).json({ error: 'Não foi possível validar a sessão. Tente novamente.' });
    return;
  }
  next();
}
