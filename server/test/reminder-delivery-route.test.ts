import express from 'express';
import { once } from 'node:events';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { signToken } from '../src/middleware/auth.js';

const mocks = vi.hoisted(() => ({ rpc: vi.fn(), find: vi.fn() }));
vi.mock('../src/services/auth-token-revocations.js', () => ({ isAuthTokenRevoked: vi.fn().mockResolvedValue(false) }));
vi.mock('../src/db.js', () => ({ getSupabase: () => ({ rpc: mocks.rpc }) }));
vi.mock('../src/domain/User.js', async () => {
  const actual = await vi.importActual<typeof import('../src/domain/User.js')>('../src/domain/User.js');
  return { ...actual, User: { ...actual.User, findById: mocks.find } };
});
const { usersRouter } = await import('../src/routes/users.js');

describe('authenticated personal reminder delivery confirmation', () => {
  const userId = '00000000-0000-4000-8000-000000000001';
  const scheduledAt = '2026-10-01T12:00:00-03:00';
  let server: Server;
  let endpoint: string;

  beforeAll(async () => {
    const app = express();
    app.use(express.json());
    app.use('/api/users', usersRouter);
    server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    endpoint = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/users/me/lembretes/confirmar-entrega`;
  });
  afterAll(async () => {
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  });
  beforeEach(() => {
    mocks.rpc.mockReset().mockResolvedValue({ data: true, error: null });
    mocks.find.mockReset().mockResolvedValue({
      id: userId, passwordHash: 'never-return-this',
      preferencias: { notificacoes_opt_out: false, lembretes_personalizados: [] },
    });
  });

  async function request(body: unknown, token: string | null = signToken(userId)) {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify(body),
    });
    return { status: response.status, body: await response.json() as Record<string, unknown> };
  }

  it.each([null, 'invalid-token'])('requires a valid authenticated token (%s)', async (token) => {
    const response = await request({ reminder_id: 'personal-qa', scheduled_at: scheduledAt }, token);
    expect(response.status).toBe(401);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it.each([
    {},
    { reminder_id: '', scheduled_at: scheduledAt },
    { reminder_id: 'system:training', scheduled_at: scheduledAt },
    { reminder_id: 'personal-qa', scheduled_at: 'invalid-date' },
    { reminder_id: 'personal-qa', scheduled_at: 123 },
    { reminder_id: 123, scheduled_at: scheduledAt },
  ])('rejects malformed or derived reminder confirmations %#', async (body) => {
    expect((await request(body)).status).toBe(400);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it('uses only the authenticated account and server delivery time, returning a sanitized user', async () => {
    const before = Date.now();
    const response = await request({
      reminder_id: 'personal-qa', scheduled_at: scheduledAt,
      user_id: '00000000-0000-4000-8000-000000000002', delivered_at: '1900-01-01T00:00:00.000Z',
      preferencias: { notificacoes_opt_out: true },
    });
    expect(response.status).toBe(200);
    expect(mocks.rpc).toHaveBeenCalledExactlyOnceWith('acknowledge_personal_reminder_delivery', {
      p_user_id: userId, p_reminder_id: 'personal-qa', p_scheduled_at: scheduledAt,
      p_delivered_at: expect.any(String),
    });
    const deliveredAt = new Date(mocks.rpc.mock.calls[0]![1].p_delivered_at).getTime();
    expect(deliveredAt).toBeGreaterThanOrEqual(before);
    expect(deliveredAt).toBeLessThanOrEqual(Date.now());
    expect(mocks.find).toHaveBeenCalledExactlyOnceWith(userId, { lean: true });
    expect(response.body.id).toBe(userId);
    expect(response.body.passwordHash).toBeUndefined();
    expect(response.body.preferencias).toEqual(expect.objectContaining({ notificacoes_opt_out: false }));
  });

  it('propagates RPC failures without returning a success snapshot', async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: { message: 'database unavailable' } });
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
      expect((await request({ reminder_id: 'personal-qa', scheduled_at: scheduledAt })).status).toBe(500);
      expect(mocks.find).not.toHaveBeenCalled();
    } finally {
      consoleError.mockRestore();
    }
  });

  it('returns the current snapshot for an already confirmed or rearmed occurrence', async () => {
    mocks.rpc.mockResolvedValue({ data: false, error: null });
    expect((await request({ reminder_id: 'personal-qa', scheduled_at: scheduledAt })).status).toBe(200);
  });

  it('returns 404 when the authenticated account no longer exists', async () => {
    mocks.find.mockResolvedValue(null);
    expect((await request({ reminder_id: 'personal-qa', scheduled_at: scheduledAt })).status).toBe(404);
  });
});
