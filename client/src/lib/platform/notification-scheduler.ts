import {
  buildNativeNotificationSchedules,
  filterRoutineRemindersForDelivery,
  isReminderDue,
  packNativeSchedulesFairly,
  reminderDeepLinkUrl,
  type PersonalizedReminder,
} from '@shared/reminders';
import { buildWebPushNotificationPayload } from '@shared/notification-catalog';
import {
  nativeReminderActionTypeId,
  reminderActionKind,
  resolveReminderActionOccurrenceKey,
} from '@shared/notification-catalog';
import { Capacitor } from '@capacitor/core';
import { getTodaySaoPaulo } from '@shared/utils/timezone';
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

export {
  NOTIFICATION_CLEANUP_TIMEOUT_MS,
  clearDeliveredSystemNotifications,
} from '@/lib/platform/delivered-notifications';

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
    const options = {
      body: payload.body,
      icon: payload.icon,
      badge: payload.badge,
      tag: payload.tag,
      data: payload.data,
      actions: payload.actions,
    } as NotificationOptions;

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
let nativeActionListenerReady = false;

async function ensureNativeReminderActions(LocalNotifications: typeof import('@capacitor/local-notifications').LocalNotifications) {
  await LocalNotifications.registerActionTypes({
    types: [
      { id: 'EVOLYN_ACTIVITY', actions: [{ id: 'complete', title: 'Concluir' }, { id: 'snooze', title: 'Adiar 15 min' }] },
      { id: 'EVOLYN_ROUTINE', actions: [{ id: 'open', title: 'Abrir rotina' }] },
      { id: 'EVOLYN_WATER', actions: [{ id: 'water', title: 'Registrar copo' }, { id: 'snooze', title: 'Adiar 15 min' }] },
      { id: 'EVOLYN_MEAL', actions: [{ id: 'open', title: 'Registrar refeição' }] },
      { id: 'EVOLYN_TRAINING', actions: [{ id: 'open', title: 'Abrir treino' }] },
      { id: 'EVOLYN_NOTICE', actions: [{ id: 'dismiss', title: 'Dispensar aviso' }, { id: 'snooze', title: 'Adiar 15 min' }] },
    ],
  });
  if (nativeActionListenerReady) return;
  nativeActionListenerReady = true;
  await LocalNotifications.addListener('localNotificationActionPerformed', async ({ actionId, notification }) => {
    const extra = notification.extra ?? {};
    const reminderId = typeof extra.reminderId === 'string' ? extra.reminderId : '';
    const baseOccurrenceKey = typeof extra.occurrenceKey === 'string' ? extra.occurrenceKey : '';
    const occurrenceTime = typeof extra.occurrenceTime === 'string' ? extra.occurrenceTime : '';
    const occurrenceKey = resolveReminderActionOccurrenceKey(
      reminderId,
      baseOccurrenceKey,
      extra.recurring === true,
      occurrenceTime,
      getTodaySaoPaulo(),
    );
    if (actionId === 'dismiss') return;
    if (actionId === 'snooze') {
      const snoozeKey = `evolyn:snoozed:${reminderId}:${occurrenceKey}`;
      if (!reminderId || !occurrenceKey || localStorage.getItem(snoozeKey)) return;
      localStorage.setItem(snoozeKey, '1');
      await LocalNotifications.schedule({
        notifications: [{
          id: numericId(reminderId, `${occurrenceKey}:snooze-15`),
          title: notification.title,
          body: notification.body,
          schedule: { at: new Date(Date.now() + 15 * 60_000) },
          actionTypeId: nativeReminderActionTypeId(reminderId),
          extra,
        }],
      });
      return;
    }

    const url = new URL(typeof extra.url === 'string' ? extra.url : '/', window.location.origin);
    if (actionId === 'complete' || actionId === 'water') {
      url.searchParams.set('notification_action', actionId);
      if (reminderId) url.searchParams.set('reminder_id', reminderId);
      if (occurrenceKey) url.searchParams.set('occurrence_key', occurrenceKey);
      if (typeof extra.waterAmountMl === 'number') {
        url.searchParams.set('amount_ml', String(extra.waterAmountMl));
      }
    }
    window.location.assign(url.toString());
  });
}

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

      const enabled = filterRoutineRemindersForDelivery(reminders).filter((item) => item.enabled);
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

function nativeScheduleKey(schedule: unknown): string {
  if (!schedule || typeof schedule !== 'object') return '';
  const value = schedule as { at?: string | Date; on?: Record<string, unknown> };
  if (value.at) return `at:${new Date(value.at).getTime()}`;
  return value.on ? `on:${JSON.stringify(value.on)}` : '';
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
      await ensureNativeReminderActions(LocalNotifications);
      const permission = await LocalNotifications.checkPermissions();
      const pending = await LocalNotifications.getPending();
      const personalized = pending.notifications.filter((item) => item.extra?.reminderId);
      if (options?.optOut || permission.display !== 'granted') {
        if (personalized.length) await LocalNotifications.cancel({ notifications: personalized });
        return;
      }

      await ensureAndroidNotificationChannels();

      const now = Date.now();
      const unlocked = options?.unlockedSoundPacks ?? [];
      const isAndroid = Capacitor.getPlatform() === 'android';
      const isIos = Capacitor.getPlatform() === 'ios';
      const planned = filterRoutineRemindersForDelivery(reminders)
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
                actionTypeId: nativeReminderActionTypeId(reminder.id),
                smallIcon: isAndroid ? 'ic_stat_evolyn' : undefined,
                largeIcon: isAndroid ? resolveNativeLargeIconPath() : undefined,
                extra: {
                  reminderId: reminder.id,
                  icon: reminder.icon,
                  color: reminder.color,
                  sound: resolved,
                  occurrenceKey: descriptor.occurrenceKey,
                  recurring: !descriptor.at,
                  ...(descriptor.on
                    ? { occurrenceTime: `${String(descriptor.on.hour).padStart(2, '0')}:${String(descriptor.on.minute).padStart(2, '0')}` }
                    : {}),
                  actionKind: reminderActionKind(reminder.id),
                  ...(reminder.waterAmountMl ? { waterAmountMl: reminder.waterAmountMl } : {}),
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

      const desiredById = new Map(packed.map((item) => [item.id, item]));
      const currentById = new Map(personalized.map((item) => [item.id, item]));
      const signature = (item: {
        title?: string;
        body?: string;
        schedule?: unknown;
        extra?: Record<string, unknown>;
        sound?: string;
        channelId?: string;
      }) => JSON.stringify({
        title: item.title ?? '',
        body: item.body ?? '',
        schedule: nativeScheduleKey(item.schedule),
        extra: item.extra ?? {},
        sound: item.sound ?? '',
        channelId: item.channelId ?? '',
      });
      const toCancel = personalized.filter((current) => {
        const desired = desiredById.get(current.id);
        return !desired || signature(current) !== signature(desired);
      });
      if (toCancel.length) await LocalNotifications.cancel({ notifications: toCancel });

      const toSchedule = packed.filter((desired) => {
        const current = currentById.get(desired.id);
        return !current || signature(current) !== signature(desired);
      });

      if (toSchedule.length) {
        const result = await LocalNotifications.schedule({ notifications: toSchedule });
        if (result.notifications.length !== toSchedule.length) {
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
