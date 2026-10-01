import { fireEvent, render, screen } from '@testing-library/react';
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

  it('shows every typed authoritative reward in one receipt before Continue', async () => {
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
    expect(screen.getByRole('group', { name: '100 Folhas' })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: '2 Folhas Douradas' })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: '25 XP' })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: '1 Frozen Streak' })).toBeInTheDocument();
    expect(onContinue).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    expect(onContinue).toHaveBeenCalledTimes(1);
  });
});
