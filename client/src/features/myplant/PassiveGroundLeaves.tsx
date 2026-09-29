import { Leaf } from 'lucide-react';
import type { LeafFlightSpawn } from '@/lib/leaf-flight';

interface Props {
  amount: number;
  goldenAmount?: number;
  busy: boolean;
  onCollect: (origins: LeafFlightSpawn[]) => void;
}

export function PassiveGroundLeaves({ amount, goldenAmount = 0, busy, onCollect }: Props) {
  if (amount <= 0) return null;
  const label = `${amount} ${amount === 1 ? 'Folha' : 'Folhas'}${goldenAmount > 0 ? `, incluindo ${goldenAmount} ${goldenAmount === 1 ? 'Folha Dourada' : 'Folhas Douradas'}` : ''}`;
  return (
    <div className="myplant-ground-leaves" aria-label={`${label} prontas para coletar`}>
      <button
        type="button"
        className="myplant-ground-leaves__action"
        disabled={busy}
        onClick={() => onCollect([])}
        aria-label={`Coletar ${label}`}
      >
        <Leaf size={16} aria-hidden="true" />
        <span>{busy ? 'Colhendo' : 'Colher'}</span>
        <b>{amount.toLocaleString('pt-BR')}</b>
        {goldenAmount > 0 ? <i>{goldenAmount} dourada{goldenAmount === 1 ? '' : 's'}</i> : null}
      </button>
    </div>
  );
}
