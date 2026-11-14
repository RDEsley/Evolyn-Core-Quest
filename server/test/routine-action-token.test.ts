import { describe, expect, it, vi } from 'vitest';

vi.mock('../src/services/auth-token-revocations.js', () => ({ isAuthTokenRevoked: vi.fn(async () => false) }));

const { requireAuth, signRoutineActionToken, signToken, verifyRoutineActionToken } = await import('../src/middleware/auth.js');

function runAuth(token: string) {
  const req = { headers: { authorization: `Bearer ${token}` } } as never;
  const res = { statusCode: 200, status(code: number) { this.statusCode = code; return this; }, json() { return this; } };
  const next = vi.fn();
  return requireAuth(req, res as never, next).then(() => ({ status: res.statusCode, next }));
}

describe('routine action token', () => {
  const claims = { userId: 'user-1', blockId: 'block-1', dayKey: '2026-11-14' };

  it('round-trips the block and day it was issued for', () => {
    expect(verifyRoutineActionToken(signRoutineActionToken(claims))).toEqual(claims);
  });

  it('never works as a session token', async () => {
    const { status, next } = await runAuth(signRoutineActionToken(claims));
    expect(status).toBe(401);
    expect(next).not.toHaveBeenCalled();
  });

  it('rejects session tokens on the notification endpoint', () => {
    expect(() => verifyRoutineActionToken(signToken('user-1'))).toThrow();
  });
});
