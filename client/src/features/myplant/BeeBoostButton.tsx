import { useEffect, useState } from 'react';
import { LottieView } from '@/components/ui/LottieView';
import { useLottieAsset } from '@/hooks/useLottieAsset';
import { MYPLANT_BEE_LOTTIE } from './myplant-assets';
import {
  activateBeeBoostFromAd,
  getBeeBoostRemainingMs,
  isBeeBoostActive,
  tryActivateFreeBeeBoost,
} from './bee-boost';

interface Props {
  onBoost: (active: boolean) => void;
  onMessage: (message: string) => void;
}

function formatRemaining(ms: number): string {
  const total = Math.ceil(ms / 1000);
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

export function BeeBoostButton({ onBoost, onMessage }: Props) {
  const data = useLottieAsset(MYPLANT_BEE_LOTTIE, true);
  const [remainingMs, setRemainingMs] = useState(() => getBeeBoostRemainingMs());
  const active = remainingMs > 0;

  useEffect(() => {
    onBoost(isBeeBoostActive());
    const timer = window.setInterval(() => {
      const next = getBeeBoostRemainingMs();
      setRemainingMs(next);
      onBoost(next > 0);
    }, 1_000);
    return () => window.clearInterval(timer);
  }, [onBoost]);

  const activate = () => {
    const free = tryActivateFreeBeeBoost();
    if (free.status === 'already_active') {
      onMessage(`Boost ativo · ${formatRemaining(free.remainingMs)}`);
      setRemainingMs(free.remainingMs);
      onBoost(true);
      return;
    }
    if (free.status === 'activated') {
      setRemainingMs(free.remainingMs);
      onBoost(true);
      onMessage('Abelhinha! Folhas 1,5× por 5 min');
      return;
    }
    // Stub de anúncio — libera outro boost no mesmo dia.
    onMessage('Assistindo anúncio…');
    window.setTimeout(() => {
      const fromAd = activateBeeBoostFromAd();
      if (fromAd.status === 'activated') {
        setRemainingMs(fromAd.remainingMs);
        onBoost(true);
        onMessage('Boost renovado com anúncio · 5 min');
      }
    }, 900);
  };

  return (
    <button
      type="button"
      className={['myplant-bee-fab', active ? 'is-active' : ''].filter(Boolean).join(' ')}
      onClick={activate}
      aria-label={active ? `Boost ativo, ${formatRemaining(remainingMs)} restantes` : 'Ativar boost da abelhinha'}
    >
      <span className="myplant-bee-fab__lottie" aria-hidden>
        {data ? <LottieView data={data} loop speed={1} contain /> : null}
      </span>
      <span className="myplant-bee-fab__label">
        <strong>{active ? formatRemaining(remainingMs) : 'Boost'}</strong>
        <small>{active ? '1,5× folhas' : '1× / dia'}</small>
      </span>
    </button>
  );
}
