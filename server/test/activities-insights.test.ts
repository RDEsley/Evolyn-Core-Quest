import { describe, expect, it } from 'vitest';
import { buildDeterministicInsights } from '../../shared/activities/insights.js';

describe('insights de atividades', () => {
  it('não transforma valores genéricos em quilômetros', () => {
    const result = buildDeterministicInsights({
      todayKey: '2026-09-22',
      activities: [{ id: 'read', name: 'Ler', metric_kind: 'count', metric_unit: 'vezes' }],
      logs: Array.from({ length: 3 }, (_, index) => ({
        activity_id: 'read',
        day_key: `2026-09-${String(20 + index).padStart(2, '0')}`,
        completed_at: `2026-09-${String(20 + index).padStart(2, '0')}T12:00:00.000Z`,
        value: 20,
        metrics: {},
      })),
      activeDayKeys: [],
    });
    expect(result.some((insight) => insight.id === 'km_semana')).toBe(false);
  });

  it('aceita distância somente com unidade explícita ou atividade em km', () => {
    const result = buildDeterministicInsights({
      todayKey: '2026-09-22',
      activities: [{ id: 'walk', name: 'Caminhada', metric_kind: 'duration', metric_unit: 'km' }],
      logs: Array.from({ length: 3 }, (_, index) => ({
        activity_id: 'walk',
        day_key: `2026-09-${String(20 + index).padStart(2, '0')}`,
        completed_at: `2026-09-${String(20 + index).padStart(2, '0')}T12:00:00.000Z`,
        value: index === 0 ? 12 : 1,
        metrics: { unidade: 'km' },
      })),
      activeDayKeys: [],
    });
    expect(result.find((insight) => insight.id === 'km_semana')?.title).toContain('14 km');
  });
});
