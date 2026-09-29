import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { PlantBoostState } from '@shared/myplant';
import { BeeBoostButton } from './BeeBoostButton';

const mocks = vi.hoisted(() => ({ useLottieAsset: vi.fn() }));
vi.mock('@/hooks/useLottieAsset', () => ({ useLottieAsset: mocks.useLottieAsset }));
vi.mock('@/components/ui/LottieView', () => ({
  LottieView: ({ loop }: { loop: boolean }) => <div data-testid="bee-lottie" data-loop={String(loop)} />,
}));

const boost: PlantBoostState = {
  active: false,
  boost_until: null,
  multiplier: 1,
  free_used_today: false,
  rewarded_ads_used: 0,
  rewarded_ads_remaining: 0,
  rewarded_ads_available: false,
  butterfly_available: false,
  butterfly_next_check_at: null,
  golden_bonus_pp: 0,
};

describe('BeeBoostButton', () => {
  it('uses the restored bee Lottie once as the boost control animation', () => {
    mocks.useLottieAsset.mockReturnValue({ layers: [] });
    render(<BeeBoostButton boost={boost} onActivate={vi.fn()} onActiveChange={vi.fn()} />);

    expect(mocks.useLottieAsset).toHaveBeenCalledWith('/media/myplant/environment/Flying-Bee.json', true);
    expect(screen.getByTestId('bee-lottie')).toHaveAttribute('data-loop', 'true');
    expect(screen.getByRole('button', { name: /Ativar boost 3× da abelhinha/ })).toBeEnabled();
  });

  it('does not load or play motion when reduced motion is enabled', () => {
    const matchMedia = vi.spyOn(window, 'matchMedia').mockImplementation((query: string) => ({
      matches: query.includes('prefers-reduced-motion'),
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(() => false),
    }));
    mocks.useLottieAsset.mockReturnValue(null);
    render(<BeeBoostButton boost={boost} onActivate={vi.fn()} onActiveChange={vi.fn()} />);

    expect(mocks.useLottieAsset).toHaveBeenCalledWith('/media/myplant/environment/Flying-Bee.json', false);
    expect(screen.queryByTestId('bee-lottie')).not.toBeInTheDocument();
    expect(screen.getByText('🐝')).toBeInTheDocument();
    matchMedia.mockRestore();
  });

  it('disables the free control when the daily boost is spent and no ad is available', () => {
    mocks.useLottieAsset.mockReturnValue(null);
    render(<BeeBoostButton boost={{ ...boost, free_used_today: true }} onActivate={vi.fn()} onActiveChange={vi.fn()} />);
    expect(screen.getByRole('button', { name: /Ativar boost 3× da abelhinha/ })).toBeDisabled();
  });
});
