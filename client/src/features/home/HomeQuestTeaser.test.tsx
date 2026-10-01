import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { HomeQuestTeaser } from './HomeQuestTeaser';

const { claimQuest, playClick } = vi.hoisted(() => ({ claimQuest: vi.fn(), playClick: vi.fn() }));
vi.mock('@/lib/api/quests', () => ({ claimQuest }));
vi.mock('@/lib/sounds', () => ({ playClick }));

const featured = {
  id: 'quest-daily', scope: 'daily' as const, title: 'Faça seu treino',
  description: 'Complete um treino.', goal: 1, progress: 1, xp: 50, claimed: false,
};

describe('Home mission navigation', () => {
  beforeEach(() => vi.clearAllMocks());

  it('takes a ready mission to the Missions tab without claiming from Home', () => {
    render(
      <MemoryRouter>
        <Routes>
          <Route path="/" element={<HomeQuestTeaser featured={featured} ready />} />
          <Route path="/atividades" element={<p>Missões abertas</p>} />
        </Routes>
      </MemoryRouter>,
    );
    const link = screen.getByRole('link', { name: /Faça seu treino/ });
    expect(link).toHaveAttribute('href', '/atividades?tab=missoes');
    fireEvent.click(link);
    expect(screen.getByText('Missões abertas')).toBeInTheDocument();
    expect(claimQuest).not.toHaveBeenCalled();
    expect(playClick).toHaveBeenCalledOnce();
  });

  it('keeps the mission placeholder while the day snapshot is loading', () => {
    render(<MemoryRouter><HomeQuestTeaser featured={undefined} ready={false} /></MemoryRouter>);
    expect(screen.getByLabelText('Carregando missão')).toHaveAttribute('aria-busy', 'true');
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it('does not advertise a claimed mission as ready to collect', () => {
    render(<MemoryRouter><HomeQuestTeaser featured={{ ...featured, claimed: true }} ready /></MemoryRouter>);
    expect(screen.queryByText('Ver e resgatar')).not.toBeInTheDocument();
    expect(screen.getByRole('link')).toHaveAttribute('href', '/atividades?tab=missoes');
  });
});
