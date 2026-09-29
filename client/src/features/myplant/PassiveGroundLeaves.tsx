import type { PlantPendingLeaf } from '@shared/myplant';
import type { LeafFlightSpawn } from '@/lib/leaf-flight';

interface Props {
  leaves: PlantPendingLeaf[];
  busy: boolean;
  raking: boolean;
  selectedCount: number;
  onStartRaking: () => void;
  onCancelRaking: () => void;
  onCollectAll: (leafIds: string[], origins: LeafFlightSpawn[]) => void;
}

export function PassiveGroundLeaves({ leaves, busy, raking, selectedCount, onStartRaking, onCancelRaking, onCollectAll }: Props) {
  if (leaves.length === 0) return null;
  const goldenAmount = leaves.reduce((total, leaf) => total + Number(leaf.tone === 'golden'), 0);
  const label = `${leaves.length} ${leaves.length === 1 ? 'Folha' : 'Folhas'}${goldenAmount > 0 ? `, incluindo ${goldenAmount} ${goldenAmount === 1 ? 'Folha Dourada' : 'Folhas Douradas'}` : ''}`;
  return (
    <div className={['myplant-ground-leaves', raking && 'myplant-ground-leaves--raking'].filter(Boolean).join(' ')}>
      <span className="myplant-ground-leaves__count" aria-hidden="true">{label} no jardim</span>
      <button
        type="button"
        className="myplant-ground-leaves__action"
        disabled={busy}
        aria-label={`Colher ${label} disponíveis. Teclado colhe todas; toque ou mouse ativa o rastelo e colhe somente as folhas varridas.`}
        aria-pressed={raking}
        onClick={(event) => {
          if (raking) onCancelRaking();
          else if (event.detail === 0) onCollectAll(leaves.map((leaf) => leaf.id), []);
          else onStartRaking();
        }}
      >
        <img src="/media/myplant/leaves/leaf-plant-variant-1.png" alt="" aria-hidden="true" />
        <span>{busy ? 'Colhendo' : raking ? 'Cancelar' : 'Colher'}</span>
      </button>
      <span className="myplant-ground-leaves__status" role="status" aria-live="polite">
        {raking ? `Arraste o rastelo sobre as folhas e solte para colher${selectedCount > 0 ? ` · ${selectedCount} selecionadas` : ''}.` : ''}
      </span>
    </div>
  );
}
