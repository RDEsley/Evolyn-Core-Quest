import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MyPlantInventoryPage } from './MyPlantInventoryPage';

const mocks = vi.hoisted(() => ({
  user: null as Record<string, unknown> | null,
  applyUser: vi.fn(),
  getCollection: vi.fn(),
  claimGift: vi.fn(),
  updateMe: vi.fn(),
}));

vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: mocks.user, applyUser: mocks.applyUser }) }));
vi.mock('@/lib/api/plant', () => ({ getMyPlantCollection: mocks.getCollection, claimMyPlantGift: mocks.claimGift }));
vi.mock('@/features/myplant/MyPlantGiftOpening', () => ({ MyPlantGiftOpening: ({ gift, onOpen, receipt }: { gift: unknown; onOpen: () => void; receipt: unknown }) => gift ? <div><button onClick={onOpen}>Abrir agora</button>{receipt ? <p>Presente confirmado</p> : null}</div> : null }));
vi.mock('@/lib/api/users', () => ({ updateMe: mocks.updateMe }));

describe('MyPlantInventoryPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.user = {
      inventario: { itens: [
        { item_id: 'energy_drink', quantidade: 1 },
        { item_id: 'frozen_streak', quantidade: 2 },
        { item_id: 'mystic_seed', quantidade: 3 },
      ] },
      preferencias: { frozen_streak_auto_usar: true },
    };
    mocks.getCollection.mockResolvedValue({ skins: [
      { id: 'myplant_tree_spring', slot: 'tree', name: 'Copa de Primavera', unlocked: true, equipped: false },
    ] });
    mocks.updateMe.mockResolvedValue({ id: 'synthetic-qa', preferencias: { frozen_streak_auto_usar: false } });
  });

  it('keeps legacy and unknown inventory items visible and preserves automatic Frozen Streak use', async () => {
    render(<MemoryRouter><MyPlantInventoryPage /></MemoryRouter>);

    expect(await screen.findByText('Frozen Streak')).toBeInTheDocument();
    expect(screen.getByText('Mystic Seed')).toBeInTheDocument();
    const frozenItem = screen.getByRole('heading', { name: 'Frozen Streak' }).closest('article');
    expect(frozenItem).not.toBeNull();
    expect(within(frozenItem!).getByText('×3')).toBeInTheDocument();

    const autoUse = screen.getByRole('switch', { name: 'Uso automático do Frozen Streak' });
    expect(autoUse).toBeChecked();
    fireEvent.click(autoUse);
    await waitFor(() => expect(mocks.updateMe).toHaveBeenCalledWith({ preferencias: { frozen_streak_auto_usar: false } }));
    expect(mocks.applyUser).toHaveBeenCalledWith({ id: 'synthetic-qa', preferencias: { frozen_streak_auto_usar: false } });
  });

  it('lists real unlocked MyPlant skins from the collection instead of a parallel accessory catalog', async () => {
    render(<MemoryRouter><MyPlantInventoryPage /></MemoryRouter>);

    expect(await screen.findByText('Copa de Primavera')).toBeInTheDocument();
    expect(screen.getByText('Árvore')).toBeInTheDocument();
  });
  it('opens inactive and overflow gifts, then refreshes newly unlocked cosmetics', async () => {
    mocks.getCollection.mockResolvedValueOnce({ skins: [], pending_gifts: [{ id: 'overflow', plant_id: 'stored-tree', plant_name: 'Carvalho guardado', kind: 'evolution', reward_day: 10, ground_slot: null }] }).mockResolvedValue({ skins: [{ id: 'myplant_leaves_red', slot: 'leaves', name: 'Rubra', unlocked: true }], pending_gifts: [] });
    mocks.claimGift.mockResolvedValue({ user: { id: 'synthetic-qa' }, rewards: [{ type: 'plant_cosmetic', item_id: 'myplant_leaves_red', amount: 1, label: 'Rubra' }] });
    render(<MemoryRouter><MyPlantInventoryPage /></MemoryRouter>);
    fireEvent.click((await screen.findByText('Carvalho guardado')).closest('button')!);
    fireEvent.click(screen.getByRole('button', { name: 'Abrir agora' }));
    fireEvent.click(screen.getByRole('button', { name: 'Abrir agora' }));
    expect(await screen.findByText('Presente confirmado')).toBeInTheDocument();
    expect(mocks.claimGift).toHaveBeenCalledTimes(1);
    expect(await screen.findByText('Rubra')).toBeInTheDocument();
    expect(screen.queryByText('Carvalho guardado')).toBeNull();
  });
});
