import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PlantBoostState } from '@shared/myplant';
import { BeeBoostButton } from './BeeBoostButton';

const mocks = vi.hoisted(() => ({ useLottieAsset: vi.fn(), playClick: vi.fn(), playSuccess: vi.fn(), successHaptic: vi.fn() }));
vi.mock('@/hooks/useLottieAsset', () => ({ useLottieAsset: mocks.useLottieAsset }));
vi.mock('@/lib/sounds', () => ({ playClick: mocks.playClick, playSuccess: mocks.playSuccess }));
vi.mock('@/lib/platform/native-runtime', () => ({ successHaptic: mocks.successHaptic }));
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
  beforeEach(() => vi.clearAllMocks());

  it('uses the restored bee Lottie once as the boost control animation', () => {
    mocks.useLottieAsset.mockReturnValue({ layers: [] });
    render(<BeeBoostButton boost={boost} onActivate={vi.fn()} onActiveChange={vi.fn()} />);

    expect(mocks.useLottieAsset).toHaveBeenCalledWith('/media/myplant/environment/Flying-Bee.json', true);
    expect(screen.getByTestId('bee-lottie')).toHaveAttribute('data-loop', 'true');
    expect(screen.getByRole('button', { name: /Ativar boost 2× da abelhinha/ })).toBeEnabled();
    expect(screen.getByText('2× · 15 min grátis')).toBeInTheDocument();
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

  it('plays click and success once only after server activation', async () => {
    const onActivate = vi.fn().mockResolvedValue({ status: 'activated' });
    mocks.useLottieAsset.mockReturnValue(null);
    render(<BeeBoostButton boost={boost} onActivate={onActivate} onActiveChange={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: /Ativar boost/ }));

    await waitFor(() => expect(onActivate).toHaveBeenCalledOnce());
    expect(mocks.playClick).toHaveBeenCalledOnce();
    expect(mocks.playSuccess).toHaveBeenCalledOnce();
    expect(mocks.successHaptic).toHaveBeenCalledOnce();
  });

  it.each(['already_active', 'free_already_used', 'error'])('does not play success for %s', async (status) => {
    mocks.useLottieAsset.mockReturnValue(null);
    render(<BeeBoostButton boost={boost} onActivate={vi.fn().mockResolvedValue({ status })} onActiveChange={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: /Ativar boost/ }));

    await waitFor(() => expect(mocks.playClick).toHaveBeenCalledOnce());
    expect(mocks.playSuccess).not.toHaveBeenCalled();
    expect(mocks.successHaptic).not.toHaveBeenCalled();
  });

  it('disables the free control when the daily boost is spent and no ad is available', () => {
    mocks.useLottieAsset.mockReturnValue(null);
    render(<BeeBoostButton boost={{ ...boost, free_used_today: true }} onActivate={vi.fn()} onActiveChange={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Boost usado hoje' })).toBeDisabled();
    expect(screen.getByText('Usado')).toBeInTheDocument();
  });
});
