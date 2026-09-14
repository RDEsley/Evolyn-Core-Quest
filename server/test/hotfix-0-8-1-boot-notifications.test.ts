import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const read = (path: string) => readFileSync(resolve(rootDir, path), 'utf8');

vi.mock('@capacitor/core', () => ({
  Capacitor: {
    isNativePlatform: () => false,
    getPlatform: () => 'web',
  },
}));

import {
  NOTIFICATION_CLEANUP_TIMEOUT_MS,
  clearDeliveredSystemNotifications,
} from '../../client/src/lib/platform/delivered-notifications.js';

describe('hotfix 0.8.1 — boot não bloqueia por notificações', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('main monta React sem await de clearDeliveredSystemNotifications', () => {
    const main = read('client/src/main.tsx');
    const mountIdx = main.indexOf('createRoot(root).render');
    const cleanupCallIdx = main.indexOf('void clearDeliveredSystemNotifications()');
    expect(mountIdx).toBeGreaterThan(-1);
    expect(cleanupCallIdx).toBeGreaterThan(mountIdx);
    expect(main).not.toMatch(/await clearDeliveredSystemNotifications\(\)/);
  });

  it('cleanup tem soft timeout documentado', () => {
    expect(NOTIFICATION_CLEANUP_TIMEOUT_MS).toBeGreaterThanOrEqual(800);
    expect(NOTIFICATION_CLEANUP_TIMEOUT_MS).toBeLessThanOrEqual(1500);
    const source = read('client/src/lib/platform/delivered-notifications.ts');
    expect(source).toMatch(/settleWithTimeout/);
    expect(source).toMatch(/\[boot\] notification cleanup skipped/);
  });

  it('resolve quando getNotifications devolve lista', async () => {
    const close = vi.fn();
    vi.stubGlobal('navigator', {
      serviceWorker: {
        getRegistration: async () => ({
          getNotifications: async () => [{ close }],
        }),
      },
    });

    await expect(clearDeliveredSystemNotifications()).resolves.toBeUndefined();
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('resolve quando getNotifications rejeita', async () => {
    vi.stubGlobal('navigator', {
      serviceWorker: {
        getRegistration: async () => ({
          getNotifications: async () => {
            throw new Error('notifications unavailable');
          },
        }),
      },
    });

    await expect(clearDeliveredSystemNotifications()).resolves.toBeUndefined();
  });

  it('resolve dentro do soft timeout quando getNotifications nunca settle', async () => {
    vi.stubGlobal('navigator', {
      serviceWorker: {
        getRegistration: async () => ({
          getNotifications: () => new Promise(() => undefined),
        }),
      },
    });

    const started = Date.now();
    await expect(clearDeliveredSystemNotifications()).resolves.toBeUndefined();
    const elapsed = Date.now() - started;
    expect(elapsed).toBeGreaterThanOrEqual(NOTIFICATION_CLEANUP_TIMEOUT_MS - 50);
    expect(elapsed).toBeLessThan(NOTIFICATION_CLEANUP_TIMEOUT_MS + 750);
  });

  it('AppBootGate não depende de notification cleanup', () => {
    const gate = read('client/src/components/auth/AppBootGate.tsx');
    expect(gate).not.toMatch(/clearDeliveredSystemNotifications|getNotifications/);
    expect(gate).toMatch(/evolyn:app-ready/);
  });
});
