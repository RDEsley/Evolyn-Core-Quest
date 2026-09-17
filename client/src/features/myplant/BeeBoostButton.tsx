import { useEffect, useRef, useState } from 'react';
import type { PlantBoostState } from '@shared/myplant';
import { LottieView } from '@/components/ui/LottieView';
import { useLottieAsset } from '@/hooks/useLottieAsset';
import { activateMyPlantBoost } from '@/lib/api/plant';
import { MYPLANT_BEE_LOTTIE } from './myplant-assets';
import { clearLegacyLocalBoostState, getBeeBoostRemainingMs } from './bee-boost';

interface Props {
  boost: PlantBoostState;
  onBoost: (active: boolean) => void;
  onMessage: (message: string) => void;
  onRefresh: () => Promise<void>;
}

function formatRemaining(ms: number): string {
  const total = Math.ceil(ms / 1000);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

export function BeeBoostButton({ boost, onBoost, onMessage, onRefresh }: Props) {
  const data = useLottieAsset(MYPLANT_BEE_LOTTIE, true);
  const [remainingMs, setRemainingMs] = useState(() => getBeeBoostRemainingMs(boost.boost_until));
  const [busy, setBusy] = useState(false);
  const [returning, setReturning] = useState(false);
  const previousActive = useRef(boost.active);
  const active = remainingMs > 0;

  useEffect(() => {
    clearLegacyLocalBoostState();
    const update = () => {
      const next = getBeeBoostRemainingMs(boost.boost_until);
      setRemainingMs(next);
      onBoost(next > 0);
    };
    update();
    const timer = window.setInterval(update, 1_000);
    return () => window.clearInterval(timer);
  }, [boost.boost_until, onBoost]);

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

  const activate = async () => {
    if (busy) return;
    if (active) {
      onMessage(`Boost ativo · ${formatRemaining(remainingMs)}`);
      return;
    }
    if (boost.free_used_today) {
      onMessage('Anúncios recompensados estarão disponíveis em breve.');
      return;
    }
    setBusy(true);
    try {
      const result = await activateMyPlantBoost('free', crypto.randomUUID());
      if (result.active) onMessage('Abelhinha! Folhas 3× por 15 min');
      else onMessage('O boost gratuito de hoje já foi usado.');
      await onRefresh();
    } catch {
      onMessage('Não foi possível ativar o boost agora.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      {data && (active || returning) ? <span className={`myplant-bee-flight${returning ? ' myplant-bee-flight--returning' : ''}`} aria-hidden><LottieView data={data} loop={!returning} speed={1.08} contain /></span> : null}
      <button type="button" className={['myplant-bee-fab', active ? 'is-active' : ''].filter(Boolean).join(' ')} onClick={() => void activate()} disabled={busy} aria-label={active ? `Boost ativo, ${formatRemaining(remainingMs)} restantes` : 'Ativar boost da abelhinha'}>
        <span className={`myplant-bee-fab__lottie${active || returning ? ' is-vacant' : ''}`} aria-hidden>{data && !active && !returning ? <LottieView data={data} loop speed={1} contain /> : null}</span>
      <span className="myplant-bee-fab__label"><strong>{active ? formatRemaining(remainingMs) : 'Boost'}</strong><small>{active ? '3× folhas' : boost.free_used_today ? 'Ads em breve' : '15 min grátis'}</small></span>
      </button>
    </>
  );
}
