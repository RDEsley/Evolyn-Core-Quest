import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { describe, expect, it, vi } from 'vitest';

const swSource = readFileSync(
  fileURLToPath(new URL('../../client/public/sw.js', import.meta.url)),
  'utf8',
);
const schedulerSource = readFileSync(
  fileURLToPath(
    new URL('../../client/src/lib/platform/notification-scheduler.ts', import.meta.url),
  ),
  'utf8',
);
const deliveredCleanupSource = readFileSync(
  fileURLToPath(
    new URL('../../client/src/lib/platform/delivered-notifications.ts', import.meta.url),
  ),
  'utf8',
);
const permissionSource = readFileSync(
  fileURLToPath(
    new URL('../../client/src/context/NotificationPermissionContext.tsx', import.meta.url),
  ),
  'utf8',
);

describe('installed app notification cleanup', () => {
  function loadPushListener() {
    const listeners = new Map<string, (event: Record<string, unknown>) => void>();
    const showNotification = vi.fn(() => Promise.resolve());
    const context = {
      self: {
        addEventListener: (type: string, listener: (event: Record<string, unknown>) => void) =>
          listeners.set(type, listener),
        registration: { showNotification },
        clients: { matchAll: vi.fn(), openWindow: vi.fn() },
        skipWaiting: vi.fn(),
      },
    };
    vm.runInNewContext(swSource, context);
    return { push: listeners.get('push')!, showNotification };
  }

  it('does not turn an empty or malformed push into a phantom notification', () => {
    const { push, showNotification } = loadPushListener();
    push({ data: null });
    push({ data: { json: () => { throw new Error('invalid'); } } });
    push({ data: { json: () => ({ title: 'Evolyn', body: '' }) } });

    expect(showNotification).not.toHaveBeenCalled();
  });

  it('still delivers a complete reminder payload', async () => {
    const { push, showNotification } = loadPushListener();
    let delivery: Promise<void> | undefined;
    push({
      data: {
        json: () => ({
          title: 'Hora de beber água',
          body: 'Seu lembrete está pronto.',
          tag: 'water',
          data: { url: '/atividades' },
        }),
      },
      waitUntil: (promise: Promise<void>) => { delivery = promise; },
    });
    await delivery;

    expect(showNotification).toHaveBeenCalledWith(
      'Hora de beber água',
      expect.objectContaining({
        body: 'Seu lembrete está pronto.',
        tag: 'water',
        renotify: true,
        data: expect.objectContaining({ source: 'evolyn', url: '/atividades' }),
      }),
    );
  });

  it('alerts again when consecutive occurrences replace the same visible reminder', async () => {
    const { push, showNotification } = loadPushListener();
    for (const occurrenceKey of ['qa:08:00', 'qa:09:30']) {
      let delivery: Promise<void> | undefined;
      push({
        data: { json: () => ({ title: 'Pausa', body: 'Alongue', tag: 'qa', data: { occurrenceKey } }) },
        waitUntil: (promise: Promise<void>) => { delivery = promise; },
      });
      await delivery;
    }
    expect(showNotification).toHaveBeenCalledTimes(2);
    for (const [, options] of showNotification.mock.calls) {
      expect(options).toMatchObject({ tag: 'qa', renotify: true });
    }
  });

  it('clears delivered native/web notifications and stale app badges', () => {
    expect(schedulerSource).toContain("from '@/lib/platform/delivered-notifications'");
    expect(deliveredCleanupSource).toContain('removeAllDeliveredNotifications()');
    expect(deliveredCleanupSource).toContain('registration?.getNotifications?.()');
    expect(deliveredCleanupSource).toContain('notification.close()');
    expect(deliveredCleanupSource).toContain('clearAppBadge');
    expect(deliveredCleanupSource).toContain('settleWithTimeout');
  });

  it('runs cleanup again whenever the installed app becomes active', () => {
    expect(permissionSource).toContain('await clearDeliveredSystemNotifications()');
    expect(permissionSource).toContain("document.visibilityState === 'visible'");
    expect(permissionSource).toContain('if (isActive) void refresh()');
  });
});
