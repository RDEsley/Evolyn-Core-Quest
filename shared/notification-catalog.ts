/**
 * Notification appearance catalogue.
 *
 * Sound personalisation lives in reminder.sound for native apps (Android
 * channels / iOS bundled WAVs). Web Push cannot choose a custom sound.
 *
 * A imagem de sistema das notificações Evolyn é o broto-assistente
 * (`evolyn-96` / `evolyn-192`). Ícones de categoria (água, treino…) ficam
 * só na personalização in-app.
 */

export type PersonalNotificationIcon =
  | 'neutral'
  | 'water'
  | 'leaf'
  | 'workout'
  | 'study'
  | 'health'
  | 'alarm'
  | 'heart'
  | 'star'
  | 'moon'
  | 'coffee'
  | 'brain'
  | 'meal'
  | 'apple'
  | 'calendar'
  | 'checklist'
  | 'medication';

/** Ícone colorido (tray / large icon) — broto-assistente. */
export const EVOLYN_NOTIFICATION_ICON = '/media/notifications/icons/evolyn-192.png';

/** Badge monochrome-friendly menor — mesma arte em 96px. */
export const EVOLYN_NOTIFICATION_BADGE = '/media/notifications/icons/evolyn-96.png';

export const NOTIFICATION_ICON_FALLBACK = EVOLYN_NOTIFICATION_ICON;

/** @deprecated Prefer EVOLYN_NOTIFICATION_* — categorias não vão mais pro SO. */
export function getNotificationIconUrl(
  icon: PersonalNotificationIcon,
  size: 96 | 192 = 192,
): string {
  void icon;
  return size === 96 ? EVOLYN_NOTIFICATION_BADGE : EVOLYN_NOTIFICATION_ICON;
}

export function resolveNotificationIconUrl(_icon?: PersonalNotificationIcon): string {
  return EVOLYN_NOTIFICATION_ICON;
}

export function resolveNotificationBadgeUrl(_icon?: PersonalNotificationIcon): string {
  return EVOLYN_NOTIFICATION_BADGE;
}

export interface WebPushNotificationPayload {
  title: string;
  body: string;
  tag: string;
  icon: string;
  badge: string;
  data: {
    url?: string;
    reminderId?: string;
    occurrenceKey?: string;
    actionKind?: string;
    waterAmountMl?: number;
    /** Token de uso único para concluir a tarefa da rotina pela notificação (PWA). */
    actionToken?: string;
  };
  actions?: Array<{ action: string; title: string }>;
}

export function reminderActionKind(id: string): 'activity' | 'routine' | 'water' | 'meal' | 'training' | 'notice' {
  // Tarefa da Rotina usa as mesmas ações de Atividade: Concluir e Adiar.
  if (id.startsWith('block:') || id.startsWith('activity:')) return 'activity';
  if (id.startsWith('routine:') || id.startsWith('routine-item:')) return 'routine';
  if (id.startsWith('nutrition:meal:')) return 'meal';
  if (id.startsWith('system:training:')) return 'training';
  return 'notice';
}

export function nativeReminderActionTypeId(id: string): string {
  return `EVOLYN_${reminderActionKind(id).toUpperCase()}`;
}

export function resolveReminderActionOccurrenceKey(
  reminderId: string,
  baseOccurrenceKey: string,
  recurring: boolean,
  occurrenceTime: string,
  dayKey: string,
): string {
  if (!recurring || !reminderId || !occurrenceTime || !dayKey) return baseOccurrenceKey;
  return `${reminderId}:${dayKey}:${occurrenceTime}`;
}

function deepLinkForReminderId(id: string): string | undefined {
  if (id === 'nutrition:weight') {
    return '/alimentacao?tab=progresso&acao=registrar-peso';
  }
  if (id.startsWith('nutrition:meal:')) {
    const meal = id.split(':')[2];
    if (meal && meal !== 'custom') {
      return `/alimentacao?acao=registrar&refeicao=${encodeURIComponent(meal)}`;
    }
    return '/alimentacao?acao=registrar';
  }
  if (id.startsWith('block:') || id.startsWith('block-notice:')) {
    const blockId = id.split(':')[1];
    return blockId ? `/rotina?bloco=${blockId}` : '/rotina';
  }
  if (
    id.startsWith('activity:') ||
    id.startsWith('routine:') ||
    id.startsWith('routine-item:')
  ) {
    return '/rotina';
  }
  if (id.startsWith('system:training:')) return '/treino';
  return undefined;
}

export function buildWebPushNotificationPayload(
  reminder: {
    id: string;
    title: string;
    message: string;
    icon: PersonalNotificationIcon;
    waterAmountMl?: number;
  },
  occurrenceKey: string,
): WebPushNotificationPayload {
  const url = deepLinkForReminderId(reminder.id);
  const kind = reminderActionKind(reminder.id);
  const actions = {
    activity: [{ action: 'complete', title: 'Concluir' }],
    water: [{ action: 'water', title: 'Registrar copo' }],
    routine: [{ action: 'open', title: 'Abrir rotina' }],
    meal: [{ action: 'open', title: 'Registrar refeição' }],
    training: [{ action: 'open', title: 'Abrir treino' }],
    notice: [{ action: 'dismiss', title: 'Dispensar' }],
  }[kind];
  return {
    title: reminder.title,
    body: reminder.message || 'Você tem uma notificação no Evolyn.',
    tag: reminder.id,
    icon: EVOLYN_NOTIFICATION_ICON,
    badge: EVOLYN_NOTIFICATION_BADGE,
    actions,
    data: {
      ...(url ? { url } : {}),
      reminderId: reminder.id,
      occurrenceKey,
      actionKind: kind,
      ...(reminder.waterAmountMl ? { waterAmountMl: reminder.waterAmountMl } : {}),
    },
  };
}
