import { useEffect, useRef, useState } from 'react';
import {
  captureGroundLeafSpawns,
  type LeafFlightSpawn,
} from '@/lib/leaf-flight';
import {
  MYPLANT_LEAF_GREEN_VARIANTS,
  resolveMyPlantLeafVariant,
} from './myplant-assets';
import {
  EMPTY_LEAF_BUCKETS,
  spotForSlot,
  syncLeafDropBuckets,
  visualSpritePlan,
  type GroundLeafSpot,
  type LeafDropBuckets,
} from './visual-leaves';

type RenderLeaf = GroundLeafSpot & { phase: 'falling' | 'rest' };

interface Props {
  amount: number;
  goldenAmount?: number;
  busy: boolean;
  onCollect: (origins: LeafFlightSpawn[]) => void;
}

function buildLeaf(
  slot: number,
  salt: number,
  tone: 'green' | 'golden',
  falling: boolean,
): RenderLeaf {
  const preferPot = ((salt * 17) % 100) > 48;
  const spot = spotForSlot(slot, salt, MYPLANT_LEAF_GREEN_VARIANTS.length, {
    golden: tone === 'golden',
    preferPot,
  });
  const variantIndex =
    tone === 'golden' ? 0 : Math.abs(salt) % MYPLANT_LEAF_GREEN_VARIANTS.length;
  return {
    id: `leaf-${tone}-${slot}-${salt}`,
    slot,
    ...spot,
    variantIndex,
    tone,
    phase: falling ? 'falling' : 'rest',
  };
}

export function PassiveGroundLeaves({ amount, goldenAmount = 0, busy, onCollect }: Props) {
  const [leaves, setLeaves] = useState<RenderLeaf[]>([]);
  const layerRef = useRef<HTMLDivElement | null>(null);
  const bucketsRef = useRef<LeafDropBuckets>({ ...EMPTY_LEAF_BUCKETS });
  const saltRef = useRef(0);
  const reduceMotion = useRef(
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );

  useEffect(() => {
    if (saltRef.current === 0) {
      saltRef.current = 1 + Math.floor(Math.random() * 10_000);
    }
  }, []);

  useEffect(() => {
    bucketsRef.current = syncLeafDropBuckets(amount, bucketsRef.current, undefined, goldenAmount);
    const plan = visualSpritePlan(bucketsRef.current);

    setLeaves((current) => {
      if (amount <= 0 || (plan.greenCount === 0 && plan.goldenCount === 0)) {
        return [];
      }

      const falling = !reduceMotion.current;
      const next: RenderLeaf[] = [];

      const reuseOrCreate = (tone: 'green' | 'golden', count: number) => {
        const pool = current.filter((leaf) => leaf.tone === tone);
        for (let index = 0; index < count; index += 1) {
          const existing = pool[index];
          if (existing?.phase === 'falling') {
            next.push(existing);
            continue;
          }
          if (existing) {
            // Reancora folhas já pousadas no layout atual (corrige posições antigas no céu).
            const refreshed = buildLeaf(existing.slot, existing.slot * 131 + 17, tone, false);
            next.push({ ...refreshed, id: existing.id, phase: 'rest' });
            continue;
          }
          saltRef.current += 1 + Math.floor(Math.random() * 17);
          next.push(buildLeaf(next.length, saltRef.current, tone, falling));
        }
      };

      reuseOrCreate('green', plan.greenCount);
      reuseOrCreate('golden', plan.goldenCount);
      return next;
    });
  }, [amount, goldenAmount]);

  // Failsafe: se animationend falhar, força pouso após a duração.
  const fallingKey = leaves
    .filter((leaf) => leaf.phase === 'falling')
    .map((leaf) => `${leaf.id}:${leaf.fallDurationMs}`)
    .join('|');

  useEffect(() => {
    if (!fallingKey) return undefined;
    const durations = fallingKey.split('|').map((part) => Number(part.split(':')[1] || 0));
    const wait = Math.max(0, ...durations) + 480;
    const timer = window.setTimeout(() => {
      setLeaves((current) =>
        current.map((leaf) =>
          leaf.phase === 'falling' ? { ...leaf, phase: 'rest' as const } : leaf,
        ),
      );
    }, wait);
    return () => window.clearTimeout(timer);
  }, [fallingKey]);

  if (amount <= 0 || leaves.length === 0) return null;

  const goldenReady = leaves.some((leaf) => leaf.tone === 'golden');

  return (
    <div
      ref={layerRef}
      className="myplant-ground-leaves"
      aria-label={`${amount} Folhas prontas para coletar${goldenReady ? ', incluindo Folha dourada' : ''}`}
    >
      {leaves.map((leaf) => (
        <button
          key={leaf.id}
          type="button"
          className={[
            'myplant-ground-leaf',
            `myplant-ground-leaf--${leaf.phase}`,
            leaf.tone === 'golden' ? 'myplant-ground-leaf--golden' : '',
            leaf.onPot ? 'myplant-ground-leaf--on-pot' : '',
          ]
            .filter(Boolean)
            .join(' ')}
          style={{
            left: `${leaf.xPct}%`,
            bottom: `${leaf.yPct}%`,
            '--leaf-rotate': `${leaf.rotateDeg}deg`,
            '--leaf-scale': leaf.scale,
            '--leaf-origin-x': `${leaf.originXPct}%`,
            '--leaf-fall-ms': `${leaf.fallDurationMs}ms`,
          } as React.CSSProperties}
          disabled={busy}
          onClick={() => {
            // Captura todas as posições na mesa antes do clear otimista remover o DOM.
            const origins = captureGroundLeafSpawns(layerRef.current);
            onCollect(origins);
          }}
          onAnimationEnd={(event) => {
            if (leaf.phase !== 'falling') return;
            if (event.target !== event.currentTarget) return;
            const name = event.animationName || '';
            if (name && !name.includes('leaf-fall')) return;
            setLeaves((current) =>
              current.map((item) =>
                item.id === leaf.id ? { ...item, phase: 'rest' as const } : item,
              ),
            );
          }}
          aria-label={
            leaf.tone === 'golden'
              ? `Coletar Folha dourada e as demais Folhas (${amount})`
              : `Coletar todas as ${amount} Folhas`
          }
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
