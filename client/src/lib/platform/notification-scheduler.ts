import {
  buildNativeNotificationSchedules,
  isReminderDue,
  packNativeSchedulesFairly,
  reminderDeepLinkUrl,
  type PersonalizedReminder,
} from '@shared/reminders';
import { buildWebPushNotificationPayload } from '@shared/notification-catalog';
import { Capacitor } from '@capacitor/core';
import { ensureWebPushSubscription } from '@/lib/platform/web-push';
import {
  androidChannelIdForSound,
  ensureAndroidNotificationChannels,
  getDefaultChannelId,
  openAndroidAppNotificationSettings,
  openAndroidChannelSettings,
  resolveNativeLargeIconPath,
} from '@/lib/notification-native';
import {
  reminderSoundIosFile,
  resolveReminderSoundForOccurrence,
} from '@shared/reminder-sounds';
import { playReminderCue } from '@/lib/sounds';

export type NotificationPermissionState = 'prompt' | 'granted' | 'denied' | 'unsupported';

export interface NotificationSyncOptions {
  optOut?: boolean;
  unlockedSoundPacks?: string[];
}

export interface NotificationScheduler {
  permissionState(): Promise<NotificationPermissionState>;
  requestPermission(): Promise<NotificationPermissionState>;
  sync(reminders: PersonalizedReminder[], options?: NotificationSyncOptions): Promise<void>;
  cancel(id: string): Promise<void>;
  openSystemSettings?: () => Promise<boolean>;
}

type BadgeNavigator = Navigator & {
  clearAppBadge?: () => Promise<void>;
};

/**
 * Opening Evolyn acknowledges notifications already delivered by the OS.
 * Pending schedules remain intact; only visible notifications and a stale app
 * badge are cleared.
 */
export async function clearDeliveredSystemNotifications(): Promise<void> {
  try {
    if (Capacitor.isNativePlatform()) {
      const { LocalNotifications } = await import('@capacitor/local-notifications');
      await LocalNotifications.removeAllDeliveredNotifications();
    } else if ('serviceWorker' in navigator) {
      const registration = await navigator.serviceWorker.getRegistration('/');
      const delivered = await registration?.getNotifications();
      delivered?.forEach((notification) => notification.close());
    }
  } catch {
    // Best effort: notification cleanup must never block app startup.
  }

  try {
    await (navigator as BadgeNavigator).clearAppBadge?.();
  } catch {
    // Some installed browsers expose the API but reject it outside their PWA shell.
  }
}

function webPermissionState(): NotificationPermissionState {
  if (!('Notification' in window)) return 'unsupported';
  return Notification.permission === 'default' ? 'prompt' : Notification.permission;
}

async function deliverFocusedWebReminders(reminders: PersonalizedReminder[]): Promise<void> {
  if (webPermissionState() !== 'granted') return;
  const now = new Date();
  for (const reminder of reminders) {
    if (!isReminderDue(reminder, now)) continue;
    const minuteKey = now.toISOString().slice(0, 16);
    const deliveryKey = `evolyn:notification:${reminder.id}:${minuteKey}`;
    if (localStorage.getItem(deliveryKey)) continue;

    const occurrenceKey = `${reminder.id}:focused:${minuteKey}`;
    const payload = buildWebPushNotificationPayload(reminder, occurrenceKey);
    const registration = await navigator.serviceWorker?.getRegistration('/');
    const options: NotificationOptions = {
      body: payload.body,
      icon: payload.icon,
      badge: payload.badge,
      tag: payload.tag,
    };

    if (registration) {
      await registration.showNotification(payload.title, options);
    } else {
      new Notification(payload.title, options);
    }
    // App está em foco: reforça com o SFX do pack (respeita notification_volume).
    const resolved = resolveReminderSoundForOccurrence(
      reminder.sound ?? 'app_default',
      reminder.id,
      occurrenceKey,
      [],
    );
    if (resolved !== 'silent') {
      playReminderCue(resolved.startsWith('som_') ? resolved : undefined);
    }
    localStorage.setItem(deliveryKey, '1');
  }
}

/** Serializa syncs sobrepostos — latest wins. */
function createSyncQueue() {
  let chain: Promise<void> = Promise.resolve();
  let generation = 0;
  return (run: (token: number) => Promise<void>) => {
    const token = ++generation;
    chain = chain
      .catch(() => undefined)
      .then(async () => {
        if (token !== generation) return;
        await run(token);
      });
    return chain;
  };
}

const enqueueNativeSync = createSyncQueue();
const enqueueWebSync = createSyncQueue();

let foregroundSoundHooked = false;

/**
 * Quando o app está em foreground, o OS pode silenciar/atenuar o canal.
 * Tocamos o SFX do Evolyn (notification_volume) para manter feedback audível.
 *
 * Android: volume do canal OS NÃO é controlável em runtime após o usuário
 * personalizar o canal nas configurações do sistema.
 */
async function ensureNativeForegroundSoundHook(): Promise<void> {
  if (!Capacitor.isNativePlatform() || foregroundSoundHooked) return;
  foregroundSoundHooked = true;
  try {
    const { LocalNotifications } = await import('@capacitor/local-notifications');
    await LocalNotifications.addListener('localNotificationReceived', (notification) => {
      const sound = notification.extra?.sound;
      if (typeof sound !== 'string' || sound === 'silent') return;
      playReminderCue(sound.startsWith('som_') ? sound : undefined);
    });
  } catch {
    foregroundSoundHooked = false;
  }
}

const webNotificationScheduler: NotificationScheduler = {
  async permissionState() {
    return webPermissionState();
  },
  async requestPermission() {
    if (!('Notification' in window)) return 'unsupported';
    const result = await Notification.requestPermission();
    return result === 'default' ? 'prompt' : result;
  },
  async sync(reminders, options) {
    await enqueueWebSync(async () => {
      if (options?.optOut) return;
      if (webPermissionState() !== 'granted') return;

      const enabled = reminders.filter((item) => item.enabled);
      const subscribed = await ensureWebPushSubscription().catch(() => false);
      if (!subscribed) {
        await deliverFocusedWebReminders(enabled);
      }
    });
  },
  async cancel(id) {
    for (let index = localStorage.length - 1; index >= 0; index -= 1) {
      const key = localStorage.key(index);
      if (key?.startsWith(`evolyn:notification:${id}:`)) localStorage.removeItem(key);
    }
  },
};

function numericId(value: string, occurrence: string): number {
  let hash = 0;
  for (const character of `${value}:${occurrence}`)
    hash = (hash * 31 + character.charCodeAt(0)) >>> 0;
  return Math.max(1, hash % 2_000_000_000);
}

const nativeNotificationScheduler: NotificationScheduler = {
  async permissionState() {
    const { LocalNotifications } = await import('@capacitor/local-notifications');
    const result = await LocalNotifications.checkPermissions();
    return result.display === 'prompt-with-rationale' || result.display === 'prompt'
      ? 'prompt'
      : result.display;
  },
  async requestPermission() {
    const { LocalNotifications } = await import('@capacitor/local-notifications');
    const result = await LocalNotifications.requestPermissions();
    return result.display === 'granted' ? 'granted' : result.display === 'denied' ? 'denied' : 'prompt';
  },
  async sync(reminders, options) {
    await enqueueNativeSync(async () => {
      const { LocalNotifications } = await import('@capacitor/local-notifications');
      await ensureNativeForegroundSoundHook();
      const permission = await LocalNotifications.checkPermissions();
      const pending = await LocalNotifications.getPending();
      const personalized = pending.notifications.filter((item) => item.extra?.reminderId);
      if (personalized.length) await LocalNotifications.cancel({ notifications: personalized });

      if (options?.optOut || permission.display !== 'granted') return;

      await ensureAndroidNotificationChannels();

      const now = Date.now();
      const unlocked = options?.unlockedSoundPacks ?? [];
      const isAndroid = Capacitor.getPlatform() === 'android';
      const isIos = Capacitor.getPlatform() === 'ios';
      const planned = reminders
        .filter((item) => item.enabled)
        .flatMap((reminder) =>
          buildNativeNotificationSchedules(reminder)
            .filter((descriptor) => !descriptor.at || new Date(descriptor.at).getTime() > now)
            .map((descriptor) => {
              const resolved = resolveReminderSoundForOccurrence(
                reminder.sound ?? 'app_default',
                reminder.id,
                descriptor.occurrenceKey,
                unlocked,
              );
              return {
                reminderId: reminder.id,
                id: numericId(reminder.id, descriptor.occurrenceKey),
                title: reminder.title,
                body: reminder.message,
                schedule: descriptor.at
                  ? { at: new Date(descriptor.at) }
                  : {
                      on: descriptor.on as {
                        weekday?: 1 | 2 | 3 | 4 | 5 | 6 | 7;
                        hour: number;
                        minute: number;
                      },
                    },
                channelId: isAndroid ? androidChannelIdForSound(resolved) : undefined,
                sound: isIos ? reminderSoundIosFile(resolved) : undefined,
                smallIcon: isAndroid ? 'ic_stat_evolyn' : undefined,
                largeIcon: isAndroid ? resolveNativeLargeIconPath() : undefined,
                extra: {
                  reminderId: reminder.id,
                  icon: reminder.icon,
                  color: reminder.color,
                  sound: resolved,
                  ...(reminderDeepLinkUrl(reminder.id)
                    ? { url: reminderDeepLinkUrl(reminder.id) }
                    : {}),
                },
              };
            }),
        );

      const packed = packNativeSchedulesFairly(planned).map((item) => {
        const notification = { ...item };
        delete (notification as { reminderId?: string }).reminderId;
        return notification;
      });

      if (packed.length) {
        const result = await LocalNotifications.schedule({ notifications: packed });
        if (result.notifications.length !== packed.length) {
          throw new Error('Nem todas as notificações nativas foram agendadas.');
        }
      }
    });
  },
  async cancel(id) {
    const { LocalNotifications } = await import('@capacitor/local-notifications');
    const pending = await LocalNotifications.getPending();
    const notifications = pending.notifications.filter((item) => item.extra?.reminderId === id);
    if (notifications.length) await LocalNotifications.cancel({ notifications });
  },
  async openSystemSettings() {
    const platform = Capacitor.getPlatform();
    if (platform === 'android') {
      const openedApp = await openAndroidAppNotificationSettings();
      if (openedApp) return true;
      return openAndroidChannelSettings(getDefaultChannelId());
    }
    if (platform === 'ios') {
      try {
        window.location.href = 'app-settings:';
        return true;
      } catch {
        return false;
      }
    }
    return false;
  },
};

export const notificationScheduler: NotificationScheduler = Capacitor.isNativePlatform()
  ? nativeNotificationScheduler
  : webNotificationScheduler;
