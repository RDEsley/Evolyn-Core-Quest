import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MyPlantInventoryPage } from './MyPlantInventoryPage';

const mocks = vi.hoisted(() => ({
  user: {
    id: 'synthetic-qa',
    inventario: { itens: [] as Array<{ item_id: string; quantidade: number }> },
    preferencias: { frozen_streak_auto_usar: true },
  },
  getCollection: vi.fn(),
  updateMe: vi.fn(),
  applyUser: vi.fn(),
}));

vi.mock('@/lib/api/plant', () => ({ getMyPlantCollection: mocks.getCollection }));
vi.mock('@/lib/api/users', () => ({ updateMe: mocks.updateMe }));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: mocks.user, applyUser: mocks.applyUser }) }));

describe('MyPlantInventoryPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.user.inventario.itens = [];
    mocks.user.preferencias.frozen_streak_auto_usar = true;
    mocks.getCollection.mockResolvedValue({
      skins: [
        { id: 'myplant_tree_ancient', slot: 'tree', name: 'Carvalho antigo', unlocked: true, equipped: false },
        { id: 'myplant_leaves_autumn', slot: 'leaves', name: 'Outono dourado', unlocked: false, equipped: false },
      ],
    });
    mocks.updateMe.mockResolvedValue({ ...mocks.user });
  });

  it('shows Frozen Streak, generic and unknown saved items, and real unlocked MyPlant visuals', async () => {
    mocks.user.inventario.itens = [
      { item_id: 'frozen_streak', quantidade: 2 },
      { item_id: 'energy_drink', quantidade: 1 },
      { item_id: 'legacy_charm_2', quantidade: 4 },
      { item_id: 'mystery-token', quantidade: 1 },
    ];
    render(<MemoryRouter><MyPlantInventoryPage /></MemoryRouter>);

    expect(screen.getByText('Frozen Streak')).toBeInTheDocument();
    expect(screen.getByText('×3')).toBeInTheDocument();
    expect(screen.getByText('Legacy Charm 2')).toBeInTheDocument();
    expect(screen.getByText('Mystery Token')).toBeInTheDocument();
    expect(await screen.findByText('Carvalho antigo')).toBeInTheDocument();
    expect(screen.queryByText('Outono dourado')).not.toBeInTheDocument();
  });

  it('keeps the Frozen Streak automatic-use switch connected to the existing preference', async () => {
    mocks.user.inventario.itens = [{ item_id: 'frozen_streak', quantidade: 1 }];
    render(<MemoryRouter><MyPlantInventoryPage /></MemoryRouter>);

    const toggle = screen.getByRole('switch', { name: 'Uso automático do Frozen Streak' });
    expect(toggle).toHaveAttribute('aria-checked', 'true');
    fireEvent.click(toggle);
    await waitFor(() => expect(mocks.updateMe).toHaveBeenCalledWith({ preferencias: { frozen_streak_auto_usar: false } }));
    expect(mocks.applyUser).toHaveBeenCalled();
  });
});
