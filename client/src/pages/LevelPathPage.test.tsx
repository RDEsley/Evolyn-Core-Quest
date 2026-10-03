import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  LevelRewardClaimResponse,
  LevelRewardTrackResponse,
} from '@shared/progression/level-reward-types';
import type { LottieViewProps } from '@/components/ui/LottieView';
import { LevelPathPage } from './LevelPathPage';

const mocks = vi.hoisted(() => ({
  getLevelRewardTrack: vi.fn(),
  claimLevelReward: vi.fn(),
  claimAllLevelRewards: vi.fn(),
  refresh: vi.fn(),
  emitLeafFlight: vi.fn(),
  playGiftOpeningSound: vi.fn(),
  playSuccess: vi.fn(),
  stopGiftOpeningSound: vi.fn(),
  successHaptic: vi.fn(),
  reduceMotion: false,
  missingOpening: false,
}));

vi.mock('@/hooks/useApp', () => ({ useApp: () => ({ refresh: mocks.refresh }) }));
vi.mock('@/lib/api/level-rewards', () => mocks);
vi.mock('@/lib/leaf-flight', () => ({ emitLeafFlight: mocks.emitLeafFlight }));
vi.mock('@/lib/sounds/engine', () => ({
  playGiftOpeningSound: mocks.playGiftOpeningSound,
  playSuccess: mocks.playSuccess,
  stopGiftOpeningSound: mocks.stopGiftOpeningSound,
}));
vi.mock('@/lib/platform/native-runtime', () => ({ successHaptic: mocks.successHaptic }));
vi.mock('@/hooks/useLottieAsset', () => ({
  useLottieAsset: (url: string, enabled = true) =>
    !enabled || (mocks.missingOpening && url.endsWith('OpeningGift.json')) ? null : url,
}));
vi.mock('@/components/ui/LottieView', () => ({
  LottieView: ({ onComplete }: LottieViewProps) =>
    onComplete ? (
      <button type="button" onClick={onComplete}>
        Completar animação do presente
      </button>
    ) : (
      <span data-testid="gift-animation" />
    ),
}));
vi.mock('framer-motion', async (importOriginal) => ({
  ...(await importOriginal<typeof import('framer-motion')>()),
  useReducedMotion: () => mocks.reduceMotion,
}));

const summary = {
  leaves: 75,
  goldenLeaves: 2,
  frozenStreak: 0,
  fallbackLeaves: 0,
  cosmeticIds: [],
};

function fixture(mega: boolean) {
  const level = mega ? 5 : 1;
  const reward = {
    level,
    trackVersion: 1 as const,
    lane: 'free' as const,
    checkpoint: 'standard' as const,
    xpFloor: 0,
    items: [{ type: 'leaves' as const, amount: 75 }],
    ...(mega
      ? {
          megaPlant: {
            maxSlots: 5 as const,
            resolved: true,
            drops: [
              {
                slot: 1,
                poolId: 'leaves',
                rarity: 'common' as const,
                item: { type: 'leaves' as const, amount: 75 },
              },
            ],
          },
        }
      : {}),
  };
  const track: LevelRewardTrackResponse = {
    trackVersion: 1,
    catalogRevision: 'v2-lanes',
    currentLevel: level,
    isMaxLevel: false,
    unclaimedCount: 1,
    unclaimedFreeCount: 1,
    unclaimedPremiumCount: 0,
    hasLevelPass: false,
    lastRevealedLevel: level,
    hiddenFromLevel: null,
    cloudFromLevel: null,
    nodes: [
      {
        level,
        status: 'claimable',
        isCurrent: true,
        claimed: false,
        canClaim: true,
        lockedByPass: false,
        claimedAt: null,
        reward,
      },
    ],
  };
  const receipt: LevelRewardClaimResponse = {
    status: 'awarded',
    alreadyClaimed: false,
    claimedLevels: [level],
    alreadyClaimedLevels: [],
    rewards: [reward],
    summary,
  };
  mocks.getLevelRewardTrack.mockResolvedValue(track);
  mocks.claimLevelReward.mockResolvedValue(receipt);
  return { level, receipt, track };
}

async function claim(mega: boolean) {
  const { level, receipt } = fixture(mega);
  await act(async () => {
    render(
      <MemoryRouter>
        <LevelPathPage />
      </MemoryRouter>,
    );
  });
  await act(async () => {
    fireEvent.click(
      screen.getByRole('button', { name: new RegExp(`^Nível ${level}\\..*Ver recompensas\\.$`) }),
    );
  });
  await act(async () =>
    fireEvent.click(screen.getByRole('button', { name: 'Coletar recompensa' })),
  );
  return receipt;
}

describe('LevelPathPage gift opening', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    mocks.reduceMotion = false;
    mocks.missingOpening = false;
    mocks.playGiftOpeningSound.mockImplementation((fallback: () => void) => fallback());
    mocks.refresh.mockResolvedValue(undefined);
    Element.prototype.scrollIntoView = vi.fn();
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        observe() {}
        disconnect() {}
      },
    );
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('opens the Mega animation once and emits flights only after dismissing its summary', async () => {
    await claim(true);
    expect(screen.getByRole('status')).toHaveTextContent('Abrindo seu presente');
    expect(document.querySelector('.level-claim-card--mega')).toBeInTheDocument();
    expect(screen.queryByText('Mega Plant aberto!')).not.toBeInTheDocument();
    expect(mocks.playGiftOpeningSound).toHaveBeenCalledOnce();
    expect(mocks.playSuccess).toHaveBeenCalledOnce();
    expect(mocks.emitLeafFlight).not.toHaveBeenCalled();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Completar animação do presente'));
    expect(screen.getByRole('dialog', { name: 'Mega Plant aberto!' })).toBeInTheDocument();
    expect(mocks.stopGiftOpeningSound).toHaveBeenCalled();
    const continueButton = within(screen.getByRole('dialog')).getByRole('button', {
      name: 'Continuar',
    });
    fireEvent.click(continueButton);
    fireEvent.click(continueButton);
    expect(mocks.emitLeafFlight).toHaveBeenCalledTimes(2);
    expect(mocks.emitLeafFlight).toHaveBeenCalledWith(75, 'leaf', continueButton);
    expect(mocks.emitLeafFlight).toHaveBeenCalledWith(2, 'golden', continueButton);
  });

  it('reveals a normal gift when its opening asset is unavailable', async () => {
    mocks.missingOpening = true;
    await claim(false);
    expect(screen.getByRole('status')).toBeInTheDocument();
    await act(async () => vi.advanceTimersByTime(1_800));
    expect(screen.getByRole('dialog', { name: 'Presente aberto!' })).toBeInTheDocument();
    expect(mocks.emitLeafFlight).not.toHaveBeenCalled();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(mocks.emitLeafFlight).toHaveBeenCalledTimes(2);
  });

  it('has a safety deadline when the Lottie renderer never completes', async () => {
    await claim(false);
    await act(async () => vi.advanceTimersByTime(3_400));
    expect(screen.getByRole('dialog', { name: 'Presente aberto!' })).toBeInTheDocument();
    expect(mocks.playSuccess).toHaveBeenCalledOnce();
  });

  it('uses a brief static opening and no flights with reduced motion', async () => {
    mocks.reduceMotion = true;
    await claim(false);
    expect(screen.queryByText('Completar animação do presente')).not.toBeInTheDocument();
    await act(async () => vi.advanceTimersByTime(450));
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    expect(mocks.emitLeafFlight).not.toHaveBeenCalled();
  });

  it('does not replay opening or reward feedback for an already claimed receipt', async () => {
    fixture(false);
    mocks.claimLevelReward.mockResolvedValue({ alreadyClaimed: true });
    await act(async () =>
      render(
        <MemoryRouter>
          <LevelPathPage />
        </MemoryRouter>,
      ),
    );
    await act(async () =>
      fireEvent.click(screen.getByRole('button', { name: /^Nível 1\..*Ver recompensas\.$/ })),
    );
    await act(async () =>
      fireEvent.click(screen.getByRole('button', { name: 'Coletar recompensa' })),
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(mocks.playGiftOpeningSound).not.toHaveBeenCalled();
    expect(mocks.emitLeafFlight).not.toHaveBeenCalled();
  });

  it('explains unavailable ads without claiming a reward or showing a premium upsell', async () => {
    fixture(false);
    const track = await mocks.getLevelRewardTrack();
    mocks.getLevelRewardTrack.mockResolvedValue({
      ...track,
      currentLevel: 2,
      hasLevelPass: true,
      rewardedAdsAvailable: false,
      nodes: [
        {
          ...track.nodes[0],
          level: 2,
          canClaim: false,
          lockedByAd: true,
          lockedByPass: true,
          reward: { ...track.nodes[0].reward, level: 2, lane: 'premium' },
        },
      ],
    });

    await act(async () =>
      render(
        <MemoryRouter>
          <LevelPathPage />
        </MemoryRouter>,
      ),
    );
    fireEvent.click(screen.getByRole('button', { name: /^Nível 2\..*Ver recompensas\.$/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Sobre o bônus por anúncio' }));

    const dialog = screen.getByRole('dialog', { name: 'Anúncios indisponíveis' });
    expect(dialog).toHaveTextContent('Ainda não há vídeos disponíveis');
    expect(screen.queryByText(/Level Pass|Premium|Conhecer.*Pass/i)).not.toBeInTheDocument();
    expect(mocks.claimLevelReward).not.toHaveBeenCalled();
    expect(mocks.refresh).not.toHaveBeenCalled();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('previews the inventory without claiming and restores focus on close', async () => {
    fixture(false);
    await act(async () =>
      render(
        <MemoryRouter>
          <LevelPathPage />
        </MemoryRouter>,
      ),
    );
    const node = screen.getByRole('button', { name: /^Nível 1\./ });
    const locator = screen.getByRole('button', { name: 'Voltar ao meu nível' });
    expect(locator.parentElement).toBe(document.body);
    node.focus();
    fireEvent.click(node);
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveTextContent('75 Folhas');
    expect(dialog).toHaveTextContent('1 presente');
    expect(mocks.claimLevelReward).not.toHaveBeenCalled();
    expect(document.body.style.overflow).toBe('hidden');
    expect(locator).toBeDisabled();
    expect(locator).toHaveAttribute('aria-hidden', 'true');
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(node).toHaveFocus();
    expect(document.body.style.overflow).not.toBe('hidden');
    expect(locator).toBeEnabled();
    expect(locator).not.toHaveAttribute('aria-hidden');
  });

  it('keeps future inventory concealed even if the response contains items', async () => {
    const { track } = fixture(false);
    mocks.getLevelRewardTrack.mockResolvedValue({
      ...track,
      cloudFromLevel: 5,
      nodes: [
        ...track.nodes,
        {
          ...track.nodes[0],
          level: 5,
          isCurrent: false,
          canClaim: false,
          status: 'upcoming',
          reward: { ...track.nodes[0].reward, level: 5, items: [{ type: 'leaves', amount: 999 }] },
        },
      ],
    });
    await act(async () =>
      render(
        <MemoryRouter>
          <LevelPathPage />
        </MemoryRouter>,
      ),
    );
    const node = screen.getByRole('button', { name: /^Nível 5\./ });
    expect(node).not.toHaveAccessibleName(/Mega Plant/);
    fireEvent.click(node);
    const dialog = screen.getByRole('dialog', { name: 'Um mistério espera por você' });
    expect(dialog).not.toHaveTextContent('999');
    expect(dialog).not.toHaveTextContent('Mega Plant');
    expect(
      within(dialog).queryByRole('button', { name: 'Coletar recompensa' }),
    ).not.toBeInTheDocument();
    expect(mocks.claimLevelReward).not.toHaveBeenCalled();
  });

  it('navigates ten levels at a time and jumps back to the current level', async () => {
    const { track } = fixture(false);
    mocks.getLevelRewardTrack.mockResolvedValue({
      ...track,
      currentLevel: 12,
      nodes: Array.from({ length: 22 }, (_, index) => ({
        ...track.nodes[0],
        level: index + 1,
        isCurrent: index === 11,
        canClaim: index < 12,
        status: index < 12 ? 'claimable' : 'upcoming',
        reward: { ...track.nodes[0].reward, level: index + 1 },
      })),
    });
    await act(async () =>
      render(
        <MemoryRouter>
          <LevelPathPage />
        </MemoryRouter>,
      ),
    );
    const stages = () => within(screen.getByRole('list', { name: 'Etapas deste trecho' }));
    expect(stages().getAllByRole('listitem')).toHaveLength(10);
    expect(stages().getByRole('button', { name: /^Nível 12\./ })).toHaveAttribute(
      'aria-current',
      'step',
    );
    expect(screen.queryByRole('button', { name: /^Nível 1\./ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Trecho anterior' }));
    expect(screen.getByRole('button', { name: /^Nível 1\./ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Trecho anterior' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Voltar ao meu nível' }));
    await act(async () => vi.advanceTimersByTime(80));
    expect(stages().getByRole('button', { name: /^Nível 12\./ })).toHaveFocus();
    expect(Element.prototype.scrollIntoView).toHaveBeenCalledOnce();
    expect(Element.prototype.scrollIntoView).toHaveBeenCalledWith({
      behavior: 'smooth',
      block: 'center',
    });
    fireEvent.click(screen.getByRole('button', { name: 'Próximo trecho' }));
    expect(stages().getAllByRole('listitem')).toHaveLength(2);
    expect(screen.getByRole('button', { name: 'Próximo trecho' })).toBeDisabled();
  });

  it('locates the current level without smooth motion when reduced motion is enabled', async () => {
    mocks.reduceMotion = true;
    fixture(false);
    await act(async () =>
      render(
        <MemoryRouter>
          <LevelPathPage />
        </MemoryRouter>,
      ),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Voltar ao meu nível' }));
    await act(async () => vi.advanceTimersByTime(80));
    expect(Element.prototype.scrollIntoView).toHaveBeenCalledWith({
      behavior: 'auto',
      block: 'center',
    });
    expect(screen.getByRole('button', { name: /^Nível 1\./ })).toHaveFocus();
  });

  it('honors the level-up destination and stops at the final chapter', async () => {
    const { track } = fixture(false);
    mocks.getLevelRewardTrack.mockResolvedValue({
      ...track,
      currentLevel: 250,
      isMaxLevel: true,
      nodes: Array.from({ length: 250 }, (_, index) => ({
        ...track.nodes[0],
        level: index + 1,
        isCurrent: index === 249,
        reward: { ...track.nodes[0].reward, level: index + 1 },
      })),
    });
    await act(async () =>
      render(
        <MemoryRouter
          initialEntries={[
            { pathname: '/progresso/niveis', state: { fromLevelUp: true, focusLevel: 239 } },
          ]}
        >
          <LevelPathPage />
        </MemoryRouter>,
      ),
    );
    await act(async () => vi.advanceTimersByTime(80));
    expect(screen.getByRole('button', { name: /^Nível 239\./ })).toHaveFocus();
    fireEvent.click(screen.getByRole('button', { name: 'Voltar ao meu nível' }));
    await act(async () => vi.advanceTimersByTime(80));
    expect(screen.getByRole('button', { name: /^Nível 250\./ })).toHaveFocus();
    expect(screen.getByRole('button', { name: 'Próximo trecho' })).toBeDisabled();
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    expect(screen.getByText('Uma jornada extraordinária!')).toBeInTheDocument();
  });

  it('blocks repeated collection while a request is pending', async () => {
    const { receipt } = fixture(false);
    let resolveClaim!: (result: LevelRewardClaimResponse) => void;
    mocks.claimLevelReward.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveClaim = resolve;
        }),
    );
    await act(async () =>
      render(
        <MemoryRouter>
          <LevelPathPage />
        </MemoryRouter>,
      ),
    );
    fireEvent.click(screen.getByRole('button', { name: /^Nível 1\./ }));
    const collectButton = screen.getByRole('button', { name: 'Coletar recompensa' });
    fireEvent.click(collectButton);
    fireEvent.click(collectButton);
    expect(mocks.claimLevelReward).toHaveBeenCalledOnce();
    expect(screen.getByRole('button', { name: 'Coletando…' })).toBeDisabled();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await act(async () => resolveClaim(receipt));
    expect(screen.getByRole('status')).toHaveTextContent('Abrindo seu presente');
  });

  it('collects available rewards across chapters using the global endpoint', async () => {
    const { receipt, track } = fixture(false);
    mocks.getLevelRewardTrack.mockResolvedValue({
      ...track,
      currentLevel: 12,
      nodes: [{ ...track.nodes[0], level: 12, isCurrent: true }],
    });
    mocks.claimAllLevelRewards.mockResolvedValue(receipt);
    await act(async () =>
      render(
        <MemoryRouter>
          <LevelPathPage />
        </MemoryRouter>,
      ),
    );
    await act(async () =>
      fireEvent.click(screen.getByRole('button', { name: 'Coletar disponíveis' })),
    );
    expect(mocks.claimAllLevelRewards).toHaveBeenCalledOnce();
    expect(mocks.claimLevelReward).not.toHaveBeenCalled();
    expect(mocks.refresh).toHaveBeenCalledOnce();
    expect(screen.getByRole('status')).toHaveTextContent('Abrindo seu presente');
  });
});
