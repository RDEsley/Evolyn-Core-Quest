import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { LevelRewardTrackResponse } from '@shared/progression/level-reward-types';
import { xpFloorForLevel } from '@shared/types/xp-level';
import { HomeCaminhoSection } from './HomeCaminhoSection';

const mocks = vi.hoisted(() => ({
  getLevelRewardTrack: vi.fn(),
  stats: { nivel_xp: 0, unclaimed_level_rewards: 0 },
}));

vi.mock('@/hooks/useApp', () => ({ useApp: () => ({ stats: mocks.stats }) }));
vi.mock('@/lib/api/level-rewards', () => ({ getLevelRewardTrack: mocks.getLevelRewardTrack }));

function track(currentLevel: number, unclaimedCount = 0): LevelRewardTrackResponse {
  return {
    trackVersion: 1,
    catalogRevision: 'v2-lanes',
    currentLevel,
    isMaxLevel: currentLevel === 250,
    unclaimedCount,
    unclaimedFreeCount: unclaimedCount,
    unclaimedPremiumCount: 0,
    hasLevelPass: false,
    lastRevealedLevel: currentLevel,
    hiddenFromLevel: null,
    cloudFromLevel: null,
    nodes: [],
  };
}

function Destination() {
  const location = useLocation();
  return <p>Nível de destino: {location.state?.focusLevel}</p>;
}

describe('Home evolution path entry', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.stats = { nivel_xp: xpFloorForLevel(27), unclaimed_level_rewards: 0 };
    mocks.getLevelRewardTrack.mockResolvedValue(track(27));
  });

  it('uses the authoritative claim count and navigates to the current level in its chapter', async () => {
    mocks.getLevelRewardTrack.mockResolvedValue(track(27, 2));
    render(
      <MemoryRouter>
        <Routes>
          <Route path="/" element={<HomeCaminhoSection />} />
          <Route path="/progresso/niveis" element={<Destination />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByText('2 baús para coletar')).toBeInTheDocument();
    expect(screen.getByText('Cap. 03')).toBeInTheDocument();
    expect(screen.getByText('Vale dos cristais')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('link', { name: /Caminho da/ }));
    expect(screen.getByText('Nível de destino: 27')).toBeInTheDocument();
  });

  it('refreshes the reward preview when the user reaches a new level without leaving Home', async () => {
    const ui = <MemoryRouter><HomeCaminhoSection /></MemoryRouter>;
    const view = render(ui);
    await waitFor(() => expect(mocks.getLevelRewardTrack).toHaveBeenCalledTimes(1));
    mocks.getLevelRewardTrack.mockResolvedValue(track(28, 1));
    mocks.stats = { nivel_xp: xpFloorForLevel(28), unclaimed_level_rewards: 1 };
    view.rerender(<MemoryRouter><HomeCaminhoSection /></MemoryRouter>);

    await waitFor(() => expect(mocks.getLevelRewardTrack).toHaveBeenCalledTimes(2));
    expect(screen.getByText('1 baú para coletar')).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Progresso do nível 28 para 29' })).toBeInTheDocument();
  });

  it('shows the final chapter without promising a reward beyond the account level cap', async () => {
    mocks.stats = { nivel_xp: xpFloorForLevel(250), unclaimed_level_rewards: 0 };
    mocks.getLevelRewardTrack.mockResolvedValue(track(250));
    render(<MemoryRouter><HomeCaminhoSection /></MemoryRouter>);

    expect(await screen.findByText('Todos os capítulos explorados')).toBeInTheDocument();
    expect(screen.getByText('Cap. 25')).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Nível máximo' })).toHaveAttribute('aria-valuenow', '100');
    expect(screen.queryByText(/251/)).not.toBeInTheDocument();
  });
});
