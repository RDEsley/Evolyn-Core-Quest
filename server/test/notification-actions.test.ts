import { describe, expect, it } from 'vitest';
import {
  buildWebPushNotificationPayload,
  nativeReminderActionTypeId,
  reminderActionKind,
  resolveReminderActionOccurrenceKey,
} from '../../shared/notification-catalog.js';

describe('aÃ§Ãµes contextuais de notificaÃ§Ã£o', () => {
  it('inclui dados idempotentes e o copo configurado para MyPlant', () => {
    const occurrenceKey = 'system:myplant:care:2026-09-23T12:00';
    const payload = buildWebPushNotificationPayload({
      id: 'system:myplant:care',
      title: 'Ãgua',
      message: 'Hora do seu copo',
      icon: 'water',
      waterAmountMl: 350,
    }, occurrenceKey);
    expect(payload.actions).toEqual([{ action: 'water', title: 'Registrar copo' }]);
    expect(payload.data).toMatchObject({
      actionKind: 'water',
      reminderId: 'system:myplant:care',
      occurrenceKey,
      waterAmountMl: 350,
      url: '/myplant',
    });
  });

  it('diferencia concluir atividade de abrir refeiÃ§Ã£o e treino', () => {
    const activity = buildWebPushNotificationPayload({
      id: 'activity:act-1:08:00', title: 'Alongar', message: '', icon: 'health',
    }, 'activity:act-1:08:00:2026-09-23');
    expect(activity.actions).toEqual([{ action: 'complete', title: 'Concluir' }]);
    expect(nativeReminderActionTypeId('activity:act-1:08:00')).toBe('EVOLYN_ACTIVITY');
    expect(reminderActionKind('nutrition:meal:lunch')).toBe('meal');
    expect(reminderActionKind('system:training:daily')).toBe('training');
  });

  it('gera uma chave de aÃ§Ã£o distinta para cada dia da agenda nativa recorrente', () => {
    const base = 'activity:act-1:weekly-3-08:00';
    const first = resolveReminderActionOccurrenceKey('activity:act-1', base, true, '08:00', '2026-09-23');
    const next = resolveReminderActionOccurrenceKey('activity:act-1', base, true, '08:00', '2026-09-30');
    expect(first).not.toBe(next);
    expect(resolveReminderActionOccurrenceKey('reminder', 'once', false, '', '2026-09-23')).toBe('once');
  });
});
