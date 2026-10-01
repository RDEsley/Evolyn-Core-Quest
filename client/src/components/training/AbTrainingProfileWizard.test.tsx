import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ShopCatalogItem } from '@/types';
import { AbTrainingProfileWizard } from './AbTrainingProfileWizard';

const mocks = vi.hoisted(() => ({
  getShop: vi.fn(),
  purchaseShopItem: vi.fn(),
  equipShopItem: vi.fn(),
  updateAbTrainingProfileV2: vi.fn(),
  applyUser: vi.fn(),
  previewSfxPack: vi.fn(),
  showGameToast: vi.fn(),
}));

vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({
    user: { id: 'qa-user', cosmeticos: { som_equipado: 'som_classico' } },
    applyUser: mocks.applyUser,
  }),
}));
vi.mock('@/lib/api', () => ({ ...mocks, updateMe: vi.fn() }));
vi.mock('@/lib/game-toast', () => ({ showGameToast: mocks.showGameToast }));
vi.mock('@/lib/wallet-events', () => ({ emitWalletChanged: vi.fn() }));
vi.mock('@/hooks/useLottieAsset', () => ({ useLottieAsset: () => null }));
vi.mock('@/hooks/useEnsureReminderPermission', () => ({
  useEnsureReminderPermission: () => ({
    permission: 'granted', capability: 'granted', canDeliverReminders: true,
    ensureCanEnableReminder: vi.fn(async () => true),
  }),
  reminderPermissionHint: () => null,
}));
vi.mock('@/lib/platform/native-runtime', () => ({
  actionHaptic: vi.fn(), errorHaptic: vi.fn(), selectionHaptic: vi.fn(), successHaptic: vi.fn(),
}));
vi.mock('@/lib/sounds', () => ({
  getSfxPack: () => 'som_classico', playClick: vi.fn(), playPurchase: vi.fn(),
  previewSfxPack: mocks.previewSfxPack, restoreSfxPack: vi.fn(),
  setSfxPack: vi.fn(), setSoundSettings: vi.fn(),
}));

const sound = (id: string, buyable = false): ShopCatalogItem => ({
  id, kind: 'som', nome: id === 'som_classico' ? 'Clássico' : 'Suave',
  descricao: 'Toques curtos', icon: 'zap', raridade: 'comum',
  unlock: buyable ? { tipo: 'moedas', preco_moedas: 50 } : { tipo: 'gratis' },
  desbloqueada: !buyable, equipada: !buyable, pode_comprar: buyable,
  unlock_label: buyable ? '50 Folhas' : 'Disponível',
});

async function reachSoundStep() {
  fireEvent.click(screen.getByRole('button', { name: 'Vamos lá!' }));
  fireEvent.click(screen.getByRole('radio', { name: /Moderado/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
  const days = screen.getByLabelText('Dias de treino');
  fireEvent.click(within(days).getByRole('button', { name: 'Seg' }));
  fireEvent.click(within(days).getByRole('button', { name: 'Qua' }));
  fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
  await screen.findByRole('radio', { name: /Clássico/ });
}

describe('AbTrainingProfileWizard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getShop.mockResolvedValue({ sons: [sound('som_classico'), sound('som_suave', true)], abdoria: 100 });
    mocks.purchaseShopItem.mockResolvedValue({ user: { id: 'qa-user' }, abdoria_gasta: 50 });
    mocks.updateAbTrainingProfileV2.mockResolvedValue({ id: 'qa-user' });
  });

  it('purchases a locked pack in the wizard while preserving the chosen week', async () => {
    const onReady = vi.fn();
    const onClose = vi.fn();
    render(<AbTrainingProfileWizard open firstVisit onReady={onReady} onClose={onClose} />);
    await reachSoundStep();
    mocks.getShop.mockResolvedValue({
      sons: [sound('som_classico'), { ...sound('som_suave', true), desbloqueada: true, pode_comprar: false }],
      abdoria: 50,
    });
    fireEvent.click(screen.getByRole('button', { name: 'Comprar Suave por 50 Folhas' }));
    const confirmation = await screen.findByRole('alertdialog', { name: /Confirmar compra/ });
    fireEvent.click(within(confirmation).getByRole('button', { name: 'Desbloquear' }));
    await waitFor(() => expect(mocks.purchaseShopItem).toHaveBeenCalledWith('som_suave'));
    await waitFor(() => expect(mocks.previewSfxPack).toHaveBeenCalledWith('som_suave'));
    expect(screen.getByRole('radio', { name: /Suave/ })).toHaveAttribute('aria-checked', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Voltar' }));
    expect(within(screen.getByLabelText('Dias de treino')).getByRole('button', { name: 'Seg' })).toHaveAttribute('aria-pressed', 'true');
    expect(within(screen.getByLabelText('Dias de treino')).getByRole('button', { name: 'Qua' })).toHaveAttribute('aria-pressed', 'true');
    expect(onClose).not.toHaveBeenCalled();
  });

  it('does not select or announce an unlocked pack when purchase fails', async () => {
    mocks.purchaseShopItem.mockRejectedValueOnce(new Error('Saldo insuficiente'));
    render(<AbTrainingProfileWizard open firstVisit />);
    await reachSoundStep();
    fireEvent.click(screen.getByRole('button', { name: 'Comprar Suave por 50 Folhas' }));
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Desbloquear' }));
    await waitFor(() => expect(mocks.showGameToast).toHaveBeenCalledWith('Saldo insuficiente', { variant: 'error' }));
    expect(mocks.previewSfxPack).not.toHaveBeenCalled();
    expect(mocks.applyUser).not.toHaveBeenCalled();
  });

  it('finishes first setup through onReady without calling the stale cancel callback', async () => {
    const onReady = vi.fn();
    const onClose = vi.fn();
    render(<AbTrainingProfileWizard open firstVisit onReady={onReady} onClose={onClose} />);
    await reachSoundStep();
    fireEvent.click(screen.getByRole('radio', { name: /Clássico/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Começar' }));
    await waitFor(() => expect(onReady).toHaveBeenCalledOnce());
    expect(onClose).not.toHaveBeenCalled();
    expect(mocks.updateAbTrainingProfileV2).toHaveBeenCalledWith(expect.objectContaining({ training_days: [1, 3] }));
  });
});
