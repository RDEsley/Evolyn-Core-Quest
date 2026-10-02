import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { GrowthTrack } from './GrowthTrack';

vi.mock('@/hooks/useLottieAsset', () => ({ useLottieAsset: () => null }));

describe('GrowthTrack gift states', () => {
  it('uses direct reward language and leaf icons for common days', () => {
    render(
      <GrowthTrack
        growthDay={30}
        plantAgeLabel="30 dias de vida"
        claimingDay={null}
        onClaim={vi.fn()}
        onOpenGift={vi.fn()}
        rewards={[
          { day: 9, leaves: 18, golden_leaves: 0, status: 'claimable' },
          { day: 10, leaves: 35, golden_leaves: 0, status: 'claimable' },
          { day: 11, leaves: 0, golden_leaves: 1, status: 'claimed' },
          { day: 20, leaves: 60, golden_leaves: 0, status: 'locked' },
          { day: 21, leaves: 24, golden_leaves: 0, status: 'locked' },
          { day: 29, leaves: 42, golden_leaves: 0, status: 'locked' },
          { day: 30, leaves: 120, golden_leaves: 2, status: 'claimable' },
        ]}
      />,
    );

    expect(screen.getByRole('button', { name: 'Dia 9. recompensa pronta, toque para coletar' })).toHaveAttribute('data-reward-kind', 'standard');
    expect(screen.getByRole('button', { name: 'Presente do dia 10. presente liberado, toque para colocar no jardim' })).toHaveAttribute('data-reward-kind', 'gift');
    expect(screen.getByRole('button', { name: 'Dia 11. recompensa coletada' })).toHaveAttribute('data-reward-kind', 'standard');
    expect(screen.getByRole('button', { name: 'Presente do dia 20. presente bloqueado' })).toHaveAttribute('data-reward-kind', 'gift');
    expect(screen.getByRole('button', { name: 'Dia 21. recompensa bloqueada' })).toHaveAttribute('data-reward-kind', 'standard');
    expect(screen.getByRole('button', { name: 'Dia 29. recompensa bloqueada' })).toHaveAttribute('data-reward-kind', 'standard');
    expect(screen.getByRole('button', { name: 'Presente do dia 30. presente liberado, toque para colocar no jardim' })).toHaveAttribute('data-reward-kind', 'mega');
    expect(screen.getByRole('button', { name: 'Dia 9. recompensa pronta, toque para coletar' })).not.toHaveTextContent('Presente');
    for (const day of [10, 20, 30]) {
      const milestone = screen.getByRole('button', { name: new RegExp(`^Presente do dia ${day}\\.`) });
      expect(milestone).toHaveTextContent(new RegExp(`^Dia ${day}$`));
    }
  });

  it('opens a legacy common-day pending gift without changing its compatibility path', () => {
    const onOpenGift = vi.fn();
    render(
      <GrowthTrack
        growthDay={9}
        plantAgeLabel="9 dias de vida"
        claimingDay={null}
        onClaim={vi.fn()}
        onOpenGift={onOpenGift}
        rewards={[{ day: 9, leaves: 18, golden_leaves: 0, status: 'gift_pending' }]}
      />,
    );
    const legacyGift = screen.getByRole('button', { name: 'Presente do dia 9. presente disponível no jardim, toque para abrir' });
    expect(legacyGift).toHaveAttribute('data-reward-kind', 'legacy-gift');
    fireEvent.click(legacyGift);
    expect(onOpenGift).toHaveBeenCalledWith(9, legacyGift);
  });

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

    fireEvent.click(screen.getByRole('button', { name: 'Presente do dia 8. presente disponível no jardim, toque para abrir' }));
    expect(onOpenGift).toHaveBeenCalledWith(8, expect.any(HTMLButtonElement));
    const day10 = screen.getByRole('button', { name: 'Presente do dia 10. presente bloqueado' });
    expect(day10).toHaveAttribute('data-reward-kind', 'gift');
    expect(day10).toHaveClass('myplant-growth-day--locked');
    const day20 = screen.getByRole('button', { name: 'Presente do dia 20. presente liberado, toque para colocar no jardim' });
    expect(day20).toHaveAttribute('data-reward-kind', 'gift');
    expect(day20).toHaveClass('myplant-growth-day--claimable');
    const day30 = screen.getByRole('button', { name: 'Presente do dia 30. presente aberto' });
    expect(day30).toHaveAttribute('data-reward-kind', 'mega');
    expect(day30).toHaveClass('myplant-growth-day--claimed');
  });
});
