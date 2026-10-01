import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MyPlantGiftOpening } from './MyPlantGiftOpening';

vi.mock('@/components/ui/Modal', () => ({
  Modal: ({ open, children }: { open: boolean; children: React.ReactNode }) => open ? <div role="dialog">{children}</div> : null,
}));
vi.mock('@/hooks/useLottieAsset', () => ({ useLottieAsset: () => null }));

describe('MyPlantGiftOpening', () => {
  afterEach(() => vi.unstubAllGlobals());

  beforeEach(() => {
    vi.stubGlobal('matchMedia', vi.fn(() => ({
      matches: true,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })));
  });

  it('reveals each mega reward before showing the summary and settling once', async () => {
    const onContinue = vi.fn();
    render(
      <MyPlantGiftOpening
        gift={{ id: 'gift-1', kind: 'mega', preview: false }}
        receipt={{
          kind: 'mega',
          rewards: [
            { type: 'leaves', amount: 100 },
            { type: 'golden_leaves', amount: 2 },
            { type: 'xp', amount: 25 },
            { type: 'item', item_id: 'frozen_streak', amount: 1, label: 'Frozen Streak' },
          ],
        }}
        claiming={false}
        error={null}
        onOpen={vi.fn()}
        onContinue={onContinue}
        onClose={vi.fn()}
      />,
    );

    expect(await screen.findByRole('heading', { name: 'Mega Plant aberto!' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Fechar presente' })).not.toBeInTheDocument();

    const itemSequence = [
      ['100 Folhas', 'Próximo item'],
      ['2 Folhas Douradas', 'Próximo item'],
      ['25 XP', 'Próximo item'],
      ['1 Frozen Streak', 'Ver resumo'],
    ] as const;

    for (const [rewardName, nextAction] of itemSequence) {
      const activeReward = screen.getByRole('group', { name: new RegExp(`^Recompensa \\d de 4: ${rewardName}$`) });
      expect(activeReward).toBeInTheDocument();
      expect(within(activeReward).getByText(rewardName.split(' ')[0])).toBeInTheDocument();
      expect(document.querySelector('.myplant-gift-opening__mega-icon')).toBeInTheDocument();
      expect(onContinue).not.toHaveBeenCalled();
      fireEvent.click(screen.getByRole('button', { name: nextAction }));
    }

    expect(screen.queryByRole('group', { name: /^Recompensa \\d de 4:/ })).not.toBeInTheDocument();
    expect(screen.getByText('Resumo das recompensas confirmadas. Continue para ver a coleta.')).toBeInTheDocument();
    const summary = screen.getByRole('region', { name: 'Recompensas' });
    expect(within(summary).getByRole('group', { name: '100 Folhas' })).toBeInTheDocument();
    expect(within(summary).getByRole('group', { name: '2 Folhas Douradas' })).toBeInTheDocument();
    expect(within(summary).getByRole('group', { name: '25 XP' })).toBeInTheDocument();
    expect(within(summary).getByRole('group', { name: '1 Frozen Streak' })).toBeInTheDocument();
    expect(onContinue).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    expect(onContinue).toHaveBeenCalledTimes(1);
  });

  it('keeps regular gifts on the single-receipt flow', async () => {
    const onContinue = vi.fn();
    render(
      <MyPlantGiftOpening
        gift={{ id: 'gift-regular', kind: 'evolution', preview: false }}
        receipt={{ kind: 'evolution', rewards: [{ type: 'leaves', amount: 1 }] }}
        claiming={false}
        error={null}
        onOpen={vi.fn()}
        onContinue={onContinue}
        onClose={vi.fn()}
      />,
    );

    expect(await screen.findByRole('heading', { name: 'Presente da MyPlant aberto!' })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: '1 Folha' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Próximo item' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    expect(onContinue).toHaveBeenCalledTimes(1);
  });
});
