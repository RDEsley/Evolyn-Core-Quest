import { useEffect, useState } from 'react';
import { Bug } from 'lucide-react';
import type { PlantBoostState } from '@shared/myplant';
import { clearLegacyLocalBoostState, getBeeBoostRemainingMs } from './bee-boost';

interface Props {
  boost: PlantBoostState;
  disabled?: boolean;
  onActivate: () => void;
  onActiveChange: (active: boolean) => void;
}

function formatRemaining(ms: number): string {
  const total = Math.ceil(ms / 1000);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

export function BeeBoostButton({ boost, disabled = false, onActivate, onActiveChange }: Props) {
  const [remainingMs, setRemainingMs] = useState(() => getBeeBoostRemainingMs(boost.boost_until));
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

  const label = active ? `${formatRemaining(remainingMs)} restantes` : boost.free_used_today ? 'Anúncios em breve' : 'Ativar boost';
  return (
    <button
      type="button"
      className={['myplant-bee-fab', active ? 'is-active' : ''].filter(Boolean).join(' ')}
      onClick={onActivate}
      disabled={disabled || active}
      aria-label={active ? `Boost ativo, ${formatRemaining(remainingMs)} restantes` : 'Ativar boost 3× da abelhinha'}
    >
      <span className="myplant-bee-fab__icon" aria-hidden="true"><Bug size={20} strokeWidth={2.4} /></span>
      <span className="myplant-bee-fab__label"><strong>{active ? formatRemaining(remainingMs) : 'Boost'}</strong><small>{active ? '3× ativo' : label}</small></span>
    </button>
  );
}
