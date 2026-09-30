import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PlantHomeSnapshot, PlantSettings } from '@shared/myplant';
import { MyPlantCustomizePage } from './MyPlantCustomizePage';

vi.mock('@/context/confirmation-dialog-context', () => ({ useConfirmation: () => ({ confirmAction: async () => true }) }));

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
  custom_phrases: ['Vamos crescer juntos', 'Um passo por vez', 'Hoje eu floresço', 'Raízes fortes', 'Crescer é viver'],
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
        { slot: 8, currency: 'leaves', amount: 9_000 },
        { slot: 9, currency: 'leaves', amount: 11_000 },
        { slot: 10, currency: 'leaves', amount: 13_000 },
        ...[11, 12, 13, 14, 15].map((slot) => ({ slot, currency: 'golden_leaves', amount: 100 })),
      ],
    });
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

    expect(await screen.findByText('5/5')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Adicionar frase/ }));
    expect(screen.getByText('Desbloquear 6ª frase')).toBeInTheDocument();
    expect(screen.getByText(/5\s000 Folhas/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Desbloquear' }));

    await waitFor(() => expect(mocks.purchaseSlot).toHaveBeenCalledWith(expect.any(String)));
    expect(await screen.findByText('Novo espaço liberado.')).toBeInTheDocument();
    expect(await screen.findByText('5/6')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Adicionar frase/ })).toBeInTheDocument();
    expect(mocks.applyUser).toHaveBeenCalledWith({ id: 'synthetic-test-user' });
  });

  it('enables save actions only after edits and disables them after persistence', async () => {
    mocks.rename.mockResolvedValue({ name: 'Nova árvore' });
    mocks.updateSettings.mockImplementation(async ({ custom_phrases }: { custom_phrases: string[] }) => ({ ...settings(5), custom_phrases }));
    render(<MemoryRouter><MyPlantCustomizePage /></MemoryRouter>);

    const saveName = await screen.findByRole('button', { name: 'Salvar nome' });
    const savePhrases = screen.getByRole('button', { name: 'Salvar frases' });
    expect(saveName).toBeDisabled();
    expect(savePhrases).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'Nova árvore' } });
    expect(saveName).toBeEnabled();
    fireEvent.click(saveName);
    await waitFor(() => expect(saveName).toBeDisabled());
    fireEvent.change(screen.getByLabelText('Frase 1 da árvore'), { target: { value: 'Nova frase' } });
    expect(savePhrases).toBeEnabled();
    fireEvent.click(savePhrases);
    await waitFor(() => expect(savePhrases).toBeDisabled());
  });

  it('shows the server catalog price in golden leaves for slot 11', async () => {
    mocks.getHome.mockResolvedValue(snapshot(settings(10)));
    render(<MemoryRouter><MyPlantCustomizePage /></MemoryRouter>);
    await screen.findByText('5/10');
    for (let index = 5; index < 10; index += 1) fireEvent.click(screen.getByRole('button', { name: /Adicionar frase/ }));
    fireEvent.click(screen.getByRole('button', { name: /Adicionar frase/ }));
    expect(screen.getByText('Desbloquear 11ª frase')).toBeInTheDocument();
    expect(screen.getByText('100 Folhas douradas')).toBeInTheDocument();
  });

  it('marks reset as dirty only when it changes saved phrases and respects the 15 slot limit', async () => {
    const custom = settings(15);
    custom.custom_phrases = Array.from({ length: 15 }, (_, index) => `Mensagem ${index + 1}`);
    mocks.getHome.mockResolvedValue(snapshot(custom));
    render(<MemoryRouter><MyPlantCustomizePage /></MemoryRouter>);

    expect(await screen.findByText('15/15')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Adicionar frase' })).toBeDisabled();
    const savePhrases = screen.getByRole('button', { name: 'Salvar frases' });
    expect(savePhrases).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Restaurar frases padrão' }));
    await waitFor(() => expect(savePhrases).toBeEnabled());
    expect(screen.getByText('4/15')).toBeInTheDocument();
  });

  it('uses the subpage X in the recoverable error state', async () => {
    mocks.getHome.mockRejectedValue(new Error('offline'));
    render(<MemoryRouter><MyPlantCustomizePage /></MemoryRouter>);

    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível abrir a personalização.');
    expect(screen.getByRole('button', { name: 'Voltar para Minha Planta' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Voltar' })).not.toBeInTheDocument();
  });
});
