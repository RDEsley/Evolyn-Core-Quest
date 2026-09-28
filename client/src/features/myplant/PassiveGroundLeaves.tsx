import { useEffect, useRef, useState } from 'react';
import {
  captureGroundLeafSpawns,
  type LeafFlightSpawn,
} from '@/lib/leaf-flight';
import { selectionHaptic, successHaptic } from '@/lib/platform/native-runtime';
import { playLeafCollect } from '@/lib/sounds/engine';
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

type RenderLeaf = GroundLeafSpot & { phase: 'falling' | 'rest' | 'collecting' };

interface Props {
  amount: number;
  goldenAmount?: number;
  busy: boolean;
  onCollect: (origins: LeafFlightSpawn[]) => void;
}

const IDLE_FINISH_MS = 1_000;
const POP_FINISH_MS = 260;
const MAX_HARVEST_MS = 4_000;

function buildLeaf(
  slot: number,
  salt: number,
  tone: 'green' | 'golden',
  falling: boolean,
): RenderLeaf {
  const preferPlatform = ((salt * 17) % 100) > 48;
  const spot = spotForSlot(slot, salt, MYPLANT_LEAF_GREEN_VARIANTS.length, {
    golden: tone === 'golden',
    preferPlatform,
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
  const [harvesting, setHarvesting] = useState(false);
  const [combo, setCombo] = useState(0);
  const layerRef = useRef<HTMLDivElement | null>(null);
  const leavesRef = useRef<RenderLeaf[]>([]);
  const bucketsRef = useRef<LeafDropBuckets>({ ...EMPTY_LEAF_BUCKETS });
  const saltRef = useRef(0);
  const idleTimerRef = useRef<number | undefined>(undefined);
  const maxHarvestTimerRef = useRef<number | undefined>(undefined);
  const finishTimerRef = useRef<number | undefined>(undefined);
  const comboResetTimerRef = useRef<number | undefined>(undefined);
  const harvestStartedRef = useRef(false);
  const finishingRef = useRef(false);
  const originsRef = useRef<LeafFlightSpawn[]>([]);
  const comboRef = useRef(0);
  const reduceMotion = useRef(
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );

  const syncLeaves = (next: RenderLeaf[]) => {
    leavesRef.current = next;
    setLeaves(next);
  };

  useEffect(() => {
    if (saltRef.current === 0) {
      saltRef.current = 1 + Math.floor(Math.random() * 10_000);
    }
  }, []);

  useEffect(() => {
    bucketsRef.current = syncLeafDropBuckets(amount, bucketsRef.current, undefined, goldenAmount);
    const plan = visualSpritePlan(bucketsRef.current);

    if (amount <= 0 || (plan.greenCount === 0 && plan.goldenCount === 0)) {
      if (idleTimerRef.current !== undefined) window.clearTimeout(idleTimerRef.current);
      if (maxHarvestTimerRef.current !== undefined) window.clearTimeout(maxHarvestTimerRef.current);
      if (finishTimerRef.current !== undefined) window.clearTimeout(finishTimerRef.current);
      if (comboResetTimerRef.current !== undefined) window.clearTimeout(comboResetTimerRef.current);
      harvestStartedRef.current = false;
      finishingRef.current = false;
      originsRef.current = [];
      setHarvesting(false);
      setCombo(0);
      comboRef.current = 0;
      syncLeaves([]);
      return;
    }

    const falling = !reduceMotion.current;
    const current = leavesRef.current;
    const next: RenderLeaf[] = [];

    const reuseOrCreate = (tone: 'green' | 'golden', count: number) => {
      const pool = current.filter((leaf) => leaf.tone === tone);
      for (let index = 0; index < count; index += 1) {
        const existing = pool[index];
        if (existing) {
          const refreshed = buildLeaf(existing.slot, existing.slot * 131 + 17, tone, false);
          next.push({ ...refreshed, id: existing.id, phase: existing.phase === 'falling' ? 'falling' : 'rest' });
          continue;
        }
        saltRef.current += 1 + Math.floor(Math.random() * 17);
        next.push(buildLeaf(next.length, saltRef.current, tone, falling));
      }
    };

    reuseOrCreate('green', plan.greenCount);
    reuseOrCreate('golden', plan.goldenCount);
    syncLeaves(next);
  }, [amount, goldenAmount]);

  const fallingKey = leaves
    .filter((leaf) => leaf.phase === 'falling')
    .map((leaf) => `${leaf.id}:${leaf.fallDurationMs}`)
    .join('|');

  useEffect(() => {
    if (!fallingKey) return undefined;
    const durations = fallingKey.split('|').map((part) => Number(part.split(':')[1] || 0));
    const wait = Math.max(0, ...durations) + 480;
    const timer = window.setTimeout(() => {
      syncLeaves(leavesRef.current.map((leaf) =>
        leaf.phase === 'falling' ? { ...leaf, phase: 'rest' as const } : leaf,
      ));
    }, wait);
    return () => window.clearTimeout(timer);
  }, [fallingKey]);

  useEffect(() => () => {
    if (idleTimerRef.current !== undefined) window.clearTimeout(idleTimerRef.current);
    if (maxHarvestTimerRef.current !== undefined) window.clearTimeout(maxHarvestTimerRef.current);
    if (finishTimerRef.current !== undefined) window.clearTimeout(finishTimerRef.current);
    if (comboResetTimerRef.current !== undefined) window.clearTimeout(comboResetTimerRef.current);
  }, []);

  const scheduleFinish = () => {
    if (!harvestStartedRef.current || finishingRef.current) return;
    if (idleTimerRef.current !== undefined) window.clearTimeout(idleTimerRef.current);
    idleTimerRef.current = window.setTimeout(() => finishHarvest(), IDLE_FINISH_MS);
  };

  const finishHarvest = () => {
    if (!harvestStartedRef.current || finishingRef.current) return;
    finishingRef.current = true;
    if (idleTimerRef.current !== undefined) window.clearTimeout(idleTimerRef.current);
    if (maxHarvestTimerRef.current !== undefined) window.clearTimeout(maxHarvestTimerRef.current);
    void successHaptic();
    finishTimerRef.current = window.setTimeout(() => {
      const origins = originsRef.current;
      harvestStartedRef.current = false;
      finishingRef.current = false;
      originsRef.current = [];
      if (comboResetTimerRef.current !== undefined) window.clearTimeout(comboResetTimerRef.current);
      comboResetTimerRef.current = undefined;
      comboRef.current = 0;
      setCombo(0);
      setHarvesting(false);
      syncLeaves(leavesRef.current.map((leaf) => ({ ...leaf, phase: 'rest' as const })));
      onCollect(origins);
      finishTimerRef.current = undefined;
    }, POP_FINISH_MS);
  };

  const beginHarvest = () => {
    if (busy || harvestStartedRef.current || leavesRef.current.length === 0) return false;
    harvestStartedRef.current = true;
    originsRef.current = captureGroundLeafSpawns(layerRef.current);
    setHarvesting(true);
    maxHarvestTimerRef.current = window.setTimeout(() => finishHarvest(), MAX_HARVEST_MS);
    scheduleFinish();
    return true;
  };

  const collectLeaf = (id: string) => {
    if (busy || finishingRef.current) return;
    const target = leavesRef.current.find((leaf) => leaf.id === id);
    if (!target || target.phase === 'collecting') return;
    beginHarvest();
    const nextCombo = comboRef.current + 1;
    comboRef.current = nextCombo;
    setCombo(nextCombo);
    if (comboResetTimerRef.current !== undefined) window.clearTimeout(comboResetTimerRef.current);
    comboResetTimerRef.current = window.setTimeout(() => {
      comboRef.current = 0;
      setCombo(0);
      comboResetTimerRef.current = undefined;
    }, 900);
    syncLeaves(leavesRef.current.map((leaf) =>
      leaf.id === id ? { ...leaf, phase: 'collecting' as const } : leaf,
    ));
    void selectionHaptic();
    playLeafCollect(target.tone === 'golden' ? 'golden' : 'leaf');

    const remaining = leavesRef.current.some((leaf) => leaf.phase !== 'collecting');
    if (!remaining) {
      if (finishTimerRef.current !== undefined) window.clearTimeout(finishTimerRef.current);
      finishTimerRef.current = window.setTimeout(() => finishHarvest(), POP_FINISH_MS);
      return;
    }
    scheduleFinish();
  };

  const collectAtPoint = (clientX: number, clientY: number) => {
    if (!harvesting || typeof document === 'undefined') return;
    const node = document.elementFromPoint?.(clientX, clientY)?.closest<HTMLElement>('[data-leaf-id]');
    if (!node || !layerRef.current?.contains(node)) return;
    const id = node.dataset.leafId;
    if (id) collectLeaf(id);
  };

  if (amount <= 0 || leaves.length === 0) return null;

  const goldenReady = leaves.some((leaf) => leaf.tone === 'golden');
  const comboLabel = combo >= 4 ? 'Colheita perfeita!' : combo > 1 ? `x${combo}` : null;

  return (
    <div
      ref={layerRef}
      className={['myplant-ground-leaves', harvesting ? 'is-harvesting' : ''].filter(Boolean).join(' ')}
      aria-label={`${amount} Folhas prontas para coletar${goldenReady ? ', incluindo Folha dourada' : ''}`}
      onPointerDown={(event) => {
        if (busy) return;
        const target = (event.target as HTMLElement).closest<HTMLElement>('[data-leaf-id]');
        if (!target || !layerRef.current?.contains(target)) return;
        event.preventDefault();
        event.currentTarget.setPointerCapture?.(event.pointerId);
        collectLeaf(target.dataset.leafId || '');
      }}
      onPointerMove={(event) => {
        if (!harvesting || event.buttons === 0) return;
        event.preventDefault();
        collectAtPoint(event.clientX, event.clientY);
      }}
      onPointerUp={() => scheduleFinish()}
      onPointerCancel={() => scheduleFinish()}
    >
      {harvesting ? (
        <span className="myplant-harvest-hint" aria-live="polite">
          {comboLabel ?? 'Toque ou deslize para colher'}
        </span>
      ) : null}
      {leaves.map((leaf) => (
        <button
          key={leaf.id}
          type="button"
          data-leaf-id={leaf.id}
          className={[
            'myplant-ground-leaf',
            `myplant-ground-leaf--${leaf.phase}`,
            leaf.tone === 'golden' ? 'myplant-ground-leaf--golden' : '',
            leaf.onPlatform ? 'myplant-ground-leaf--on-platform' : '',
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
          disabled={busy || leaf.phase === 'collecting'}
          onClick={() => collectLeaf(leaf.id)}
          onAnimationEnd={(event) => {
            if (leaf.phase !== 'falling') return;
            if (event.target !== event.currentTarget) return;
            const name = event.animationName || '';
            if (name && !name.includes('leaf-fall')) return;
            syncLeaves(leavesRef.current.map((item) =>
              item.id === leaf.id ? { ...item, phase: 'rest' as const } : item,
            ));
          }}
          aria-label={leaf.tone === 'golden' ? 'Coletar Folha dourada' : 'Coletar Folha'}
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
