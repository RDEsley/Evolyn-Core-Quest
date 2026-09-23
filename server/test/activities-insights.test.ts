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

  it('normaliza metros, ignora páginas e não soma minimum/full do mesmo dia', () => {
    const logs = [] as Array<{
      activity_id: string;
      day_key: string;
      value: number;
      kind: 'full' | 'minimum';
      metrics: Record<string, unknown>;
    }>;
    for (const day of ['2026-09-20', '2026-09-21', '2026-09-22']) {
      logs.push(
        { activity_id: 'run', day_key: day, value: 8000, kind: 'minimum', metrics: { unit: 'm' } },
        { activity_id: 'run', day_key: day, value: 4000, kind: 'full', metrics: { unit: 'm' } },
      );
    }
    logs.push({ activity_id: 'read', day_key: '2026-09-22', value: 20, kind: 'full', metrics: { unit: 'pages' } });
    logs.push({ activity_id: 'run', day_key: '2026-08-20', value: 40000, kind: 'full', metrics: { unit: 'm' } });
    const result = buildDeterministicInsights({
      todayKey: '2026-09-22',
      activities: [
        { id: 'run', name: 'Pedalar', metric_kind: 'count', metric_unit: 'm' },
        { id: 'read', name: 'Ler', metric_kind: 'count', metric_unit: 'pages' },
      ],
      logs,
      activeDayKeys: [],
    });
    expect(result.find((insight) => insight.id === 'km_semana')?.title).toContain('12 km em atividades');
    expect(result.find((insight) => insight.id === 'km_semana')?.title).not.toContain('caminhou');
  });
});
