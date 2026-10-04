import express from 'express';
import { once } from 'node:events';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ dispatch: vi.fn() }));
vi.mock('../src/services/reminder-push.js', () => ({ dispatchDuePersonalReminders: mocks.dispatch,
  ReminderPushMisconfiguredError: class extends Error {} }));
const { cronRouter } = await import('../src/routes/cron.js');
describe('safe reminder dispatch diagnostics', () => {
  let server: Server; let base: string;
  beforeAll(async () => { const app = express(); app.use(cronRouter); server = app.listen(0,'127.0.0.1'); await once(server,'listening'); base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/reminder-push`; });
  afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));
  beforeEach(() => { vi.stubEnv('CRON_SECRET','synthetic-cron-secret'); mocks.dispatch.mockReset(); });
  afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });
  it('records execution id, duration and aggregate counts without secrets', async () => {
    const info = vi.spyOn(console,'info').mockImplementation(() => {});
    mocks.dispatch.mockResolvedValue({ scanned: 1, sent: 0, skipped: 1, occurrences: 0 });
    const response = await fetch(base, { headers: { Authorization: 'Bearer synthetic-cron-secret' } });
    expect(response.status).toBe(200);
    expect(JSON.parse(info.mock.calls[0]![0])).toMatchObject({ event: 'reminder_dispatch', dispatchId: response.headers.get('x-evolyn-dispatch-id'), durationMs: expect.any(Number), status: 200, scanned: 1 });
    expect(info.mock.calls[0]![0]).not.toContain('synthetic-cron-secret');
  });
  it('records failures without raw errors and does not dispatch unauthorized calls', async () => {
    const error = vi.spyOn(console,'error').mockImplementation(() => {});
    expect((await fetch(base)).status).toBe(401); expect(mocks.dispatch).not.toHaveBeenCalled();
    mocks.dispatch.mockRejectedValue(new Error('private endpoint and bearer'));
    expect((await fetch(base, { headers: { Authorization: 'Bearer synthetic-cron-secret' } })).status).toBe(500);
    expect(error.mock.calls[0]![0]).toContain('dispatch_failed');
    expect(error.mock.calls[0]![0]).not.toContain('private endpoint');
  });
});
