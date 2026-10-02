import { describe, expect, it } from 'vitest';
import { patchIdleReschedule } from '../../scripts/patch-local-notifications.mjs';

const original = `        if (wantsExact && canExact) {
            alarmManager.setExact(AlarmManager.RTC, trigger, pendingIntent)
        } else {
            if (wantsExact) {
                Logger.warn("Capacitor/LocalNotification", "Exact alarms not allowed in user settings.  Notification scheduled with non-exact alarm.")
            }
            alarmManager.set(AlarmManager.RTC, trigger, pendingIntent)
        }`;

describe('Android calendar alarm idle patch', () => {
  it.each(['\n', '\r\n'])('preserves idle delivery on later days, with %j line endings', (eol) => {
    const result = patchIdleReschedule(original.replaceAll('\n', eol));
    expect(result).toContain('optJSONObject("schedule")?.optBoolean("allowWhileIdle", false)');
    expect(result).toContain('setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP');
    expect(result).toContain('setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP');
    expect(result.includes('\r\n')).toBe(eol === '\r\n');
    expect(patchIdleReschedule(result)).toBe(result);
  });

  it('requires review if upstream changes rather than silently skipping the correction', () => {
    expect(() => patchIdleReschedule('changed plugin source')).toThrow('review');
    expect(() => patchIdleReschedule(original + original)).toThrow('review');
  });
});
