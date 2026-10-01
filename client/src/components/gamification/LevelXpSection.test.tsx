import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import type { DashboardStats } from '@/types';
import { MAX_ACCOUNT_LEVEL } from '@/types';
import { LevelXpSection } from './LevelXpSection';

vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { gamificacao: { nivel_xp: 1250 } } }) }));

const stats = { nivel_xp: 1250, xp_hoje: 420, xp_diario_limite: 250, streak_atual: 3 } as DashboardStats;

describe('Nível e XP', () => {
  it('mostra XP acumulado e pontos separados sem representar XP hoje como uma meta limitada', () => {
    render(<MemoryRouter><LevelXpSection stats={stats} level={3} xpInLevel={50} xpToNext={100} xpParaLevelUp={50} showRulesLink /></MemoryRouter>);
    expect(screen.getByText('420 XP ganhos hoje')).toBeInTheDocument();
    expect(screen.getByText(/\+20 pts por atividade e \+5 pts por Nota Rápida/)).toBeInTheDocument();
    expect(screen.getByText(/100 pts liberam o Presente Diário/)).toBeInTheDocument();
    expect(screen.queryByText(/Máximo diário|Limite diário|420 \/ 250/)).not.toBeInTheDocument();
    expect(screen.getAllByRole('progressbar')).toHaveLength(1);
    expect(screen.getByText(/inclusive em dias de descanso/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ver regras de XP' })).toHaveAttribute('href', '/configuracoes#regras-xp');
  });

  it('mantém o estado de nível máximo sem exigir próximo nível ou limite diário', () => {
    render(<MemoryRouter><LevelXpSection stats={stats} level={MAX_ACCOUNT_LEVEL} xpInLevel={0} xpToNext={0} xpParaLevelUp={0} hideHero /></MemoryRouter>);
    expect(screen.getByText('Você alcançou o nível máximo desta jornada.')).toBeInTheDocument();
    expect(screen.getByText('1250 XP vitalício')).toBeInTheDocument();
    expect(screen.getByText('420 XP ganhos hoje')).toBeInTheDocument();
  });
});
