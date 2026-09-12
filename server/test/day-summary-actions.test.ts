import { describe, expect, it } from 'vitest';
import { countDaySummaryActions, countUniqueCompletedActivities } from '../../shared/home/day-summary-actions.js';

describe('countDaySummaryActions', () => {
  it('conta zero sem atividades', () => {
    expect(countDaySummaryActions({ occurrences: [], treino_hoje: false })).toBe(0);
    expect(countDaySummaryActions(null)).toBe(0);
  });

  it('conta activity standalone uma vez', () => {
    expect(
      countDaySummaryActions({
        occurrences: [{ activity_id: 'agua', status: 'done' }],
        treino_hoje: false,
      }),
    ).toBe(1);
  });

  it('não infla quando a mesma activity aparece em várias ocorrências/rotinas', () => {
    expect(
      countDaySummaryActions({
        occurrences: [
          { activity_id: 'agua', status: 'done' },
          { activity_id: 'agua', status: 'done' },
          { activity_id: 'agua', status: 'done' },
        ],
        treino_hoje: false,
      }),
    ).toBe(1);
    expect(
      countUniqueCompletedActivities({
        occurrences: [
          { activity_id: 'agua', status: 'done' },
          { activity_id: 'agua', status: 'done' },
        ],
      }),
    ).toBe(1);
  });

  it('conta activities distintas', () => {
    expect(
      countDaySummaryActions({
        occurrences: [
          { activity_id: 'agua', status: 'done' },
          { activity_id: 'ler', status: 'done' },
          { activity_id: 'pendente', status: 'pending' },
        ],
        treino_hoje: false,
      }),
    ).toBe(2);
  });

  it('soma treino como ação separada', () => {
    expect(
      countDaySummaryActions({
        occurrences: [{ activity_id: 'agua', status: 'done' }],
        treino_hoje: true,
      }),
    ).toBe(2);
    expect(countDaySummaryActions({ occurrences: [], treino_hoje: true })).toBe(1);
  });
});
