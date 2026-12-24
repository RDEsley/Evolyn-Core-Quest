import webpush from 'web-push';

export class ReminderPushMisconfiguredError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ReminderPushMisconfiguredError';
  }
}

let vapidConfigured = false;

/**
 * O despacho roda a cada 15 min com até 15 min de variação (plano Hobby da Vercel): a janela
 * precisa cobrir os dois. O log de entrega impede envio repetido.
 */
const MIN_LOOKBACK_MINUTES = 35;

export function getReminderPushLookbackMinutes(): number {
  const raw = Number(process.env.REMINDER_PUSH_LOOKBACK_MINUTES);
  if (!Number.isFinite(raw)) return MIN_LOOKBACK_MINUTES;
  return Math.min(60, Math.max(MIN_LOOKBACK_MINUTES, Math.floor(raw)));
}

export function assertReminderPushConfigured(): {
  publicKey: string;
  privateKey: string;
  subject: string;
} {
  const publicKey = process.env.VAPID_PUBLIC_KEY?.trim();
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim();
  const subject = process.env.VAPID_SUBJECT?.trim();

  if (!publicKey || !privateKey) {
    throw new ReminderPushMisconfiguredError(
      'Web Push indisponível: configure VAPID_PUBLIC_KEY e VAPID_PRIVATE_KEY.',
    );
  }
  if (!subject) {
    throw new ReminderPushMisconfiguredError(
      'Web Push indisponível: configure VAPID_SUBJECT (ex.: mailto:suporte@seu-dominio.com).',
    );
  }

  if (!vapidConfigured) {
    webpush.setVapidDetails(subject, publicKey, privateKey);
    vapidConfigured = true;
  }

  return { publicKey, privateKey, subject };
}
