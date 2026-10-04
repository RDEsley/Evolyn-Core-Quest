import express from 'express';
import jwt from 'jsonwebtoken';
import { once } from 'node:events';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { requireAuth, optionalAuth, signToken, type AuthRequest } from '../src/middleware/auth.js';
import { hashAuthToken } from '../src/services/auth-token-revocations.js';

const mocks = vi.hoisted(() => ({ revoked: new Map<string, unknown>(), fail: false, failWrite: false,
  throttle: vi.fn().mockResolvedValue({ allowed: true, retry_after_seconds: 0 }) }));
vi.mock('../src/db.js', () => ({ getSupabase: () => ({ from: () => {
  let hash = '';
  const query = { select: () => query, eq: (_key: string, value: string) => { hash = value; return query; },
    maybeSingle: async () => ({ data: mocks.revoked.has(hash) ? { token_hash: hash } : null, error: mocks.fail ? new Error('private database error') : null }),
    upsert: async (row: { token_hash: string }) => { if (!mocks.failWrite) mocks.revoked.set(row.token_hash, row); return { error: mocks.failWrite ? new Error('private database error') : null }; },
  }; return query;
} }) }));
vi.mock('../src/services/auth-rate-limit.js', () => ({ consumeAuthRateLimit: mocks.throttle }));
vi.mock('../src/domain/User.js', () => ({ User: { findOne: vi.fn().mockResolvedValue(null), findById: vi.fn().mockResolvedValue({ id: 'synthetic', role: 'user' }) }, sanitizeUser: vi.fn() }));
const { authRouter } = await import('../src/routes/auth.js');
const { adminRouter } = await import('../src/routes/admin.js');

describe('Bearer revocation without changing web/native token transport', () => {
  let server: Server; let base: string;
  const userId = '00000000-0000-4000-8000-000000000001';
  beforeAll(async () => {
    const app = express(); app.use(express.json()); app.use('/auth', authRouter); app.use('/admin', adminRouter);
    app.get('/private', requireAuth, (req: AuthRequest, res) => res.json({ userId: req.userId }));
    app.get('/optional', optionalAuth, (req: AuthRequest, res) => res.json({ userId: req.userId ?? null }));
    server = app.listen(0, '127.0.0.1'); await once(server, 'listening'); base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));
  beforeEach(() => { mocks.revoked.clear(); mocks.fail = false; mocks.failWrite = false; mocks.throttle.mockReset().mockResolvedValue({ allowed: true, retry_after_seconds: 0 }); });
  const request = (path: string, token: string, method = 'GET') => fetch(base + path, { method, headers: { Authorization: `Bearer ${token}` } });
  it('revokes copied token after logout and preserves another device session', async () => {
    const token = signToken(userId), otherDevice = signToken(userId);
    expect(otherDevice).not.toBe(token);
    expect((await request('/private', token)).status).toBe(200);
    expect((await request('/auth/logout', token, 'POST')).status).toBe(200);
    expect((await request('/private', token)).status).toBe(401);
    expect((await request('/private', otherDevice)).status).toBe(200);
    expect(await (await request('/optional', token)).json()).toEqual({ userId: null });
    expect(mocks.revoked.has(hashAuthToken(token))).toBe(true);
    expect(JSON.stringify([...mocks.revoked.values()])).not.toContain(token);
  });
  it('also revokes legacy tokens without jti and rejects expired/invalid claims', async () => {
    const secret = process.env.JWT_SECRET?.trim() || 'evolyn-local-development-only-secret';
    const legacy = jwt.sign({ sub: userId }, secret, { expiresIn: '7d' });
    expect((await request('/auth/logout', legacy, 'POST')).status).toBe(200);
    expect((await request('/private', legacy)).status).toBe(401);
    for (const token of [jwt.sign({ sub: userId }, secret, { expiresIn: -1 }), jwt.sign({}, secret, { expiresIn: '7d' }), jwt.sign({ sub: userId }, secret)]) {
      expect((await request('/private', token)).status).toBe(401);
    }
  });
  it('fails closed on lookup or write failure without claiming successful logout', async () => {
    mocks.fail = true;
    const response = await request('/auth/logout', signToken(userId), 'POST');
    expect(response.status).toBe(503);
    expect(await response.text()).not.toContain('private database');
    expect(mocks.revoked.size).toBe(0);
  });
  it('retains login and password recovery throttling', async () => {
    mocks.throttle.mockResolvedValue({ allowed: false, retry_after_seconds: 60 });
    for (const path of ['/auth/login', '/auth/forgot-password']) {
      const response = await fetch(base + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'synthetic@example.invalid', password: 'anything' }) });
      expect(response.status).toBe(429); expect(response.headers.get('retry-after')).toBe('60');
    }
    expect(mocks.throttle).toHaveBeenCalledTimes(4);
  });
  it('does not report logout success on write failure and lets the user retry', async () => {
    const token = signToken(userId); mocks.failWrite = true;
    expect((await request('/auth/logout', token, 'POST')).status).toBe(503);
    expect((await request('/private', token)).status).toBe(200);
    mocks.failWrite = false;
    expect((await request('/auth/logout', token, 'POST')).status).toBe(200);
    expect((await request('/private', token)).status).toBe(401);
  });
  it('does not turn a valid member session into admin authorization', async () => {
    expect((await request('/admin/overview', signToken(userId))).status).toBe(403);
    expect((await request('/admin/test-code', signToken(userId), 'POST')).status).toBe(403);
  });
});
