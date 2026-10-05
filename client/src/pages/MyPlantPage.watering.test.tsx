import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { StrictMode } from 'react';
import { MemoryRouter, useSearchParams } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PlantGrowthReward, PlantPendingLeaf } from '@shared/myplant';
import { getMyPlantSnapshotCacheKey } from '@/features/myplant/myplant-snapshot-cache';
import { MyPlantPage } from './MyPlantPage';

const originalScrollIntoView = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'scrollIntoView');

const mocks = vi.hoisted(() => ({
  getHome: vi.fn(),
  water: vi.fn(),
  claimReward: vi.fn(),
  claimGift: vi.fn(),
  updateSettings: vi.fn(),
  applyUser: vi.fn(),
  userId: 'synthetic-qa',
  userRole: 'member' as 'member' | 'admin',
}));

vi.mock('@/lib/api/plant', async importOriginal => ({
  ...await importOriginal<typeof import('@/lib/api/plant')>(),
  claimMyPlantGrowthReward: mocks.claimReward,
  claimMyPlantGift: mocks.claimGift,
  getMyPlantHome: mocks.getHome,
  harvestMyPlantLeaves: vi.fn(),
  updateMyPlantSettings: mocks.updateSettings,
  activateMyPlantBoost: vi.fn(),
  waterMyPlant: mocks.water,
}));

vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({ user: { id: mocks.userId, role: mocks.userRole, preferencias: {} }, applyUser: mocks.applyUser }),
}));

vi.mock('@shared/utils/idempotency', () => ({
  idempotencyKeyToUuid: vi.fn().mockResolvedValue('00000000-0000-4000-8000-000000000001'),
}));

vi.mock('@/features/myplant/MyPlantGarden', async () => {
  const { useEffect } = await import('react');
  return { MyPlantGarden: (props: {
    snapshot: { today: { water_ml: number; goal_ml: number }; pending_gifts: Array<{ id: string }> };
    feedbacks: Array<{ id: string; text: string }>;
    isAdmin: boolean;
    onAdminPreviewModeChange: (active: boolean) => void;
    onAdminPreviewGiftOpen: (kind: 'mega') => void;
    onGiftCollect: (giftId: string, origin: HTMLElement) => void;
    onRendererReady: () => void;
    onWater: (amountMl: number) => Promise<void>;
  }) => {
    const { onRendererReady } = props;
    useEffect(() => onRendererReady(), [onRendererReady]);
    return (
    <section>
      <output data-testid="water-ml">{props.snapshot.today.water_ml}</output>
      <output data-testid="water-goal">{props.snapshot.today.goal_ml}</output>
      <output data-testid="feedbacks">{props.feedbacks.map((item) => item.text).join('|')}</output>
      <button type="button" onClick={() => void props.onWater(500)}>Regar 500 ml QA</button>
      {props.snapshot.pending_gifts[0] ? (
        <button type="button" onClick={(event) => props.onGiftCollect(props.snapshot.pending_gifts[0]!.id, event.currentTarget)}>Abrir presente QA</button>
      ) : null}
      {props.isAdmin ? (
        <>
          <button type="button" onClick={() => props.onAdminPreviewModeChange(true)}>Ativar prévia local</button>
          <button type="button" onClick={() => props.onAdminPreviewGiftOpen('mega')}>Abrir recibo local</button>
          <button type="button" onClick={(event) => props.onGiftCollect('qa-preview-gift:mega', event.currentTarget)}>Abrir gift QA local</button>
        </>
      ) : null}
    </section>
    );
  } };
});

vi.mock('@/features/myplant/MyPlantShareCard', async () => {
  const { forwardRef } = await import('react');
  return { MyPlantShareCard: forwardRef(() => null) };
});
vi.mock('@/features/myplant/GrowthTrack', () => ({
  GrowthTrack: (props: { rewards: PlantGrowthReward[]; onClaim: (day: number, origin: HTMLElement) => void }) => (
    <>{props.rewards.filter((reward) => reward.status === 'claimable').map((reward) => (
      <button type="button" key={reward.day} onClick={(event) => props.onClaim(reward.day, event.currentTarget)}>
        Claim growth day {reward.day}
      </button>
    ))}</>
  ),
}));
vi.mock('@/features/myplant/MyPlantReminderPanel', () => ({
  MyPlantReminderPanel: ({ id, onChange }: { id?: string; onChange: (patch: { daily_water_goal_ml: number }) => void }) => <section id={id} data-testid="hydration-panel"><button onClick={() => onChange({ daily_water_goal_ml: 1000 })}>Meta 1000 QA</button></section>,
}));
vi.mock('@/features/myplant/MyPlantMusicContext', () => ({
  useMyPlantMusicContext: () => ({ muted: true, available: false, blocked: false, toggle: vi.fn() }),
}));
vi.mock('@/lib/sounds/engine', () => ({
  playClick: vi.fn(),
  playLeafCollect: vi.fn(),
  playPlantGrowthSound: vi.fn(),
  playPlantHappy: vi.fn(),
  playPlantWaterComplete: vi.fn(),
  playSuccess: vi.fn(),
  playTabSwitch: vi.fn(),
  playGiftOpeningSound: vi.fn((fallback?: () => void) => fallback?.()),
  stopGiftOpeningSound: vi.fn(),
  preloadEventSounds: vi.fn(),
  stopPlantGrowthSound: vi.fn(),
}));
vi.mock('@/hooks/useLottieAsset', () => ({ useLottieAsset: vi.fn(() => null) }));
vi.mock('@/lib/platform/native-runtime', () => ({ successHaptic: vi.fn() }));
vi.mock('@/lib/game-toast', () => ({ showGameToast: vi.fn() }));
vi.mock('@/lib/share-card', () => ({ exportElementBlob: vi.fn(), shareOrDownloadImage: vi.fn() }));
vi.mock('@/components/ui/PageLoader', () => ({ PageLoader: () => <div>Carregando</div> }));
vi.mock('@/components/ui/Modal', () => ({
  Modal: ({ open, children }: { open: boolean; children: React.ReactNode }) => open ? <div>{children}</div> : null,
}));

function LocationProbe() {
  const [params] = useSearchParams();
  return <output data-testid="water-action-query">{params.get('notification_action') ?? 'cleared'}</output>;
}

function makeSnapshot(
  waterMl: number,
  pendingGifts: Array<{ id: string; kind: 'watering'; source: 'watering'; reward_day: null; created_at: string }> = [],
  rewards: PlantGrowthReward[] = [],
) {
  return {
    plant_id: 'plant-qa',
    display_name: 'Jardim QA',
    planted_at: '2026-09-01T12:00:00.000Z',
    growth_day: 1,
    stage: 'seedling',
    level: 1,
    today: { day_key: '2026-09-29', water_ml: waterMl, goal_ml: 2000, percent: waterMl / 20, growth_awarded: false },
    settings: {
      reminders_enabled: false,
      reminder_start: '08:00',
      reminder_end: '20:00',
      reminder_interval_minutes: 120,
      cup_size_ml: 250,
      daily_water_goal_ml: 2000,
      water_goal_mode: 'standard',
      custom_phrases: [],
      custom_phrase_capacity: 5,
      tree_skin_id: 'default',
      ground_skin_id: 'default',
      leaf_skin_id: 'default',
    },
    passive: { claimable: false, accrued_total: 0, accrued_golden_leaves: 0, pending_leaves: [] as PlantPendingLeaf[] },
    boost: {
      active: false,
      boost_until: null,
      multiplier: 1,
      free_used_today: false,
      rewarded_ads_used: 0,
      rewarded_ads_remaining: 0,
      rewarded_ads_available: false,
      butterfly_available: false,
      butterfly_next_check_at: null,
      golden_bonus_pp: 0,
    },
    rewards,
    pending_gifts: pendingGifts,
    collected: { leaves: 0, golden_leaves: 0, gifts: 0 },
  };
}

describe('MyPlantPage watering notification', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    if (originalScrollIntoView) {
      Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', originalScrollIntoView);
    } else {
      Reflect.deleteProperty(HTMLElement.prototype, 'scrollIntoView');
    }
  });

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.userId = 'synthetic-qa';
    mocks.userRole = 'member';
    localStorage.clear();
  });
  it('keeps the bound goal after changing hydration settings mid-day', async () => {
    Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', { configurable: true, value: vi.fn() });
    const snapshot = makeSnapshot(500);
    mocks.getHome.mockResolvedValue(snapshot);
    mocks.updateSettings.mockResolvedValue({ ...snapshot.settings, daily_water_goal_ml: 1000 });
    render(<MemoryRouter><MyPlantPage /></MemoryRouter>);
    await screen.findByTestId('water-goal');
    fireEvent.click(await screen.findByRole('button', { name: /Hidratação/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Meta 1000 QA' }));
    await waitFor(() => expect(mocks.updateSettings).toHaveBeenCalledWith({ daily_water_goal_ml: 1000 }));
    fireEvent.click(screen.getByRole('button', { name: 'Cuidar' }));
    expect(screen.getByTestId('water-goal')).toHaveTextContent('2000');
  });

  it('keeps the route loader visible while the server refresh is pending instead of showing cached game state', () => {
    localStorage.setItem(getMyPlantSnapshotCacheKey('synthetic-qa'), JSON.stringify(makeSnapshot(750)));
    mocks.getHome.mockReturnValue(new Promise(() => undefined));

    render(<MemoryRouter><MyPlantPage /></MemoryRouter>);

    expect(screen.getByText('Carregando')).toBeInTheDocument();
    expect(screen.queryByTestId('water-ml')).not.toBeInTheDocument();
  });
  it('does not apply a delayed growth receipt to a different account', async () => {
    const claimable: PlantGrowthReward = { day: 1, leaves: 8, golden_leaves: 0, status: 'claimable' };
    const first = makeSnapshot(500, [], [claimable]);
    mocks.getHome.mockResolvedValue(first);
    let resolve!: (value: unknown) => void;
    mocks.claimReward.mockReturnValue(new Promise(done => { resolve = done; }));
    const page = render(<MemoryRouter><MyPlantPage /></MemoryRouter>);
    fireEvent.click(await screen.findByRole('button', { name: 'Claim growth day 1' }));
    mocks.userId = 'other-account'; mocks.getHome.mockResolvedValue(makeSnapshot(0));
    page.rerender(<MemoryRouter><MyPlantPage /></MemoryRouter>);
    await act(async () => { resolve({ status: 'claimed', snapshot: first, user: { id: 'synthetic-qa' }, reward: claimable, wallet_events: [] }); });
    expect(mocks.applyUser).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.getByTestId('water-ml')).toHaveTextContent('0'));
  });

  it('uses a compatible cached snapshot only after the server refresh fails', async () => {
    localStorage.setItem(getMyPlantSnapshotCacheKey('synthetic-qa'), JSON.stringify(makeSnapshot(750)));
    mocks.getHome.mockRejectedValue(new Error('offline'));

    render(<MemoryRouter><MyPlantPage /></MemoryRouter>);

    expect(await screen.findByTestId('water-ml')).toHaveTextContent('750');
  });

  it('does not mark the personal intro as seen when it is closed during admin preview', async () => {
    mocks.userRole = 'admin';
    mocks.getHome.mockResolvedValue(makeSnapshot(0));
    render(<MemoryRouter><MyPlantPage /></MemoryRouter>);

    fireEvent.click(await screen.findByRole('button', { name: 'Ativar prévia local' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cuidar da minha árvore' }));

    expect(localStorage.getItem('evolyn:myplant-intro:v3:synthetic-qa')).toBeNull();
  });

  it('shows the welcome once per account instead of sharing the old device-wide flag', async () => {
    localStorage.setItem('evolyn:myplant-intro:v2', 'seen');
    mocks.getHome.mockResolvedValue(makeSnapshot(0));
    const first = render(<MemoryRouter><MyPlantPage /></MemoryRouter>);
    fireEvent.click(await screen.findByRole('button', { name: 'Cuidar da minha árvore' }));
    expect(localStorage.getItem('evolyn:myplant-intro:v3:synthetic-qa')).toBe('seen');
    first.unmount();
    const second = render(<MemoryRouter><MyPlantPage /></MemoryRouter>);
    await screen.findByTestId('water-ml');
    expect(screen.queryByRole('heading', { name: 'Sua árvore Evolyn' })).not.toBeInTheDocument();
    mocks.userId = 'another-synthetic-qa';
    second.rerender(<MemoryRouter><MyPlantPage /></MemoryRouter>);
    expect(await screen.findByRole('heading', { name: 'Sua árvore Evolyn' })).toBeInTheDocument();
  });

  it('explains the current camera and rake interactions in short MyPlant copy', async () => {
    const snapshot = makeSnapshot(0);
    snapshot.passive.pending_leaves = [{ id: 'leaf-copy-check', tone: 'common', created_at: '2026-09-29T12:00:00.000Z' }];
    mocks.getHome.mockResolvedValue(snapshot);
    render(<MemoryRouter><MyPlantPage /></MemoryRouter>);

    expect(await screen.findByText('Regue para crescer, use o rastelo nas Folhas e toque nos presentes para abri-los.')).toBeInTheDocument();
    expect(screen.getByText('Ative a câmera para girar e aproximar.')).toBeInTheDocument();
    expect(screen.queryByText(/Arraste a cena/)).not.toBeInTheDocument();
    expect(screen.getByText(/use o rastelo nas Folhas e toque nos presentes/i)).toBeInTheDocument();
  });

  it('settles a common growth reward only after the server confirms it', async () => {
    const claimable = { day: 9, leaves: 23, golden_leaves: 0, status: 'claimable' as const };
    const claimed = { ...claimable, status: 'claimed' as const };
    const snapshot = makeSnapshot(0, [], [claimable]);
    const claimedSnapshot = makeSnapshot(0, [], [claimed]);
    mocks.getHome.mockResolvedValue(snapshot);
    mocks.claimReward.mockResolvedValue({
      status: 'claimed',
      reward: claimed,
      gift: null,
      snapshot: claimedSnapshot,
      user: { id: 'synthetic-qa' },
      wallet_events: [{ currency: 'leaves', delta: 23, balanceAfter: 23, source: 'reward' }],
    });
    const leafFlights = vi.fn();
    const walletUpdates = vi.fn();
    window.addEventListener('evolyn:leaf-flight', leafFlights);
    window.addEventListener('evolyn:wallet-changed', walletUpdates);

    render(<MemoryRouter><MyPlantPage /></MemoryRouter>);
    expect(leafFlights).not.toHaveBeenCalled();
    fireEvent.click(await screen.findByRole('button', { name: 'Claim growth day 9' }));
    await waitFor(() => expect(mocks.claimReward).toHaveBeenCalledWith(9, expect.any(String), 'plant-qa'));

    expect(leafFlights).toHaveBeenCalledOnce();
    expect((leafFlights.mock.calls[0]?.[0] as CustomEvent).detail).toMatchObject({ amount: 23, tone: 'leaf' });
    expect(walletUpdates).toHaveBeenCalledOnce();
    expect(mocks.applyUser).toHaveBeenCalledOnce();
    window.removeEventListener('evolyn:leaf-flight', leafFlights);
    window.removeEventListener('evolyn:wallet-changed', walletUpdates);
  });

  it('reconciles a direct reward retry without replaying flights or wallet events', async () => {
    const claimable = { day: 11, leaves: 18, golden_leaves: 0, status: 'claimable' as const };
    const claimed = { ...claimable, status: 'claimed' as const };
    mocks.getHome.mockResolvedValue(makeSnapshot(0, [], [claimable]));
    mocks.claimReward.mockResolvedValue({
      status: 'already_claimed',
      reward: claimed,
      gift: null,
      snapshot: makeSnapshot(0, [], [claimed]),
      user: { id: 'synthetic-qa' },
      wallet_events: [],
    });
    const leafFlights = vi.fn();
    const walletUpdates = vi.fn();
    window.addEventListener('evolyn:leaf-flight', leafFlights);
    window.addEventListener('evolyn:wallet-changed', walletUpdates);

    render(<MemoryRouter><MyPlantPage /></MemoryRouter>);
    fireEvent.click(await screen.findByRole('button', { name: 'Claim growth day 11' }));
    await waitFor(() => expect(mocks.claimReward).toHaveBeenCalledWith(11, expect.any(String), 'plant-qa'));

    expect(leafFlights).not.toHaveBeenCalled();
    expect(walletUpdates).not.toHaveBeenCalled();
    window.removeEventListener('evolyn:leaf-flight', leafFlights);
    window.removeEventListener('evolyn:wallet-changed', walletUpdates);
  });

  it('does not reuse the previous account cache when the signed-in user changes', async () => {
    mocks.getHome.mockResolvedValueOnce(makeSnapshot(1000)).mockResolvedValueOnce(makeSnapshot(500));
    const view = render(<MemoryRouter><MyPlantPage /></MemoryRouter>);
    expect(await screen.findByTestId('water-ml')).toHaveTextContent('1000');

    mocks.userId = 'synthetic-qa-2';
    view.rerender(<MemoryRouter><MyPlantPage /></MemoryRouter>);

    expect(await screen.findByTestId('water-ml')).toHaveTextContent('500');
    expect(screen.getByTestId('water-ml')).not.toHaveTextContent('1000');
  });

  it('scrolls to hydration only after the user selects its tab', async () => {
    mocks.getHome.mockResolvedValue(makeSnapshot(0));
    let queuedFrame: FrameRequestCallback | null = null;
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
      queuedFrame = callback;
      return 1;
    });
    const scrollIntoView = vi.fn();
    Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', {
      configurable: true,
      value: scrollIntoView,
    });

    render(<MemoryRouter><MyPlantPage /></MemoryRouter>);
    fireEvent.click(await screen.findByRole('button', { name: /Hidratação/ }));
    expect(screen.getByTestId('hydration-panel')).toBeInTheDocument();

    act(() => queuedFrame?.(0));
    expect(scrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth', block: 'start' });
  });

  it('shows persistent per-tree reward totals in the Cuidar summary', async () => {
    const snapshot = makeSnapshot(0, [
      { id: 'gift-1', kind: 'watering', source: 'watering', reward_day: null, created_at: '2026-09-29T12:00:00.000Z' },
      { id: 'gift-2', kind: 'watering', source: 'watering', reward_day: null, created_at: '2026-09-29T12:00:00.000Z' },
    ]);
    snapshot.passive.pending_leaves = [
      { id: 'leaf-1', tone: 'common', created_at: '2026-09-29T12:00:00.000Z' },
      { id: 'leaf-2', tone: 'golden', created_at: '2026-09-29T12:01:00.000Z' },
    ];
    snapshot.collected = { leaves: 1234, golden_leaves: 56, gifts: 7 };
    mocks.getHome.mockResolvedValue(snapshot);

    render(<MemoryRouter><MyPlantPage /></MemoryRouter>);

    const summary = await screen.findByRole('region', { name: 'Histórico desta árvore' });
    expect(within(summary).getByText('1234')).toBeInTheDocument();
    expect(within(summary).getByText('56')).toBeInTheDocument();
    expect(within(summary).getByText('7')).toBeInTheDocument();
    expect(within(summary).getByText('Folhas coletadas')).toBeInTheDocument();
    expect(within(summary).getByText('Folhas douradas')).toBeInTheDocument();
    expect(within(summary).getByText('Presentes abertos')).toBeInTheDocument();
  });

  it('confirms one notification action despite snapshot refresh and unavailable local cache', async () => {
    const initialSnapshot = makeSnapshot(0);
    const confirmedSnapshot = makeSnapshot(250);
    mocks.getHome.mockResolvedValue(initialSnapshot);
    mocks.water.mockResolvedValue({
      status: 'watered',
      amount_ml: 250,
      growth_advanced: false,
      snapshot: confirmedSnapshot,
    });
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('storage is unavailable', 'QuotaExceededError');
    });

    render(
      <MemoryRouter initialEntries={['/myplant?notification_action=water&occurrence_key=qa-water-occurrence']}>
        <MyPlantPage />
        <LocationProbe />
      </MemoryRouter>,
    );

    await waitFor(() => expect(screen.getByTestId('water-ml')).toHaveTextContent('250'));
    await waitFor(() => expect(screen.getByTestId('water-action-query')).toHaveTextContent('cleared'));
    await act(async () => new Promise((resolve) => window.setTimeout(resolve, 40)));

    expect(mocks.water).toHaveBeenCalledTimes(1);
    expect(mocks.water).toHaveBeenCalledWith(
      '00000000-0000-4000-8000-000000000001',
      250,
      undefined,
    );
    expect(screen.getByTestId('feedbacks')).toHaveTextContent('+250 ml');
    expect(screen.getByTestId('feedbacks')).not.toHaveTextContent('Não foi possível confirmar a rega');
    expect(setItem).toHaveBeenCalled();
    setItem.mockRestore();
  });

  it('shows one 500 ml confirmation for one watering under StrictMode and repeated input', async () => {
    localStorage.setItem('evolyn:myplant-intro:v3:synthetic-qa', 'seen');
    mocks.getHome.mockResolvedValue(makeSnapshot(0));
    mocks.water.mockResolvedValue({
      status: 'watered',
      amount_ml: 500,
      growth_advanced: false,
      snapshot: makeSnapshot(500),
    });

    render(<StrictMode><MemoryRouter><MyPlantPage /></MemoryRouter></StrictMode>);
    const waterButton = await screen.findByRole('button', { name: 'Regar 500 ml QA' });
    fireEvent.click(waterButton);
    fireEvent.click(waterButton);

    await waitFor(() => expect(screen.getByTestId('water-ml')).toHaveTextContent('500'));
    expect(mocks.water).toHaveBeenCalledExactlyOnceWith(expect.any(String), 500, undefined);
    expect(screen.getByTestId('feedbacks')).toHaveTextContent(/^\+500 ml$/);
  });

  it('opens a persistent gift from the server receipt and shows the actual reward amounts', async () => {
    vi.spyOn(window, 'matchMedia').mockImplementation((query) => ({
      matches: query === '(prefers-reduced-motion: reduce)',
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));
    const gift = { id: 'gift-qa', kind: 'watering' as const, source: 'watering' as const, reward_day: null, created_at: '2026-09-29T12:00:00.000Z' };
    const initialSnapshot = makeSnapshot(250, [gift]);
    const claimedSnapshot = makeSnapshot(250);
    mocks.getHome.mockResolvedValue(initialSnapshot);
    mocks.claimGift.mockResolvedValue({
      status: 'claimed',
      gift,
      reward: { leaves: 17, golden_leaves: 2 },
      rewards: [
        { type: 'leaves', amount: 17 },
        { type: 'golden_leaves', amount: 2 },
        { type: 'xp', amount: 25 },
        { type: 'item', item_id: 'frozen_streak', amount: 1, label: 'Frozen Streak' },
      ],
      snapshot: claimedSnapshot,
      user: { id: 'synthetic-qa', gamificacao: { nivel_xp: 25 } },
      wallet_events: [
        { currency: 'leaves', delta: 17, balanceAfter: 17, source: 'myplant_gift' },
        { currency: 'golden_leaves', delta: 2, balanceAfter: 2, source: 'myplant_gift' },
      ],
    });

    render(<MemoryRouter><MyPlantPage /></MemoryRouter>);
    fireEvent.click(await screen.findByRole('button', { name: 'Abrir presente QA' }));

    expect(mocks.claimGift).not.toHaveBeenCalled();
    expect(screen.queryByText('+17 Folhas')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Abrir presente' }));
    await waitFor(() => expect(mocks.claimGift).toHaveBeenCalledWith('gift-qa', expect.any(String)));
    expect(await screen.findByRole('heading', { name: 'Presente da MyPlant aberto!' })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: '17 Folhas' })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: '2 Folhas Douradas' })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: '25 XP' })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: '1 Frozen Streak' })).toBeInTheDocument();
    expect(mocks.applyUser).not.toHaveBeenCalled();
    const leafFlights: Event[] = [];
    const xpFlights: Event[] = [];
    const walletUpdates: Event[] = [];
    const collect = (target: Event[]) => (event: Event) => target.push(event);
    const onLeaf = collect(leafFlights);
    const onXp = collect(xpFlights);
    const onWallet = collect(walletUpdates);
    window.addEventListener('evolyn:leaf-flight', onLeaf);
    window.addEventListener('abdoria:xp-earned', onXp);
    window.addEventListener('evolyn:wallet-changed', onWallet);
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    expect(mocks.applyUser).toHaveBeenCalledTimes(1);
    expect(leafFlights).toHaveLength(2);
    expect(xpFlights).toHaveLength(1);
    expect(walletUpdates).toHaveLength(2);
    window.removeEventListener('evolyn:leaf-flight', onLeaf);
    window.removeEventListener('abdoria:xp-earned', onXp);
    window.removeEventListener('evolyn:wallet-changed', onWallet);
  });

  it('refreshes an already-claimed gift without replaying reward flights', async () => {
    vi.spyOn(window, 'matchMedia').mockImplementation((query) => ({
      matches: query === '(prefers-reduced-motion: reduce)',
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));
    const gift = { id: 'gift-already-claimed', kind: 'watering' as const, source: 'watering' as const, reward_day: null, created_at: '2026-09-29T12:00:00.000Z' };
    mocks.getHome.mockResolvedValue(makeSnapshot(0, [gift]));
    mocks.claimGift.mockResolvedValue({
      status: 'already_claimed',
      gift,
      reward: { leaves: 17, golden_leaves: 0 },
      snapshot: makeSnapshot(0),
      user: { id: 'synthetic-qa' },
      wallet_events: [],
    });
    const leafFlight = vi.fn();
    window.addEventListener('evolyn:leaf-flight', leafFlight);

    render(<MemoryRouter><MyPlantPage /></MemoryRouter>);
    fireEvent.click(await screen.findByRole('button', { name: 'Abrir presente QA' }));
    fireEvent.click(screen.getByRole('button', { name: 'Abrir presente' }));
    expect(await screen.findByRole('group', { name: '17 Folhas' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));

    expect(mocks.claimGift).toHaveBeenCalledTimes(1);
    expect(mocks.applyUser).toHaveBeenCalledTimes(1);
    expect(leafFlight).not.toHaveBeenCalled();
    window.removeEventListener('evolyn:leaf-flight', leafFlight);
  });

  it('opens a local admin gift preview without calling the claim API or crediting the wallet', async () => {
    vi.spyOn(window, 'matchMedia').mockImplementation((query) => ({
      matches: query === '(prefers-reduced-motion: reduce)',
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));
    mocks.userRole = 'admin';
    mocks.getHome.mockResolvedValue(makeSnapshot(0));
    render(<MemoryRouter><MyPlantPage /></MemoryRouter>);

    fireEvent.click(await screen.findByRole('button', { name: 'Abrir recibo local' }));

    expect(screen.getByRole('heading', { name: 'Mega Plant' })).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: '120 Folhas' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Abrir presente' }));
    expect(await screen.findByRole('heading', { name: 'Mega Plant aberto!' })).toBeInTheDocument();
    expect(screen.getByText('Prévia local · sem gravação')).toBeInTheDocument();
    expect(screen.getByText('Recompensa 1 de 4')).toBeInTheDocument();
    expect(screen.getByRole('group', { name: /Recompensa 1 de 4: 120 Folhas/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Próximo item' }));
    expect(screen.getByRole('group', { name: /Recompensa 2 de 4: 2 Folhas Douradas/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Próximo item' }));
    expect(screen.getByRole('group', { name: /Recompensa 3 de 4: 25 XP/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Próximo item' }));
    expect(screen.getByRole('group', { name: /Recompensa 4 de 4: 1 Frozen Streak/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Ver resumo' }));
    expect(screen.getByText('Prévia local: nenhuma recompensa foi gravada.')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Recompensas' })).toHaveTextContent('120');
    expect(screen.getByRole('region', { name: 'Recompensas' })).toHaveTextContent('Frozen Streak');
    expect(mocks.claimGift).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    expect(mocks.claimGift).not.toHaveBeenCalled();
    expect(mocks.applyUser).not.toHaveBeenCalled();
  });
});
