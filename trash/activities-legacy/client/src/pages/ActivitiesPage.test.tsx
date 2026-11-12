import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ActivitiesPage } from './ActivitiesPage';

const mocks = vi.hoisted(() => ({
  data: {
    activities: [], routines: [], logs: [], insights: [], loading: false, loadError: false,
    complete: vi.fn(), updateActivity: vi.fn(), reload: vi.fn(),
  },
}));

vi.mock('@/features/activities/useActivitiesData', () => ({ useActivitiesData: () => mocks.data }));
vi.mock('@/components/ui/GamePageHeader', () => ({
  GamePageHeader: ({ eyebrow, title }: { eyebrow: string; title: string }) => <header><small>{eyebrow}</small><h1>{title}</h1></header>,
}));
vi.mock('@/features/activities/TodayTab', () => ({ TodayTab: () => <div>Hoje tab</div> }));
vi.mock('@/components/activities/ReminderCenter', () => ({ ReminderCenter: () => <div>Notification center</div> }));
vi.mock('@/features/activities/MissionsTab', () => ({ MissionsTab: () => <div>Missões tab</div> }));
vi.mock('@/hooks/useClaimableQuests', () => ({ useClaimableQuestCount: () => 0 }));
vi.mock('@/lib/sounds', () => ({ playTabSwitch: vi.fn() }));
vi.mock('@/lib/game-toast', () => ({ showGameToast: vi.fn() }));
vi.mock('@shared/utils/idempotency', () => ({ idempotencyKeyToUuid: vi.fn() }));

describe('ActivitiesPage navigation', () => {
  beforeEach(() => {
    mocks.data = {
      activities: [], routines: [], logs: [], insights: [], loading: false, loadError: false,
      complete: vi.fn(), updateActivity: vi.fn(), reload: vi.fn(),
    };
  });

  it('shows the three canonical tabs and resolves the legacy routines tab alias', () => {
    render(<MemoryRouter initialEntries={['/atividades?tab=rotinas']}><ActivitiesPage /></MemoryRouter>);

    const tabs = screen.getAllByRole('tab');
    expect(tabs.map((tab) => tab.textContent)).toEqual(['Hoje', 'Notificações', 'Missões']);
    expect(screen.getByRole('tab', { name: 'Notificações' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('Notification center')).toBeInTheDocument();
    expect(screen.getByText('Seu dia no seu ritmo')).toBeInTheDocument();
    expect(screen.queryByText('Lembretes')).not.toBeInTheDocument();
    expect(screen.queryByText('Rotinas salvas')).not.toBeInTheDocument();
    expect(screen.queryByText('Montar uma rotina')).not.toBeInTheDocument();
  });
});
