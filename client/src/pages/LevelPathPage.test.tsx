import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { LevelRewardClaimResponse, LevelRewardTrackResponse } from '@shared/progression/level-reward-types';
import type { LottieViewProps } from '@/components/ui/LottieView';
import { LevelPathPage } from './LevelPathPage';

const mocks = vi.hoisted(() => ({
  getLevelRewardTrack: vi.fn(), claimLevelReward: vi.fn(), claimAllLevelRewards: vi.fn(),
  refresh: vi.fn(), emitLeafFlight: vi.fn(), playGiftOpeningSound: vi.fn(),
  playSuccess: vi.fn(), stopGiftOpeningSound: vi.fn(), successHaptic: vi.fn(),
  reduceMotion: false, missingOpening: false,
}));

vi.mock('@/hooks/useApp', () => ({ useApp: () => ({ refresh: mocks.refresh }) }));
vi.mock('@/lib/api/level-rewards', () => mocks);
vi.mock('@/lib/leaf-flight', () => ({ emitLeafFlight: mocks.emitLeafFlight }));
vi.mock('@/lib/sounds/engine', () => ({
  playGiftOpeningSound: mocks.playGiftOpeningSound, playSuccess: mocks.playSuccess,
  stopGiftOpeningSound: mocks.stopGiftOpeningSound,
}));
vi.mock('@/lib/platform/native-runtime', () => ({ successHaptic: mocks.successHaptic }));
vi.mock('@/hooks/useLottieAsset', () => ({
  useLottieAsset: (url: string, enabled = true) => !enabled || (mocks.missingOpening && url.endsWith('OpeningGift.json')) ? null : url,
}));
vi.mock('@/components/ui/LottieView', () => ({
  LottieView: ({ onComplete }: LottieViewProps) => onComplete
    ? <button type="button" onClick={onComplete}>Completar animação do presente</button>
    : <span data-testid="gift-animation" />,
}));
vi.mock('framer-motion', async (importOriginal) => ({
  ...await importOriginal<typeof import('framer-motion')>(),
  useReducedMotion: () => mocks.reduceMotion,
}));

const summary = { leaves: 75, goldenLeaves: 2, frozenStreak: 0, fallbackLeaves: 0, cosmeticIds: [] };

function fixture(mega: boolean) {
  const level = mega ? 5 : 1;
  const reward = {
    level, trackVersion: 1 as const, lane: 'free' as const, checkpoint: 'standard' as const,
    xpFloor: 0, items: [{ type: 'leaves' as const, amount: 75 }],
    ...(mega ? { megaPlant: {
      maxSlots: 5 as const, resolved: true,
      drops: [{ slot: 1, poolId: 'leaves', rarity: 'common' as const, item: { type: 'leaves' as const, amount: 75 } }],
    } } : {}),
  };
  const track: LevelRewardTrackResponse = {
    trackVersion: 1, catalogRevision: 'v2-lanes', currentLevel: level, isMaxLevel: false,
    unclaimedCount: 1, unclaimedFreeCount: 1, unclaimedPremiumCount: 0, hasLevelPass: false,
    lastRevealedLevel: level, hiddenFromLevel: null, cloudFromLevel: null,
    nodes: [{ level, status: 'claimable', isCurrent: true, claimed: false,
      canClaim: true, lockedByPass: false, claimedAt: null, reward }],
  };
  const receipt: LevelRewardClaimResponse = {
    status: 'awarded', alreadyClaimed: false, claimedLevels: [level], alreadyClaimedLevels: [],
    rewards: [reward], summary,
  };
  mocks.getLevelRewardTrack.mockResolvedValue(track);
  mocks.claimLevelReward.mockResolvedValue(receipt);
  return { level, receipt };
}

async function claim(mega: boolean) {
  const { level, receipt } = fixture(mega);
  await act(async () => {
    render(<MemoryRouter><LevelPathPage /></MemoryRouter>);
  });
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: new RegExp(`^Nível ${level}\\..*Coletar\\.$`) }));
  });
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
    vi.stubGlobal('IntersectionObserver', class {
      observe() {} disconnect() {}
    });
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
    const continueButton = within(screen.getByRole('dialog')).getByRole('button', { name: 'Continuar' });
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
    await act(async () => render(<MemoryRouter><LevelPathPage /></MemoryRouter>));
    await act(async () => fireEvent.click(screen.getByRole('button', { name: /^Nível 1\..*Coletar\.$/ })));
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
      nodes: [{ ...track.nodes[0], level: 2, canClaim: false, lockedByAd: true,
        lockedByPass: true, reward: { ...track.nodes[0].reward, level: 2, lane: 'premium' } }],
    });

    await act(async () => render(<MemoryRouter><LevelPathPage /></MemoryRouter>));
    fireEvent.click(screen.getByRole('button', { name: /^Nível 2\..*anúncio.*liberar a recompensa\.$/i }));

    const dialog = screen.getByRole('dialog', { name: 'Anúncios indisponíveis' });
    expect(dialog).toHaveTextContent('Ainda não há vídeos disponíveis');
    expect(screen.queryByText(/Level Pass|Premium|Conhecer.*Pass/i)).not.toBeInTheDocument();
    expect(mocks.claimLevelReward).not.toHaveBeenCalled();
    expect(mocks.refresh).not.toHaveBeenCalled();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
