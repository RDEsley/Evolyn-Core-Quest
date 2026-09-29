import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { GrowthTrack } from './GrowthTrack';

describe('GrowthTrack gift states', () => {
  it('offers opening a pending gift and labels day 30 as Mega Gift', () => {
    const onOpenGift = vi.fn();
    render(
      <GrowthTrack
        growthDay={30}
        plantAgeLabel="30 dias de vida"
        claimingDay={null}
        onClaim={vi.fn()}
        onOpenGift={onOpenGift}
        rewards={[
          { day: 8, leaves: 18, golden_leaves: 0, status: 'gift_pending' },
          { day: 30, leaves: 120, golden_leaves: 2, status: 'claimable' },
        ]}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Dia 8. presente disponível no jardim, toque para abrir' }));
    expect(onOpenGift).toHaveBeenCalledWith(8, expect.any(HTMLButtonElement));
    expect(screen.getByRole('button', { name: 'Mega Gift. presente liberado, toque para colocar no jardim' })).toBeInTheDocument();
  });
});
