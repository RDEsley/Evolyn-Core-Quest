import type { GardenSpeciesKey } from '@shared/myplant-catalog';
import { Suspense, useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { lazyWithRecovery } from '@/lib/lazy-with-recovery';
import { observeInertAncestors } from '@/lib/observe-inert-ancestors';
import type { GardenTime, PlantAppearance, PlantExpression, PlantPendingGift, PlantPendingLeaf, PlantStage } from '@shared/myplant';
import type { LeafFlightSpawn } from '@/lib/leaf-flight';
import type { EvolynTreeQuality, EvolynTreeTheme, MyPlantTreeAnchor, MyPlantWorldProps } from './tree3d/tree3d.types';
import { RakeIcon } from './RakeIcon';

const MyPlantWorld = lazyWithRecovery<MyPlantWorldProps>('MyPlantWorld', () => import('./tree3d/MyPlantWorld').then((module) => ({ default: module.MyPlantWorld })));

interface Props {
  species?: GardenSpeciesKey;
  stage: PlantStage;
  growthDay?: number;
  seed?: string;
  theme?: EvolynTreeTheme;
  appearance?: PlantAppearance;
  quality?: EvolynTreeQuality;
  className?: string;
  reaction: PlantExpression;
  waterProgress?: number;
  waterAmountMl?: number;
  pendingLeaves?: PlantPendingLeaf[];
  pendingGifts?: PlantPendingGift[];
  passiveBusy?: boolean;
  giftBusy?: boolean;
  rakeActive?: boolean;
  boostActive?: boolean;
  butterflyAvailable?: boolean;
  onCollectPassive?: (leafIds: string[], origins: LeafFlightSpawn[]) => void;
  onRakeFinished?: () => void;
  onRakeSelectionChange?: (count: number) => void;
  onRakeTouch?: (origins: LeafFlightSpawn[]) => void;
  onRakeCancelled?: () => void;
  onCollectButterfly?: () => void;
  onCollectGift?: (giftId: string, origin: HTMLElement) => void;
  staticRender?: boolean;
  background?: GardenTime;
  cameraOffsetY?: number;
  cameraResetKey?: number;
  cameraFree?: boolean;
  onCaptureReady?: (capture: (() => Promise<string | null>) | null) => void;
  onRendererReady?: () => void;
  children?: ReactNode;
}

export function MyPlantScene({
  species = 'sprout_01',
  stage,
  growthDay,
  seed,
  theme = 'default',
  appearance,
  quality = 'auto',
  className,
  reaction,
  waterProgress = 0,
  waterAmountMl = 250,
  pendingLeaves = [],
  pendingGifts = [],
  passiveBusy = false,
  giftBusy = false,
  rakeActive = false,
  boostActive = false,
  butterflyAvailable = false,
  onCollectPassive,
  onRakeFinished,
  onRakeSelectionChange,
  onRakeTouch,
  onRakeCancelled,
  onCollectButterfly,
  onCollectGift,
  staticRender = false,
  background = 'day',
  cameraOffsetY = 0,
  cameraResetKey = 0,
  cameraFree = false,
  onCaptureReady,
  onRendererReady,
  children,
}: Props) {
  const sceneRef = useRef<HTMLDivElement>(null);
  const rakeCursorRef = useRef<HTMLDivElement>(null);
  const lastTreeAnchor = useRef<MyPlantTreeAnchor | null>(null);
  const [inViewport, setInViewport] = useState(true);
  const [blockedBySurface, setBlockedBySurface] = useState(false);
  const [documentVisible, setDocumentVisible] = useState(
    () => typeof document === 'undefined' || document.visibilityState !== 'hidden',
  );
  const [reducedMotion, setReducedMotion] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );

  useEffect(() => {
    const syncVisibility = () => setDocumentVisible(document.visibilityState !== 'hidden');
    document.addEventListener('visibilitychange', syncVisibility);
    syncVisibility();
    return () => document.removeEventListener('visibilitychange', syncVisibility);
  }, []);

  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const syncMotion = () => setReducedMotion(query.matches);
    query.addEventListener('change', syncMotion);
    return () => query.removeEventListener('change', syncMotion);
  }, []);

  useEffect(() => {
    if (!sceneRef.current || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(([entry]) => setInViewport(entry.isIntersecting));
    observer.observe(sceneRef.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!sceneRef.current) return;
    return observeInertAncestors(sceneRef.current, setBlockedBySurface);
  }, []);

  const paused = !documentVisible || !inViewport || blockedBySurface;
  const animated = !staticRender && !paused && !reducedMotion;
  const day = Math.max(0, Math.min(30, growthDay ?? 0));
  const updateRakeCursor = useCallback((point: { x: number; y: number } | null) => {
    const cursor = rakeCursorRef.current;
    const scene = sceneRef.current;
    if (!cursor || !scene) return;
    if (!point) {
      cursor.style.display = 'none';
      return;
    }
    const bounds = scene.getBoundingClientRect();
    cursor.style.display = 'block';
    cursor.style.transform = `translate3d(${point.x - bounds.left}px, ${point.y - bounds.top}px, 0) translate(-67.1875%, -67.1875%)`;
  }, []);
  const updateTreeAnchor = useCallback((anchor: MyPlantTreeAnchor | null) => {
    const scene = sceneRef.current;
    if (!scene) return;
    const previous = lastTreeAnchor.current;
    if (anchor && previous && Math.abs(anchor.x - previous.x) < 1.5 && Math.abs(anchor.y - previous.y) < 1.5) return;
    if (!anchor && !previous) return;

    lastTreeAnchor.current = anchor;
    if (anchor) {
      scene.style.setProperty('--myplant-tree-anchor-x', `${anchor.x}px`);
      scene.style.setProperty('--myplant-tree-anchor-y', `${anchor.y}px`);
    } else {
      scene.style.removeProperty('--myplant-tree-anchor-x');
      scene.style.removeProperty('--myplant-tree-anchor-y');
    }
    scene.dispatchEvent(new Event('myplanttreeanchor'));
  }, []);

  return (
    <div
      ref={sceneRef}
      className={['myplant-scene', `myplant-scene--${reaction}`, staticRender && 'myplant-scene--static', paused && 'myplant-scene--paused', rakeActive && 'myplant-scene--raking', cameraFree && 'myplant-scene--camera-free', className].filter(Boolean).join(' ')}
      data-growth-day={day}
      data-motion={animated ? 'animated' : 'static'}
      style={{ '--water-progress': Math.max(0, Math.min(1, waterProgress)) } as CSSProperties}
    >
      <Suspense fallback={null}>
        <MyPlantWorld
          species={species}
          stage={stage}
          growthDay={growthDay}
          seed={seed}
          theme={theme}
          appearance={appearance}
          quality={quality}
          background={background}
          cameraOffsetY={cameraOffsetY}
          cameraResetKey={cameraResetKey}
          cameraFree={cameraFree}
          reaction={reaction}
          waterProgress={waterProgress}
          waterAmountMl={waterAmountMl}
          pendingLeaves={pendingLeaves}
          pendingGifts={pendingGifts}
          passiveBusy={passiveBusy}
          giftBusy={giftBusy}
          rakeActive={rakeActive}
          boostActive={boostActive}
          butterflyAvailable={butterflyAvailable}
          onCollectPassive={onCollectPassive}
          onRakeFinished={onRakeFinished}
          onRakeCursorChange={updateRakeCursor}
          onRakeSelectionChange={onRakeSelectionChange}
          onRakeTouch={onRakeTouch}
          onRakeCancelled={onRakeCancelled}
          onCollectButterfly={onCollectButterfly}
          onCollectGift={onCollectGift}
          animated={animated}
          onCaptureReady={onCaptureReady}
          onTreeAnchorChange={updateTreeAnchor}
          onRendererReady={onRendererReady}
        />
      </Suspense>
      <div ref={rakeCursorRef} className="myplant-rake-cursor" aria-hidden="true">
        <RakeIcon />
      </div>
      {children}
    </div>
  );
}
