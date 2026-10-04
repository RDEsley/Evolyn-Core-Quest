import { once } from 'node:events';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ probe: vi.fn() }));
vi.mock('../src/db.js', () => ({ probeDatabase: mocks.probe, connectDB: vi.fn(), getSupabase: vi.fn() }));
const { createApp } = await import('../src/app.js');
describe('health reflects database availability', () => {
  let server: Server;
  let base: string;
  beforeAll(async () => { server = createApp().listen(0, '127.0.0.1'); await once(server, 'listening'); base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`; });
  afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));
  it.each([
    ['connected', 200, 'ok'], ['disconnected', 503, 'degraded'],
  ])('%s returns %s', async (database, status, health) => {
    mocks.probe.mockResolvedValueOnce({ status: database, error: 'secret connection details' });
    const response = await fetch(`${base}/api/health`);
    expect(response.status).toBe(status);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.json()).toEqual({ status: health, database, timestamp: expect.any(String) });
  });
  it('handles unexpected probe failure without leaking details', async () => {
    mocks.probe.mockRejectedValueOnce(new Error('private URL/key'));
    const response = await fetch(`${base}/api/health`);
    expect(response.status).toBe(503);
    expect(await response.text()).not.toMatch(/private|URL|key/);
    expect(response.headers.get('content-security-policy')).toContain("default-src 'none'");
  });
});
