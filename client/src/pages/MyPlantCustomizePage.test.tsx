import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PlantHomeSnapshot, PlantSettings } from '@shared/myplant';
import { MyPlantCustomizePage } from './MyPlantCustomizePage';

const mocks = vi.hoisted(() => ({
  getHome: vi.fn(),
  getCatalog: vi.fn(),
  purchaseSlot: vi.fn(),
  rename: vi.fn(),
  updateSettings: vi.fn(),
  applyUser: vi.fn(),
}));

vi.mock('@/lib/api/plant', () => ({
  getMyPlantHome: mocks.getHome,
  getMyPlantPhraseSlotCatalog: mocks.getCatalog,
  purchaseMyPlantPhraseSlot: mocks.purchaseSlot,
  renameMyPlant: mocks.rename,
  updateMyPlantSettings: mocks.updateSettings,
}));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ applyUser: mocks.applyUser }) }));
vi.mock('@/features/myplant/MyPlantScene', () => ({ MyPlantScene: () => <div aria-label="Prévia da árvore" /> }));

const settings = (capacity: number): PlantSettings => ({
  reminders_enabled: false,
  reminder_start: '08:00',
  reminder_end: '20:00',
  reminder_interval_minutes: 180,
  cup_size_ml: 250,
  daily_water_goal_ml: 2_000,
  water_goal_mode: 'standard',
  custom_phrase_capacity: capacity,
  tree_skin_id: 'myplant_tree_classic',
  ground_skin_id: 'myplant_ground_meadow',
  leaf_skin_id: 'myplant_leaves_verdant',
  custom_phrases: ['Vamos crescer juntos'],
});

const snapshot = (plantSettings: PlantSettings) => ({
  plant_id: 'plant-test',
  species: 'sprout_01',
  pot: 'default',
  growth_day: 2,
  stage: 'd2',
  total_water_ml: 0,
  planted_at: '2026-09-01T12:00:00.000Z',
  today: { day_key: '2026-09-29', water_ml: 0, goal_ml: 2_000, percent: 0, growth_awarded: false },
  passive: { accrued_leaves: 0, accrued_golden_leaves: 0, accrued_total: 0, pending_leaves: [], cap: 100, claimable: false, last_generation_at: '2026-09-29T00:00:00.000Z' },
  boost: { active: false, boost_until: null, multiplier: 1, free_used_today: false, rewarded_ads_used: 0, rewarded_ads_remaining: 0, rewarded_ads_available: false, butterfly_available: false, butterfly_next_check_at: null, golden_bonus_pp: 0 },
  display_name: 'Broto de teste',
  level: { level: 1, label: 'Nível 1' },
  settings: plantSettings,
  rewards: [],
  pending_gifts: [],
}) as PlantHomeSnapshot;

describe('MyPlantCustomizePage phrase slots', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getHome.mockResolvedValue(snapshot(settings(5)));
    mocks.getCatalog.mockResolvedValue({
      capacity: 5,
      max_capacity: 15,
      prices: [
        { slot: 6, currency: 'leaves', amount: 5_000 },
        { slot: 7, currency: 'leaves', amount: 7_000 },
      ],
    });
    vi.spyOn(window, 'confirm').mockReturnValue(true);
  });

  it('shows current capacity and applies an idempotent purchase to settings and wallet', async () => {
    const nextSettings = settings(6);
    mocks.purchaseSlot.mockResolvedValue({
      status: 'purchased',
      slot: 6,
      currency: 'leaves',
      amount: 5_000,
      balance_after: 12_000,
      phrase_capacity: 6,
      settings: nextSettings,
      user: { id: 'synthetic-test-user' },
      wallet_event: { currency: 'leaves', delta: -5_000, balanceAfter: 12_000, source: 'myplant_phrase_slot' },
    });

    render(<MemoryRouter><MyPlantCustomizePage /></MemoryRouter>);

    expect(await screen.findByText('1/5')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Liberar espaço 6/ }));

    await waitFor(() => expect(mocks.purchaseSlot).toHaveBeenCalledWith(expect.any(String)));
    expect(await screen.findByText('Novo espaço liberado.')).toBeInTheDocument();
    expect(await screen.findByText('1/6')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Liberar espaço 7/ })).toBeInTheDocument();
    expect(mocks.applyUser).toHaveBeenCalledWith({ id: 'synthetic-test-user' });
  });
});
