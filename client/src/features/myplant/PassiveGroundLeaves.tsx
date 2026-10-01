import type { PlantPendingLeaf } from '@shared/myplant';
import type { LeafFlightSpawn } from '@/lib/leaf-flight';
import { playClick } from '@/lib/sounds';

interface Props {
  leaves: PlantPendingLeaf[];
  busy: boolean;
  disabled?: boolean;
  raking: boolean;
  selectedCount: number;
  onStartRaking: () => void;
  onCancelRaking: () => void;
  onCollectAll: (leafIds: string[], origins: LeafFlightSpawn[]) => void;
}

export function PassiveGroundLeaves({ leaves, busy, disabled = false, raking, selectedCount, onStartRaking, onCancelRaking, onCollectAll }: Props) {
  if (leaves.length === 0) return null;
  const goldenAmount = leaves.reduce((total, leaf) => total + Number(leaf.tone === 'golden'), 0);
  const label = `${leaves.length} ${leaves.length === 1 ? 'Folha' : 'Folhas'}${goldenAmount > 0 ? `, incluindo ${goldenAmount} ${goldenAmount === 1 ? 'Folha Dourada' : 'Folhas Douradas'}` : ''}`;
  return (
    <div className={['myplant-ground-leaves', raking && 'myplant-ground-leaves--raking'].filter(Boolean).join(' ')}>
      <button
        type="button"
        className="myplant-ground-leaves__action"
        disabled={busy || disabled}
        aria-label={`Colher ${label} disponíveis. Teclado colhe todas; toque ou mouse ativa o rastelo e colhe somente as folhas varridas.`}
        aria-pressed={raking}
        onClick={(event) => {
          if (raking) {
            playClick();
            onCancelRaking();
          }
          else if (event.detail === 0) onCollectAll(leaves.map((leaf) => leaf.id), []);
          else {
            playClick();
            onStartRaking();
          }
        }}
      >
        {raking ? <svg className="myplant-ground-leaves__rake" viewBox="0 0 56 56" aria-hidden="true"><path d="M13 9 40 36" /><path d="m31 37 13-13M35 41l13-13M39 45l13-13" /><path d="m29 34 15 15" /></svg> : <img src="/media/myplant/leaves/leaf-plant-variant-1.png" alt="" aria-hidden="true" />}
        <span>{busy ? 'Colhendo' : raking ? 'Guardar rastelo' : 'Colher'}</span>
      </button>
      <span className="myplant-ground-leaves__status" role="status" aria-live="polite">
        {raking ? `Segure e arraste sobre as folhas${selectedCount > 0 ? ` · ${selectedCount}` : ''}` : ''}
      </span>
    </div>
  );
}
