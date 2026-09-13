import { describe, expect, it } from 'vitest';
import {
  buildRoutineCreatePayloadFromSuggestion,
  buildRoutineSuggestions,
  buildRoutineTemplates,
  filterDayRoutineSuggestions,
  resolveRoutineHealth,
  routineSuggestionActivityFingerprint,
} from '../../shared/activities/index.js';
import { deriveTrainingReminder } from '../../shared/reminders.js';
import type { ActivityRecord } from '../../shared/activities/types.js';

function activity(
  id: string,
  options: Partial<ActivityRecord> & Pick<ActivityRecord, 'name' | 'category'>,
): ActivityRecord {
  return {
    id,
    user_id: 'user-1',
    template_id: null,
    icon: 'star',
    color: 'emerald',
    metric_kind: 'none',
    metric_unit: null,
    goal_value: null,
    minimum_value: null,
    schedule: { kind: 'unscheduled', weekdays: [], times: [], period: null, once_at: null },
    reminder: { enabled: false, offset_min: 0, follow_up: false },
    sort_order: 0,
    archived_at: null,
    legacy_id: null,
    created_at: '2026-09-08T12:00:00.000Z',
    updated_at: '2026-09-08T12:00:00.000Z',
    ...options,
  };
}

describe('routine suggestions', () => {
  it('produz previews determinísticos, limitados e sem activity duplicada', () => {
    const reading = activity('read', {
        name: 'Leitura',
        category: 'mente',
        schedule: { kind: 'daily', times: ['08:00'], period: 'manha' },
      });
    const activities = [
      reading,
      activity('study', {
        name: 'Estudo',
        category: 'mente',
        schedule: { kind: 'weekdays', weekdays: [1, 3, 5], times: ['09:00'], period: 'manha' },
      }),
      activity('journal', {
        name: 'Diário',
        category: 'mente',
        schedule: { kind: 'daily', times: ['20:00'], period: 'noite' },
      }),
      reading,
    ];
    const input = { activities, trainingDays: [1, 3, 5] };
    const first = buildRoutineSuggestions(input);
    const second = buildRoutineSuggestions(input);

    expect(first).toEqual(second);
    expect(first.length).toBeLessThanOrEqual(3);
    for (const suggestion of first) {
      expect(new Set(suggestion.activityIds).size).toBe(suggestion.activityIds.length);
      expect(suggestion.activityIds.length).toBeLessThanOrEqual(6);
      expect(
        resolveRoutineHealth(
          {
            id: suggestion.id,
            items: suggestion.activityIds.map((activityId, position) => ({
              routine_id: suggestion.id,
              activity_id: activityId,
              position,
            })),
          },
          new Set(activities.map((item) => item.id)),
        ).state,
      ).toBe('healthy');
    }
  });

  it('templates nunca inventam activities e informam o que está faltando', () => {
    const reading = activity('read', {
      name: 'Leitura',
      category: 'mente',
      template_id: 'tpl_leitura',
    });
    const templates = buildRoutineTemplates([reading], [1, 3, 5]);
    const focus = templates.find((item) => item.id === 'template-focus');

    expect(focus?.activityIds).toEqual(['read']);
    expect(focus?.missingTemplateIds).toContain('tpl_estudo');
    expect(templates.flatMap((item) => item.activityIds)).not.toContain('tpl_estudo');
  });

  it('ignora activities arquivadas nas sugestões', () => {
    const archived = activity('old', {
      name: 'Antiga',
      category: 'mente',
      archived_at: '2026-09-08T12:00:00.000Z',
      schedule: { kind: 'daily', times: ['08:00'], period: 'manha' },
    });
    expect(buildRoutineSuggestions({ activities: [archived] })).toEqual([]);
  });

  it('filterDayRoutineSuggestions remove dispensadas e equivalentes existentes', () => {
    const a = activity('a', {
      name: 'A',
      category: 'mente',
      schedule: { kind: 'daily', times: ['08:00'], period: 'manha' },
    });
    const b = activity('b', {
      name: 'B',
      category: 'mente',
      schedule: { kind: 'daily', times: ['08:30'], period: 'manha' },
    });
    const suggestions = buildRoutineSuggestions({ activities: [a, b] });
    expect(suggestions.length).toBeGreaterThan(0);
    const fingerprint = routineSuggestionActivityFingerprint(suggestions[0]!.activityIds);

    const dismissed = filterDayRoutineSuggestions({
      suggestions,
      routines: [],
      resolvedFingerprints: new Set([fingerprint]),
    });
    expect(dismissed).toEqual([]);

    const withRoutine = filterDayRoutineSuggestions({
      suggestions,
      routines: [
        {
          id: 'routine-1',
          user_id: 'user-1',
          name: 'Já tenho',
          icon: 'star',
          color: 'emerald',
          schedule: suggestions[0]!.schedule,
          reminder: { enabled: false, offset_min: 0, follow_up: false },
          sort_order: 0,
          archived_at: null,
          created_at: '2026-09-08T12:00:00.000Z',
          updated_at: '2026-09-08T12:00:00.000Z',
          items: suggestions[0]!.activityIds.map((activityId, position) => ({
            routine_id: 'routine-1',
            activity_id: activityId,
            position,
          })),
        },
      ],
      resolvedFingerprints: new Set(),
    });
    expect(withRoutine).toEqual([]);
  });

  it('buildRoutineCreatePayloadFromSuggestion monta itens e agenda da sugestão', () => {
    const a = activity('a', {
      name: 'A',
      category: 'mente',
      schedule: { kind: 'daily', times: ['08:00'], period: 'manha' },
    });
    const b = activity('b', {
      name: 'B',
      category: 'mente',
      schedule: { kind: 'daily', times: ['08:30'], period: 'manha' },
    });
    const suggestion = buildRoutineSuggestions({ activities: [a, b] })[0];
    expect(suggestion).toBeDefined();
    const payload = buildRoutineCreatePayloadFromSuggestion(suggestion!);
    expect(payload.name).toBe(suggestion!.name);
    expect(payload.items.map((item) => item.activity_id)).toEqual(suggestion!.activityIds);
    expect(payload.schedule.times).toEqual(suggestion!.schedule.times);
  });

  it('filterDayRoutineSuggestions deduplica sugestões com o mesmo conjunto de atividades', () => {
    const a = activity('a', {
      name: 'A',
      category: 'mente',
      schedule: { kind: 'daily', times: ['08:00'], period: 'manha' },
    });
    const b = activity('b', {
      name: 'B',
      category: 'mente',
      schedule: { kind: 'daily', times: ['08:30'], period: 'manha' },
    });
    const base = buildRoutineSuggestions({ activities: [a, b] })[0];
    expect(base).toBeDefined();
    const duplicate = {
      ...base!,
      id: 'duplicate-id',
      name: 'Outro nome',
    };
    const visible = filterDayRoutineSuggestions({
      suggestions: [base!, duplicate],
      routines: [],
      resolvedFingerprints: new Set(),
    });
    expect(visible).toHaveLength(1);
    expect(visible[0]?.id).toBe(base!.id);
  });
});

describe('training reminder', () => {
  it('segue os training_days sem criar uma Activity recompensável', () => {
    const reminders = deriveTrainingReminder({
      training_days: [1, 3, 5],
      training_reminder: { enabled: true, time: '18:30' },
    });
    expect(reminders).toHaveLength(1);
    expect(reminders[0]).toMatchObject({
      id: 'system:training:18:30',
      schedule: { kind: 'recurring', times: ['18:30'], weekdays: [1, 3, 5] },
    });
    expect(reminders[0]?.id.startsWith('activity:')).toBe(false);
  });

  it('desativado não agenda e mudança de dias não duplica lembrete', () => {
    expect(
      deriveTrainingReminder({
        training_days: [1, 3, 5],
        training_reminder: { enabled: false, time: '19:00' },
      }),
    ).toEqual([]);
    const next = deriveTrainingReminder({
      training_days: [2, 4],
      training_reminder: { enabled: true, time: '19:00' },
    });
    expect(next.map((item) => item.id)).toEqual(['system:training:19:00']);
    expect(next[0]?.schedule).toMatchObject({ weekdays: [2, 4] });
  });
});
