import { useEffect, useRef, useState } from 'react';
import { LottieView } from '@/components/ui/LottieView';
import { useLottieAsset } from '@/hooks/useLottieAsset';
import { MYPLANT_BEE_LOTTIE } from './myplant-assets';
import {
  activateBeeBoostFromAd,
  BEE_BOOST_CHANGED_EVENT,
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
  const [returning, setReturning] = useState(false);
  const previousActive = useRef(remainingMs > 0);
  const active = remainingMs > 0;

  useEffect(() => {
    onBoost(isBeeBoostActive());
    const update = () => {
      const next = getBeeBoostRemainingMs();
      setRemainingMs(next);
      onBoost(next > 0);
    };
    const timer = window.setInterval(update, 1_000);
    window.addEventListener(BEE_BOOST_CHANGED_EVENT, update);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener(BEE_BOOST_CHANGED_EVENT, update);
    };
  }, [onBoost]);

  useEffect(() => {
    if (previousActive.current && !active) {
      setReturning(true);
      const timer = window.setTimeout(() => setReturning(false), 760);
      previousActive.current = active;
      return () => window.clearTimeout(timer);
    }
    previousActive.current = active;
    return undefined;
  }, [active]);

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
    <>
      {data && (active || returning) ? (
        <span
          className={`myplant-bee-flight${returning ? ' myplant-bee-flight--returning' : ''}`}
          aria-hidden
        >
          <LottieView data={data} loop={!returning} speed={1.08} contain />
        </span>
      ) : null}
      <button
      type="button"
      className={['myplant-bee-fab', active ? 'is-active' : ''].filter(Boolean).join(' ')}
      onClick={activate}
      aria-label={active ? `Boost ativo, ${formatRemaining(remainingMs)} restantes` : 'Ativar boost da abelhinha'}
    >
      <span className={`myplant-bee-fab__lottie${active || returning ? ' is-vacant' : ''}`} aria-hidden>
        {data && !active && !returning ? <LottieView data={data} loop speed={1} contain /> : null}
      </span>
      <span className="myplant-bee-fab__label">
        <strong>{active ? formatRemaining(remainingMs) : 'Boost'}</strong>
        <small>{active ? '1,5× folhas' : '1× / dia'}</small>
      </span>
      </button>
    </>
  );
}
