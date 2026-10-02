import { useEffect, useState } from 'react';
import { MYPLANT_FREE_BOOST_MULTIPLIER, type PlantBoostState } from '@shared/myplant';
import { LottieView } from '@/components/ui/LottieView';
import { useLottieAsset } from '@/hooks/useLottieAsset';
import { successHaptic } from '@/lib/platform/native-runtime';
import { playClick, playSuccess } from '@/lib/sounds';
import { clearLegacyLocalBoostState, getBeeBoostRemainingMs } from './bee-boost';

const BEE_LOTTIE_URL = '/media/myplant/environment/Flying-Bee.json';

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
    : false;
}

interface Props {
  boost: PlantBoostState;
  disabled?: boolean;
  onActivate: () => Promise<{ status: string } | undefined> | { status: string } | undefined;
  onActiveChange: (active: boolean) => void;
}

function formatRemaining(ms: number): string {
  const total = Math.ceil(ms / 1000);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

export function BeeBoostButton({ boost, disabled = false, onActivate, onActiveChange }: Props) {
  const [remainingMs, setRemainingMs] = useState(() => getBeeBoostRemainingMs(boost.boost_until));
  const [reduceMotion, setReduceMotion] = useState(prefersReducedMotion);
  const beeData = useLottieAsset(BEE_LOTTIE_URL, !reduceMotion);
  const active = remainingMs > 0;

  useEffect(() => {
    clearLegacyLocalBoostState();
    const update = () => {
      const next = getBeeBoostRemainingMs(boost.boost_until);
      setRemainingMs(next);
      onActiveChange(next > 0);
    };
    update();
    const timer = window.setInterval(update, 1_000);
    return () => window.clearInterval(timer);
  }, [boost.boost_until, onActiveChange]);

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setReduceMotion(media.matches);
    media.addEventListener('change', sync);
    return () => media.removeEventListener('change', sync);
  }, []);

  const label = boost.free_used_today ? 'Usado' : `${MYPLANT_FREE_BOOST_MULTIPLIER}× · 15 min grátis`;
  const activate = async () => {
    if (disabled || active || boost.free_used_today) return;
    playClick();
    const result = await onActivate();
    if (result?.status === 'activated') {
      playSuccess();
      void successHaptic();
    }
  };
  return (
    <button
      type="button"
      className={['myplant-bee-fab', active ? 'is-active' : ''].filter(Boolean).join(' ')}
      onClick={() => void activate()}
      disabled={disabled || active || boost.free_used_today}
      aria-pressed={active}
      aria-label={active ? `Boost ${boost.multiplier}× ativo, ${formatRemaining(remainingMs)} restantes` : boost.free_used_today ? 'Boost usado hoje' : 'Ativar boost 2× da abelhinha por 15 minutos'}
      title="Vídeos: 3× por 5 min, até 3 por dia. Anúncios em breve."
    >
      <span className="myplant-bee-fab__icon" aria-hidden="true">
        {reduceMotion || !beeData
          ? <span className="myplant-bee-fab__bee-fallback">🐝</span>
          : <LottieView data={beeData} loop contain />}
      </span>
      <span className="myplant-bee-fab__label"><strong>{active ? formatRemaining(remainingMs) : 'Boost'}</strong><small>{active ? `${boost.multiplier}× ativo` : label}</small></span>
    </button>
  );
}
