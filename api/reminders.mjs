import { handleSchedule } from '@vercel/schedules';
import { dispatchDuePersonalReminders } from '../lib/server-dist/server/src/services/reminder-push.js';

/** Lembretes por Web Push. Função privada: só o Vercel Schedules consegue chamá-la. */
export const POST = handleSchedule(async (metadata) => {
  const started = performance.now();
  const result = await dispatchDuePersonalReminders();
  console.info(JSON.stringify({ event: 'reminder_dispatch', dispatchId: metadata.executionId,
    durationMs: Math.round(performance.now() - started), ...result }));
});
