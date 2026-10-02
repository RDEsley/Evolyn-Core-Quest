import { useEffect } from 'react';
import { confirmPersonalReminderDelivery, updateMe } from '@/lib/api';
import { showGameToast } from '@/lib/game-toast';
import { getErrorMessage } from '@/lib/api-errors';
import { useApp } from '@/hooks/useApp';
import { useAuth } from '@/hooks/useAuth';
import type { IUserDocument } from '@/types';
import { normalizePersonalizedReminder, normalizePersonalizedReminders } from '@shared/reminders';

let sharedUser: IUserDocument | null = null;
let persistChain: Promise<unknown> = Promise.resolve();
let persistSeq = 0;
let deliveryUserId: string | undefined;
const confirmedDeliveries = new Map<string, {
  scheduledAt: number;
  originalUpdatedAt: string;
  updatedAt: string;
}>();

/** Rebase an old array captured while ACK was pending; explicit edits/rearms change updatedAt. */
function rebaseConfirmedDeliveries(patch: Record<string, unknown>, userId: string) {
  if (deliveryUserId !== userId || !Array.isArray(patch.lembretes_personalizados)) return patch;
  return {
    ...patch,
    lembretes_personalizados: patch.lembretes_personalizados.map((raw: unknown) => {
      const reminder = normalizePersonalizedReminder(raw);
      const receipt = reminder ? confirmedDeliveries.get(reminder.id) : undefined;
      if (!receipt || !reminder?.enabled || reminder.schedule.kind !== 'once'
        || reminder.updatedAt !== receipt.originalUpdatedAt
        || new Date(reminder.schedule.at).getTime() !== receipt.scheduledAt) return raw;
      return { ...reminder, enabled: false, updatedAt: receipt.updatedAt };
    }),
  };
}

/**
 * Update otimista de `preferencias`, serializado numa fila global — a UI
 * atualiza na hora; o `updateMe` roda em segundo plano. Uma única fila
 * no módulo evita corrida entre Atividades, notas e lembretes.
 */
export function usePreferencesPersist() {
  const { user, refresh, applyUser: applyAppUser } = useApp();
  const { applyUser } = useAuth();

  useEffect(() => {
    if (deliveryUserId !== user?.id) {
      confirmedDeliveries.clear();
      deliveryUserId = user?.id;
    }
    sharedUser = user;
    const reminderIds = new Set(normalizePersonalizedReminders(user?.preferencias?.lembretes_personalizados)
      .map((reminder) => reminder.id));
    for (const id of confirmedDeliveries.keys()) {
      if (!reminderIds.has(id)) confirmedDeliveries.delete(id);
    }
  }, [user]);

  const applyServerUser = (next: Parameters<typeof applyUser>[0]): void => {
    const merged = { ...next, preferencias: sharedUser?.preferencias ?? next.preferencias };
    sharedUser = merged;
    applyUser(merged);
    applyAppUser(merged);
  };

  const persist = (
    patch: Record<string, unknown>,
    mensagem?: string,
    onPersisted?: () => void,
  ): Promise<void> => {
    const base = sharedUser ?? user;
    if (!base) return Promise.resolve();

    const preferencias = { ...base.preferencias, ...patch };
    const otimista = { ...base, preferencias };
    sharedUser = otimista;
    applyUser(otimista);
    applyAppUser(otimista);

    const seq = ++persistSeq;
    const task = persistChain
      .then(() => updateMe({ preferencias: rebaseConfirmedDeliveries(patch, base.id) }))
      .then((atualizado) => {
        if (seq !== persistSeq) return;
        sharedUser = atualizado;
        applyUser(atualizado);
        applyAppUser(atualizado);
        if (mensagem) showGameToast(mensagem, { variant: 'success' });
        onPersisted?.();
      })
      .catch((err) => {
        const latest = seq === persistSeq;
        showGameToast(getErrorMessage(err, latest
          ? 'Não foi possível salvar — desfazendo.'
          : 'Não foi possível salvar a alteração anterior.'), {
          variant: 'error',
        });
        if (latest) return refresh();
      })
      .then(() => undefined);

    persistChain = task;
    return task;
  };

  /** Variant for flows whose success UI must reflect the server response. */
  const persistStrict = (patch: Record<string, unknown>): Promise<void> => {
    const base = sharedUser ?? user;
    if (!base) return Promise.reject(new Error('Usuário não autenticado.'));

    const preferencias = { ...base.preferencias, ...patch };
    const optimistic = { ...base, preferencias };
    sharedUser = optimistic;
    applyUser(optimistic);
    applyAppUser(optimistic);

    const seq = ++persistSeq;
    const task = persistChain
      .catch(() => undefined)
      .then(() => updateMe({ preferencias: rebaseConfirmedDeliveries(patch, base.id) }))
      .then((updated) => {
        if (seq !== persistSeq) return;
        sharedUser = updated;
        applyUser(updated);
        applyAppUser(updated);
      })
      .catch(async (error: unknown) => {
        if (seq === persistSeq) await refresh();
        throw error;
      });
    persistChain = task.catch(() => undefined);
    return task;
  };

  const confirmReminderDelivery = (reminderId: string, scheduledAt: string): Promise<void> => {
    const base = sharedUser ?? user;
    if (!base) return Promise.resolve();
    const original = normalizePersonalizedReminders(base.preferencias?.lembretes_personalizados)
      .find((reminder) => reminder.id === reminderId);
    if (!original?.enabled || original.schedule.kind !== 'once'
      || new Date(original.schedule.at).getTime() !== new Date(scheduledAt).getTime()) return Promise.resolve();
    const originalAt = original.schedule.at;
    const seq = ++persistSeq;
    const task = persistChain
      .catch(() => undefined)
      .then(() => sharedUser?.id === base.id && deliveryUserId === base.id
        ? confirmPersonalReminderDelivery(reminderId, originalAt) : null)
      .then((updated) => {
        if (!updated || deliveryUserId !== base.id || sharedUser?.id !== base.id) return;
        const confirmed = normalizePersonalizedReminders(updated.preferencias?.lembretes_personalizados)
          .find((reminder) => reminder.id === reminderId);
        if (confirmed && !confirmed.enabled && confirmed.schedule.kind === 'once'
          && new Date(confirmed.schedule.at).getTime() === new Date(originalAt).getTime()) {
          confirmedDeliveries.set(reminderId, {
            scheduledAt: new Date(originalAt).getTime(),
            originalUpdatedAt: original.updatedAt,
            updatedAt: confirmed.updatedAt,
          });
        }
        if (seq !== persistSeq) return;
        sharedUser = updated;
        applyUser(updated);
        applyAppUser(updated);
      });
    persistChain = task.catch(() => undefined);
    return task;
  };

  return { user, persist, persistStrict, applyServerUser, confirmReminderDelivery };
}
