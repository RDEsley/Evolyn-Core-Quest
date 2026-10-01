import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import type { DaySnapshot } from '@/lib/api/day';
import { DaySummary } from './DaySummary';

vi.mock('@shared/utils/timezone', () => ({ getHourSaoPaulo: () => 8 }));
vi.mock('@/lib/sounds', () => ({ playClick: vi.fn() }));

const day: DaySnapshot = {
  day_key: '2026-10-01', dia_ativo_garantido: true, streak_atual: 4, streak_maior: 6, xp_hoje: 100,
  activity_points_today: 40, activity_points_target: 100, daily_gift_ready: false, treino_hoje: false,
  occurrences: [
    { activity_id: 'a', status: 'done' },
    { activity_id: 'b', status: 'done' },
    { activity_id: 'c', status: 'done' },
  ] as DaySnapshot['occurrences'],
  routines: [], next_up: [], week: [], dias_ativos_30: 4, insight: null,
};

describe('Home day context', () => {
  it('keeps goal points separate from XP and uses the correct plural for completed actions', () => {
    render(<MemoryRouter><DaySummary diaAtivo streak={4} xpHoje={100} day={day} /></MemoryRouter>);
    expect(screen.getByText('3 ações concluídas · sequência segura.')).toBeInTheDocument();
    expect(screen.getByText('40/100 pontos')).toBeInTheDocument();
    expect(screen.getByText('100 XP hoje')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ver atividades' })).toHaveAttribute('href', '/atividades');
  });

  it('only promotes the daily gift when server points have unlocked it', () => {
    render(
      <MemoryRouter>
        <DaySummary diaAtivo streak={4} xpHoje={150} day={{ ...day, activity_points_today: 100, daily_gift_ready: true }} />
      </MemoryRouter>,
    );
    expect(screen.getByText('Seu Presente Diário está pronto.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Abrir presente' })).toHaveAttribute('href', '/atividades?focus=presente-diario');
    expect(screen.getByText('100/100 pontos')).toBeInTheDocument();
  });

  it('points its contextual action to the next real day-guide item', () => {
    render(
      <MemoryRouter>
        <DaySummary diaAtivo={false} streak={0} xpHoje={0} day={{
          ...day, occurrences: [], activity_points_today: 0,
          next_up: [{ kind: 'workout', title: 'Seu treino', href: '/treino', cta: 'Ir treinar' }],
        }} />
      </MemoryRouter>,
    );
    expect(screen.getByText('Comece com um pequeno passo.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ir treinar' })).toHaveAttribute('href', '/treino');
  });
});
