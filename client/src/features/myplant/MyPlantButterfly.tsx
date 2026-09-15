import { useEffect, useState } from 'react';
import { LottieView } from '@/components/ui/LottieView';
import { useLottieAsset } from '@/hooks/useLottieAsset';
import { MYPLANT_BUTTERFLY_LOTTIE } from './myplant-assets';
import {
  BEE_BOOST_DURATION_MS,
  claimButterflyBoost,
  getButterflyOpportunity,
} from './bee-boost';

interface Props {
  onBoost: (active: boolean) => void;
  onMessage: (message: string) => void;
}

export function MyPlantButterfly({ onBoost, onMessage }: Props) {
  const data = useLottieAsset(MYPLANT_BUTTERFLY_LOTTIE, true);
  const [available, setAvailable] = useState(false);

  useEffect(() => {
    const check = () => {
      if (!document.hidden) setAvailable(getButterflyOpportunity().available);
    };
    check();
    const timer = window.setInterval(check, 60_000);
    document.addEventListener('visibilitychange', check);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
    };
  }, []);

  if (!available || !data) return null;

  return (
    <button
      type="button"
      className="myplant-butterfly"
      onClick={() => {
        const result = claimButterflyBoost();
        if (!result) {
          setAvailable(false);
          return;
        }
        setAvailable(false);
        onBoost(true);
        onMessage(`Borboleta encontrada! +${Math.round(BEE_BOOST_DURATION_MS / 60_000)} min de boost`);
      }}
      aria-label="Encontrar a borboleta e ganhar cinco minutos de boost"
    >
      <LottieView data={data} loop speed={0.9} contain />
      <span>Boost surpresa</span>
    </button>
  );
}
