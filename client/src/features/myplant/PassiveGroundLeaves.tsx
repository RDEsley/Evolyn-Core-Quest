import { useEffect, useRef, useState } from 'react';
import {
  MYPLANT_LEAF_GREEN_VARIANTS,
  resolveMyPlantLeafVariant,
} from './myplant-assets';
import {
  MAX_VISUAL_LEAVES,
  spotForSlot,
  visualLeafCount,
  type GroundLeafSpot,
} from './visual-leaves';

type RenderLeaf = GroundLeafSpot & { phase: 'falling' | 'rest' };

interface Props {
  amount: number;
  busy: boolean;
  onCollect: (origin: HTMLElement) => void;
}

export function PassiveGroundLeaves({ amount, busy, onCollect }: Props) {
  const target = visualLeafCount(amount);
  const [leaves, setLeaves] = useState<RenderLeaf[]>([]);
  const saltRef = useRef(0);
  const reduceMotion = useRef(false);
  const timedLeaves = useRef(new Set<string>());

  useEffect(() => {
    reduceMotion.current = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }, []);

  useEffect(() => {
    setLeaves((current) => {
      if (target <= 0) {
        timedLeaves.current.clear();
        return [];
      }
      if (target < current.length) {
        const kept = current.slice(0, target).map((leaf) => ({ ...leaf, phase: 'rest' as const }));
        timedLeaves.current = new Set(kept.map((leaf) => leaf.id));
        return kept;
      }
      if (target === current.length) return current;

      const next = [...current];
      while (next.length < target && next.length < MAX_VISUAL_LEAVES) {
        const slot = next.length;
        saltRef.current += 1;
        const spot = spotForSlot(slot, saltRef.current, MYPLANT_LEAF_GREEN_VARIANTS.length);
        next.push({
          id: `leaf-${slot}-${saltRef.current}`,
          slot,
          ...spot,
          phase: reduceMotion.current ? 'rest' : 'falling',
        });
      }
      return next;
    });
  }, [target]);

  useEffect(() => {
    const falling = leaves.filter(
      (leaf) => leaf.phase === 'falling' && !timedLeaves.current.has(leaf.id),
    );
    if (falling.length === 0) return undefined;

    const timers = falling.map((leaf) => {
      timedLeaves.current.add(leaf.id);
      return window.setTimeout(() => {
        setLeaves((current) =>
          current.map((item) => (item.id === leaf.id ? { ...item, phase: 'rest' } : item)),
        );
      }, leaf.fallDurationMs);
    });

    return () => timers.forEach(window.clearTimeout);
  }, [leaves]);

  if (amount <= 0 || leaves.length === 0) return null;

  return (
    <div className="myplant-ground-leaves" aria-label={`${amount} Folhas prontas para coletar`}>
      {leaves.map((leaf) => (
        <button
          key={leaf.id}
          type="button"
          className={`myplant-ground-leaf myplant-ground-leaf--${leaf.phase}`}
          style={{
            left: `${leaf.xPct}%`,
            bottom: `${leaf.yPct}%`,
            '--leaf-rotate': `${leaf.rotateDeg}deg`,
            '--leaf-scale': leaf.scale,
            '--leaf-origin-x': `${leaf.originXPct}%`,
            '--leaf-fall-ms': `${leaf.fallDurationMs}ms`,
          } as React.CSSProperties}
          disabled={busy}
          onClick={(event) => onCollect(event.currentTarget)}
          aria-label={`Coletar todas as ${amount} Folhas`}
        >
          <img
            src={resolveMyPlantLeafVariant(leaf.tone, leaf.variantIndex)}
            alt=""
            draggable={false}
          />
        </button>
      ))}
    </div>
  );
}
