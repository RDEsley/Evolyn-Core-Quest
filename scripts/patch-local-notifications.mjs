import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// Capacitor 8.3.1 ignores schedule.allowWhileIdle when rearming calendar alarms.
// Keep this small patch until upstream preserves the flag in TimedNotificationPublisher.
const original = `        if (wantsExact && canExact) {
            alarmManager.setExact(AlarmManager.RTC, trigger, pendingIntent)
        } else {
            if (wantsExact) {
                Logger.warn("Capacitor/LocalNotification", "Exact alarms not allowed in user settings.  Notification scheduled with non-exact alarm.")
            }
            alarmManager.set(AlarmManager.RTC, trigger, pendingIntent)
        }`;
const patched = `        val allowWhileIdle = storedNotification?.optJSONObject("schedule")?.optBoolean("allowWhileIdle", false) == true
        if (wantsExact && canExact) {
            if (allowWhileIdle) {
                alarmManager.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, trigger, pendingIntent)
            } else {
                alarmManager.setExact(AlarmManager.RTC, trigger, pendingIntent)
            }
        } else {
            if (wantsExact) {
                Logger.warn("Capacitor/LocalNotification", "Exact alarms not allowed in user settings.  Notification scheduled with non-exact alarm.")
            }
            if (allowWhileIdle) {
                alarmManager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, trigger, pendingIntent)
            } else {
                alarmManager.set(AlarmManager.RTC, trigger, pendingIntent)
            }
        }`;

export function patchIdleReschedule(source) {
  const normalized = source.replaceAll('\r\n', '\n');
  if (normalized.includes(patched)) return source;
  if (normalized.split(original).length !== 2) {
    throw new Error('Local Notifications changed: review the Android idle reschedule patch before building.');
  }
  const result = normalized.replace(original, patched);
  return source.includes('\r\n') ? result.replaceAll('\n', '\r\n') : result;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const plugin = resolve(root, 'node_modules/@capacitor/local-notifications');
  const { version } = JSON.parse(readFileSync(resolve(plugin, 'package.json'), 'utf8'));
  if (version !== '8.3.1') {
    throw new Error(`Review the Local Notifications idle patch for version ${version}.`);
  }
  const target = resolve(plugin, 'android/src/main/kotlin/com/capacitorjs/plugins/localnotifications/TimedNotificationPublisher.kt');
  const source = readFileSync(target, 'utf8');
  const result = patchIdleReschedule(source);
  if (result !== source) writeFileSync(target, result);
}
