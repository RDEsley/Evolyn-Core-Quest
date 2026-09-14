import { Capacitor } from '@capacitor/core';

type BadgeNavigator = Navigator & {
  clearAppBadge?: () => Promise<void>;
};

/** Soft ceiling so Notification API hangs never block boot or auth housekeeping. */
export const NOTIFICATION_CLEANUP_TIMEOUT_MS = 1000;

function warnNotificationCleanupSkipped(reason: string): void {
  if (import.meta.env.DEV) {
    console.warn(`[boot] notification cleanup skipped: ${reason}`);
  }
}

export async function settleWithTimeout<T>(
  promise: Promise<T>,
  ms: number,
  reason: string,
): Promise<T | undefined> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise.then(
        (value) => value,
        (error: unknown) => {
          const detail = error instanceof Error ? error.message : 'error';
          warnNotificationCleanupSkipped(detail);
          return undefined;
        },
      ),
      new Promise<undefined>((resolve) => {
        timer = setTimeout(() => {
          warnNotificationCleanupSkipped(reason);
          resolve(undefined);
        }, ms);
      }),
    ]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

/**
 * Opening Evolyn acknowledges notifications already delivered by the OS.
 * Pending schedules remain intact; only visible notifications and a stale app
 * badge are cleared.
 *
 * Best effort: rejects and hangs (e.g. getNotifications never settling) resolve
 * via soft timeout and must never block React mount or auth flows.
 */
export async function clearDeliveredSystemNotifications(): Promise<void> {
  await settleWithTimeout(
    (async () => {
      if (Capacitor.isNativePlatform()) {
        const { LocalNotifications } = await import('@capacitor/local-notifications');
        await LocalNotifications.removeAllDeliveredNotifications();
      } else if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
        const registration = await navigator.serviceWorker.getRegistration('/');
        const delivered = await registration?.getNotifications?.();
        delivered?.forEach((notification) => notification.close());
      }
    })(),
    NOTIFICATION_CLEANUP_TIMEOUT_MS,
    'timeout',
  );

  const clearBadge = (navigator as BadgeNavigator).clearAppBadge;
  if (typeof clearBadge === 'function') {
    await settleWithTimeout(clearBadge.call(navigator), NOTIFICATION_CLEANUP_TIMEOUT_MS, 'badge-timeout');
  }
}
