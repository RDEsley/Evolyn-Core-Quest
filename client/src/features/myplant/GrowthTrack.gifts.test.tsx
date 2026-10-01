import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { GrowthTrack } from './GrowthTrack';

describe('GrowthTrack gift states', () => {
  it('shows the normal gifts on days 10 and 20 and the Mega Plant on day 30', () => {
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
          { day: 10, leaves: 35, golden_leaves: 0, status: 'locked' },
          { day: 20, leaves: 60, golden_leaves: 0, status: 'claimable' },
          { day: 30, leaves: 120, golden_leaves: 2, status: 'claimed' },
        ]}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Dia 8. presente disponível no jardim, toque para abrir' }));
    expect(onOpenGift).toHaveBeenCalledWith(8, expect.any(HTMLButtonElement));
    const day10 = screen.getByRole('button', { name: 'Presente do dia 10. presente bloqueado' });
    expect(day10).toHaveAttribute('data-reward-kind', 'gift');
    expect(day10).toHaveClass('myplant-growth-day--locked');
    const day20 = screen.getByRole('button', { name: 'Presente do dia 20. presente liberado, toque para colocar no jardim' });
    expect(day20).toHaveAttribute('data-reward-kind', 'gift');
    expect(day20).toHaveClass('myplant-growth-day--claimable');
    const day30 = screen.getByRole('button', { name: 'Mega Plant. presente aberto' });
    expect(day30).toHaveAttribute('data-reward-kind', 'mega');
    expect(day30).toHaveClass('myplant-growth-day--claimed');
  });
});
