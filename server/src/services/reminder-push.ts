import webpush from 'web-push';
import { buildWebPushNotificationPayload } from '../../../shared/notification-catalog.js';
import {
  deriveRoutineBlockReminders,
  deriveNutritionReminders,
  routineCoversPlanReminders,
  deriveTrainingReminder,
  deriveWeightReminder,
  filterRoutineRemindersForDelivery,
  derivedReminderSource,
  isFollowUpReminderId,
  isPersonalReminderId,
  listReminderOccurrencesInLookback,
  normalizePersonalizedReminders,
  ROUTINE_TASK_REMINDER_PREFIX,
  routineBlockIdFromReminderId,
  type PersonalizedReminder,
} from '../../../shared/reminders.js';
import { signRoutineActionToken } from '../middleware/auth.js';
import { petNotificationIcon, equippedPetId } from '../../../shared/pets.js';
import { getTodaySaoPaulo } from '../../../shared/utils/timezone.js';
import { loadRoutineReminderState } from './routine.js';
import { getDb } from '../db.js';
import { pruneExpiredAuthRevocations } from './auth-token-revocations.js';
import { ActivityLogs } from '../repositories/activities-repository.js';
import {
  NutritionDailyMealStates,
  NutritionProfiles,
  WeightLogs,
} from '../repositories/nutrition-repository.js';
import { User } from '../domain/User.js';
import { isExpiredPushSubscriptionStatus, isTransientPushFailure } from './push-delivery-claim.js';
import {
  assertReminderPushConfigured,
  getReminderPushLookbackMinutes,
} from './reminder-push-config.js';
import {
  PushDeliveryLog,
  PushSubscriptions,
  type PushSubscriptionRow,
} from '../repositories/push-subscription-repository.js';

export { ReminderPushMisconfiguredError } from './reminder-push-config.js';

async function disableSpentPersonalOnceReminder(
  userId: string,
  reminderId: string,
  scheduledAt: string,
  now: Date,
): Promise<void> {
  const { error } = await getDb().rpc('acknowledge_personal_reminder_delivery', {
    p_user_id: userId,
    p_reminder_id: reminderId,
    p_scheduled_at: scheduledAt,
    p_delivered_at: now.toISOString(),
  });
  if (error) throw error;
}

async function sendPush(
  subscription: PushSubscriptionRow,
  reminder: PersonalizedReminder,
  occurrenceKey: string,
  now: Date,
  petId: string,
): Promise<void> {
  assertReminderPushConfigured();

  const payload = buildWebPushNotificationPayload(reminder, occurrenceKey);
  // O aviso mostra o pet escolhido pela pessoa.
  payload.icon = petNotificationIcon(petId);
  // Tarefa da rotina: o "Concluir" da notificação funciona sem abrir o app.
  const blockId = routineBlockIdFromReminderId(reminder.id);
  if (blockId && reminder.id.startsWith(ROUTINE_TASK_REMINDER_PREFIX)) {
    payload.data.actionToken = signRoutineActionToken({
      userId: subscription.user_id,
      blockId,
      dayKey: getTodaySaoPaulo(now),
    });
  }

  await webpush.sendNotification(
    {
      endpoint: subscription.endpoint,
      keys: { p256dh: subscription.p256dh, auth: subscription.auth },
    },
    JSON.stringify(payload),
    // Scheduled, visible reminders should arrive promptly even while Android is idle.
    // Keep a bounded grace period for a brief disconnect without queuing old alerts all day.
    { TTL: 15 * 60, urgency: 'high' },
  );
}

function readPushErrorStatus(error: unknown): number {
  if (error && typeof error === 'object' && 'statusCode' in error) {
    return Number((error as { statusCode?: number }).statusCode) || 0;
  }
  return 0;
}

export async function dispatchDuePersonalReminders(now = new Date()): Promise<{
  scanned: number;
  sent: number;
  skipped: number;
  occurrences: number;
}> {
  assertReminderPushConfigured();

  const subscriptions = await PushSubscriptions.listAll();
  const lookbackMinutes = getReminderPushLookbackMinutes();
  const userCache = new Map<string, Awaited<ReturnType<typeof User.findById>>>();
  const derivedCache = new Map<string, PersonalizedReminder[]>();
  const onceDeliveries = new Map<string, {
    userId: string;
    reminderId: string;
    scheduledAt: string;
    confirmed: boolean;
    waiting: boolean;
  }>();
  let sent = 0;
  let skipped = 0;
  let occurrences = 0;

  for (const subscription of subscriptions) {
    let user = userCache.get(subscription.user_id);
    if (!userCache.has(subscription.user_id)) {
      user = await User.findById(subscription.user_id, { lean: true });
      userCache.set(subscription.user_id, user);
    }
    if (!user?.preferencias || user.preferencias.notificacoes_opt_out) {
      skipped += 1;
      continue;
    }

    const personal = normalizePersonalizedReminders(user.preferencias.lembretes_personalizados);
    let derived = derivedCache.get(user.id);
    if (!derived) {
      try {
        const todayKey = getTodaySaoPaulo();
        const [routine, nutritionProfile] = await Promise.all([
          loadRoutineReminderState(user.id, todayKey),
          NutritionProfiles.getOrNull(user.id).catch(() => null),
        ]);
        // Sem perfil de nutrição não há lembrete de refeição/peso: evita 2 consultas por minuto.
        const [latestWeight, skippedMealsToday] = nutritionProfile
          ? await Promise.all([
            WeightLogs.latest(user.id).catch(() => null),
            NutritionDailyMealStates.listSkippedMealTypes(user.id, todayKey).catch(() => []),
          ])
          : [null, []];
        derived = [
          ...deriveRoutineBlockReminders(routine.blocks, { doneToday: routine.doneToday, nowIso: now.toISOString() }),
          ...(routineCoversPlanReminders(routine.blocks, 'nutrition')
            ? []
            : deriveNutritionReminders(
                nutritionProfile?.preferences?.meal_reminders,
                now.toISOString(),
                skippedMealsToday,
              )),
          ...deriveWeightReminder(
            nutritionProfile?.preferences?.weight_reminder,
            latestWeight?.day_key ?? null,
            getTodaySaoPaulo(),
            now.toISOString(),
          ),
          ...(routineCoversPlanReminders(routine.blocks, 'training') ? [] : deriveTrainingReminder(user.ab_training_profile_v2)),
        ];
      } catch (error) {
        console.error('Falha ao derivar lembretes da rotina:', error);
        derived = [];
      }
      derivedCache.set(user.id, derived);
    }
    const reminders = filterRoutineRemindersForDelivery([...personal, ...derived]);
    if (reminders.length === 0) {
      skipped += 1;
      continue;
    }

    const timeZone = subscription.time_zone || 'America/Sao_Paulo';
    const dueOccurrences = listReminderOccurrencesInLookback(
      reminders,
      now,
      timeZone,
      lookbackMinutes,
    );

    if (dueOccurrences.length === 0) {
      skipped += 1;
      continue;
    }

    for (const occurrence of dueOccurrences) {
      occurrences += 1;
      const onceKey = occurrence.reminder.schedule.kind === 'once' && isPersonalReminderId(occurrence.reminder.id)
        ? `${subscription.user_id}:${occurrence.reminder.id}:${occurrence.reminder.schedule.at}`
        : null;
      if (onceKey && !onceDeliveries.has(onceKey)) {
        onceDeliveries.set(onceKey, {
          userId: subscription.user_id,
          reminderId: occurrence.reminder.id,
          scheduledAt: occurrence.reminder.schedule.kind === 'once' ? occurrence.reminder.schedule.at : '',
          confirmed: false,
          waiting: false,
        });
      }
      const onceDelivery = onceKey ? onceDeliveries.get(onceKey)! : null;
      if (isFollowUpReminderId(occurrence.reminder.id)) {
        const source = derivedReminderSource(occurrence.reminder.id);
        if (source) {
          try {
            const dayKey = getTodaySaoPaulo(now);
            const done =
              source.kind === 'routine'
                ? await ActivityLogs.hasRoutineLogOnDay(subscription.user_id, source.id, dayKey)
                : await ActivityLogs.hasActivityOnDay(subscription.user_id, source.id, dayKey);
            if (done) {
              skipped += 1;
              continue;
            }
          } catch {
            /* tabela ausente — entrega o follow-up normalmente */
          }
        }
      }
      const claim = await PushDeliveryLog.claim(subscription.id, occurrence.occurrenceKey, now);
      if (claim === 'skip') {
        if (onceDelivery) {
          const status = await PushDeliveryLog.getStatus(subscription.id, occurrence.occurrenceKey).catch(() => null);
          if (status === 'sent') onceDelivery.confirmed = true;
          else onceDelivery.waiting = true;
        }
        skipped += 1;
        continue;
      }

      try {
        await sendPush(subscription, occurrence.reminder, occurrence.occurrenceKey, now, equippedPetId({
          pet_equipado: user?.cosmeticos?.pet_equipado,
          desbloqueados: user?.cosmeticos?.desbloqueados,
          conquistas: user?.gamificacao?.conquistas,
        }));
        await PushDeliveryLog.markSent(subscription.id, occurrence.occurrenceKey, now);
        sent += 1;
        if (onceDelivery) onceDelivery.confirmed = true;
      } catch (error) {
        const statusCode = readPushErrorStatus(error);
        if (isExpiredPushSubscriptionStatus(statusCode)) {
          await PushSubscriptions.deleteByEndpoint(subscription.user_id, subscription.endpoint);
          await PushDeliveryLog.markFailed(
            subscription.id,
            occurrence.occurrenceKey,
            `subscription expired (${statusCode})`,
            now,
          );
          skipped += 1;
          break;
        }

        const message =
          error instanceof Error ? error.message : 'falha desconhecida ao enviar push';
        if (onceDelivery) onceDelivery.waiting = true;
        await PushDeliveryLog.markFailed(subscription.id, occurrence.occurrenceKey, message, now);

        if (!isTransientPushFailure(statusCode)) {
          console.error('Web push failed:', statusCode || error);
        }
        skipped += 1;
      }
    }
  }

  // A primeira assinatura não deve desligar a ocorrência antes das demais, nem impedir retries.
  for (const delivery of onceDeliveries.values()) {
    if (!delivery.confirmed || delivery.waiting) continue;
    await disableSpentPersonalOnceReminder(delivery.userId, delivery.reminderId, delivery.scheduledAt, now)
      .catch((error) => console.error('Falha ao auto-desativar lembrete único:', error));
  }

  // Limpezas diárias pegam carona nas execuções das 04h UTC; o banco não tem agendador próprio.
  if (now.getUTCHours() === 4) {
    await PushDeliveryLog.pruneOlderThan(14).catch((error) => {
      console.error('push_delivery_log prune failed:', error);
    });
    await pruneExpiredAuthRevocations(now).catch((error) => {
      console.error('auth_token_revocations prune failed:', error);
    });
  }

  return { scanned: subscriptions.length, sent, skipped, occurrences };
}
