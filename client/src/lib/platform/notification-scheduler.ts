import {
  buildNativeNotificationSchedules,
  buildReminderOccurrenceKey,
  filterRoutineRemindersForDelivery,
  formatReminderMinuteKey,
  getReminderClockParts,
  isPersonalReminderId,
  isReminderDue,
  packNativeSchedulesFairly,
  PERSONAL_NOTIFICATION_MAX_REQUESTS,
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
  isReminderSoundId,
  reminderSoundIosFile,
  resolveReminderSoundForOccurrence,
} from '@shared/reminder-sounds';
import { playReminderCue } from '@/lib/sounds';

export type NotificationPermissionState = 'prompt' | 'granted' | 'denied' | 'unsupported';
export const PERSONAL_REMINDER_DELIVERED_EVENT = 'evolyn:personal-reminder-delivered';

export {
  NOTIFICATION_CLEANUP_TIMEOUT_MS,
  clearDeliveredSystemNotifications,
} from '@/lib/platform/delivered-notifications';

export interface NotificationSyncOptions {
  optOut?: boolean;
  unlockedSoundPacks?: string[];
  /** An incomplete derived snapshot must not cancel schedules owned by those sources. */
  scope?: 'personal' | 'complete';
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

function acknowledgeNativeReminderDelivery(extra: Record<string, unknown>, at?: Date | string) {
  if (extra.recurring !== false || typeof extra.reminderId !== 'string') return;
  const legacyAt = at ? new Date(at) : null;
  const scheduledAt = typeof extra.scheduledAt === 'string'
    ? extra.scheduledAt
    : legacyAt && Number.isFinite(legacyAt.getTime()) ? legacyAt.toISOString() : null;
  if (!scheduledAt) return;
  window.dispatchEvent(new CustomEvent(PERSONAL_REMINDER_DELIVERED_EVENT, {
    detail: { reminderId: extra.reminderId, scheduledAt },
  }));
}

async function deliverFocusedWebReminders(
  reminders: PersonalizedReminder[],
  options: NotificationSyncOptions | undefined,
  isCurrent: () => boolean,
): Promise<void> {
  if (document.hidden || webPermissionState() !== 'granted' || !isCurrent()) return;
  const now = new Date();
  for (const reminder of reminders) {
    if (!isCurrent()) return;
    if (!isReminderDue(reminder, now)) continue;
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    const minuteKey = formatReminderMinuteKey(getReminderClockParts(now, timeZone));
    const deliveryKey = `evolyn:notification:${reminder.id}:${minuteKey}`;
    if (localStorage.getItem(deliveryKey)) continue;

    const occurrenceKey = buildReminderOccurrenceKey(reminder, minuteKey);
    const payload = buildWebPushNotificationPayload(reminder, occurrenceKey);
    const registration = await navigator.serviceWorker?.getRegistration('/');
    const notificationOptions = {
      body: payload.body,
      icon: payload.icon,
      badge: payload.badge,
      tag: payload.tag,
      renotify: true,
      data: payload.data,
      actions: payload.actions,
    } as NotificationOptions;

    if (!isCurrent() || document.hidden) return;
    if (registration) {
      await registration.showNotification(payload.title, notificationOptions);
    } else {
      new Notification(payload.title, notificationOptions);
    }
    // App está em foco: reforça com o SFX do pack (respeita notification_volume).
    const resolved = resolveReminderSoundForOccurrence(
      reminder.sound ?? 'app_default',
      reminder.id,
      occurrenceKey,
      options?.unlockedSoundPacks ?? [],
    );
    if (resolved !== 'silent') {
      playReminderCue(resolved.startsWith('som_') ? resolved : undefined);
    }
    localStorage.setItem(deliveryKey, '1');
    if (isCurrent() && reminder.schedule.kind === 'once') {
      window.dispatchEvent(new CustomEvent(PERSONAL_REMINDER_DELIVERED_EVENT, {
        detail: { reminderId: reminder.id, scheduledAt: reminder.schedule.at },
      }));
    }
  }
}

/** Serializa syncs sobrepostos — latest wins. */
function createSyncQueue() {
  let chain: Promise<void> = Promise.resolve();
  let generation = 0;
  return (run: (isCurrent: () => boolean) => Promise<void>) => {
    const token = ++generation;
    chain = chain
      .catch(() => undefined)
      .then(async () => {
        if (token !== generation) return;
        await run(() => token === generation);
      });
    return chain;
  };
}

const enqueueNativeSync = createSyncQueue();
const enqueueWebSync = createSyncQueue();
let focusedWebTimer: number | undefined;
let webRemindersSnapshot: PersonalizedReminder[] = [];

function stopFocusedWebFallback() {
  if (focusedWebTimer !== undefined) window.clearInterval(focusedWebTimer);
  focusedWebTimer = undefined;
}

function startFocusedWebFallback(reminders: PersonalizedReminder[], options?: NotificationSyncOptions) {
  if (reminders.length === 0) return;
  focusedWebTimer = window.setInterval(() => {
    void enqueueWebSync((isCurrent) => deliverFocusedWebReminders(reminders, options, isCurrent))
      .catch((error) => console.error('Falha ao entregar lembrete com o app aberto:', error));
  }, 15_000);
}

let foregroundSoundHooked = false;
let nativeActionListenerReady = false;
let nativeReminderSnapshot = new Map<string, PersonalizedReminder>();

function reminderSnoozeSignature(reminder: PersonalizedReminder): string {
  return JSON.stringify({
    title: reminder.title,
    message: reminder.message,
    icon: reminder.icon,
    color: reminder.color,
    sound: reminder.sound,
    schedule: reminder.schedule.kind === 'once'
      ? { kind: 'once', at: new Date(reminder.schedule.at).getTime() }
      : reminder.schedule,
    waterAmountMl: reminder.waterAmountMl,
  });
}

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
    if (actionId === 'snooze') {
      const originalAt = extra.scheduledAt ?? notification.schedule?.at;
      const snoozeOccurrence = extra.recurring === false && originalAt
        ? `${occurrenceKey}:${new Date(originalAt).getTime()}`
        : occurrenceKey;
      const snoozeKey = `evolyn:snoozed:${reminderId}:${snoozeOccurrence}`;
      if (!reminderId || !occurrenceKey || localStorage.getItem(snoozeKey)) return;
      const source = nativeReminderSnapshot.get(reminderId);
      const sourceSignature = typeof extra.sourceSignature === 'string'
        ? extra.sourceSignature
        : source ? reminderSnoozeSignature(source) : undefined;
      const sound = isReminderSoundId(extra.sound) ? extra.sound : null;
      await LocalNotifications.schedule({
        notifications: [{
          id: numericId(reminderId, `${occurrenceKey}:snooze-15`),
          title: notification.title,
          body: notification.body,
          schedule: {
            at: new Date(Date.now() + 15 * 60_000),
            ...(Capacitor.getPlatform() === 'android' ? { allowWhileIdle: true } : {}),
          },
          actionTypeId: nativeReminderActionTypeId(reminderId),
          channelId: sound && Capacitor.getPlatform() === 'android'
            ? androidChannelIdForSound(sound) : notification.channelId,
          sound: sound && Capacitor.getPlatform() === 'ios'
            ? reminderSoundIosFile(sound) : notification.sound,
          extra: { ...extra, snoozed: true, sourceSignature },
        }],
      });
      localStorage.setItem(snoozeKey, '1');
      acknowledgeNativeReminderDelivery(extra, notification.schedule?.at);
      return;
    }
    acknowledgeNativeReminderDelivery(extra, notification.schedule?.at);
    if (actionId === 'dismiss') return;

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
  nativeActionListenerReady = true;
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
      acknowledgeNativeReminderDelivery(notification.extra ?? {}, notification.schedule?.at);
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
    stopFocusedWebFallback();
    webRemindersSnapshot = options?.optOut ? [] : options?.scope === 'personal'
      ? [...webRemindersSnapshot.filter((item) => !isPersonalReminderId(item.id)), ...reminders]
      : reminders;
    const snapshot = webRemindersSnapshot;
    await enqueueWebSync(async (isCurrent) => {
      if (options?.optOut) return;
      if (webPermissionState() !== 'granted') return;

      const enabled = filterRoutineRemindersForDelivery(snapshot).filter((item) => item.enabled);
      const subscribed = await ensureWebPushSubscription().catch(() => false);
      if (!isCurrent()) return;
      if (!subscribed) {
        startFocusedWebFallback(enabled, options);
        await deliverFocusedWebReminders(enabled, options, isCurrent);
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

/** Android 12+: o usuário autorizou alarmes exatos para o Evolyn? */
export async function canScheduleExactAlarms(): Promise<boolean> {
  if (Capacitor.getPlatform() !== 'android') return true;
  try {
    const { LocalNotifications } = await import('@capacitor/local-notifications');
    return (await LocalNotifications.checkExactNotificationSetting()).exact_alarm === 'granted';
  } catch {
    return false;
  }
}

/** Abre a tela do sistema para autorizar alarmes exatos (Android). */
export async function requestExactAlarms(): Promise<boolean> {
  if (Capacitor.getPlatform() !== 'android') return true;
  try {
    const { LocalNotifications } = await import('@capacitor/local-notifications');
    return (await LocalNotifications.changeExactNotificationSetting()).exact_alarm === 'granted';
  } catch {
    return false;
  }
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
      nativeReminderSnapshot = options?.optOut ? new Map() : new Map([
        ...(options?.scope === 'personal'
          ? [...nativeReminderSnapshot].filter(([id]) => !isPersonalReminderId(id))
          : []),
        ...reminders.map((reminder) => [reminder.id, reminder] as const),
      ]);
      const { LocalNotifications } = await import('@capacitor/local-notifications');
      await ensureNativeForegroundSoundHook();
      await ensureNativeReminderActions(LocalNotifications);
      const permission = await LocalNotifications.checkPermissions();
      const pending = await LocalNotifications.getPending();
      const managed = pending.notifications.filter((item) => item.extra?.reminderId);
      if (options?.optOut || permission.display !== 'granted') {
        if (managed.length) await LocalNotifications.cancel({ notifications: managed });
        return;
      }
      const preserved = managed.filter((item) => {
        const reminderId = String(item.extra?.reminderId);
        if (options?.scope === 'personal' && !isPersonalReminderId(reminderId)) return true;
        if (item.extra?.snoozed !== true) return false;
        const source = nativeReminderSnapshot.get(reminderId);
        return Boolean(source
          && (source.enabled || source.schedule.kind === 'once')
          && item.extra.sourceSignature === reminderSnoozeSignature(source));
      });
      const personalized = managed.filter((item) => !preserved.includes(item));

      await ensureAndroidNotificationChannels();

      const now = Date.now();
      const unlocked = options?.unlockedSoundPacks ?? [];
      const isAndroid = Capacitor.getPlatform() === 'android';
      // Alarme exato só quando o usuário já autorizou: senão o plugin abriria os ajustes sozinho.
      const exactAllowed = isAndroid && (await canScheduleExactAlarms());
      const isIos = Capacitor.getPlatform() === 'ios';
      const planned = filterRoutineRemindersForDelivery(reminders)
        .filter((item) => item.enabled)
        .flatMap((reminder) =>
          buildNativeNotificationSchedules(reminder)
            .filter((descriptor) => (
              !descriptor.at || new Date(descriptor.at).getTime() > now
              || personalized.some((item) => item.id === numericId(reminder.id, descriptor.occurrenceKey))
            ))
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
                isExactNotification: exactAllowed,
                schedule: descriptor.at
                  ? { at: new Date(descriptor.at), ...(isAndroid ? { allowWhileIdle: true } : {}) }
                  : {
                      ...(isAndroid ? { allowWhileIdle: true } : {}),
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
                  ...(isAndroid ? { allowWhileIdle: true } : {}),
                  icon: reminder.icon,
                  color: reminder.color,
                  sound: resolved,
                  occurrenceKey: descriptor.occurrenceKey,
                  recurring: !descriptor.at,
                  sourceSignature: reminderSnoozeSignature(reminder),
                  ...(descriptor.at ? { scheduledAt: descriptor.at } : {}),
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

      const scheduleLimit = Math.max(0, PERSONAL_NOTIFICATION_MAX_REQUESTS - preserved.length);
      const packed = packNativeSchedulesFairly(planned, scheduleLimit).map((item) => {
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
      }) => {
        const extra = { ...item.extra };
        // Older pending alarms lack this acknowledgement field; their schedule is already compared.
        delete extra.scheduledAt;
        delete extra.sourceSignature;
        return JSON.stringify({
          title: item.title ?? '',
          body: item.body ?? '',
          schedule: nativeScheduleKey(item.schedule),
          // Android getPending() omits this schedule flag; retain it in extra for stable comparisons.
          allowWhileIdle: isAndroid && (item.extra?.allowWhileIdle === true
            || (item.schedule as { allowWhileIdle?: boolean } | undefined)?.allowWhileIdle === true),
          extra,
          // Pending APIs omit channelId/sound on some platforms; extra keeps the resolved sound.
          sound: item.extra?.sound ?? item.sound ?? '',
        });
      };
      const toCancel = personalized.filter((current) => {
        const desired = desiredById.get(current.id);
        return !desired || signature(current) !== signature(desired);
      });
      if (toCancel.length) await LocalNotifications.cancel({ notifications: toCancel });

      const toSchedule = packed.filter((desired) => {
        if ('at' in desired.schedule && desired.schedule.at.getTime() <= now) return false;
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
