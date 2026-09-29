import { Suspense, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { lazyWithRecovery } from '@/lib/lazy-with-recovery';
import type { GardenTime, PlantAppearance, PlantExpression, PlantStage } from '@shared/myplant';
import type { LeafFlightSpawn } from '@/lib/leaf-flight';
import type { EvolynTreeQuality, EvolynTreeTheme, MyPlantWorldProps } from './tree3d/tree3d.types';
import { MyPlantTreeFallback } from './tree3d/MyPlantTreeFallback';

const MyPlantWorld = lazyWithRecovery<MyPlantWorldProps>('MyPlantWorld', () => import('./tree3d/MyPlantWorld').then((module) => ({ default: module.MyPlantWorld })));

interface Props {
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
  passiveTotal?: number;
  passiveGolden?: number;
  passiveBusy?: boolean;
  boostActive?: boolean;
  butterflyAvailable?: boolean;
  onCollectPassive?: (origins: LeafFlightSpawn[]) => void;
  onActivateBee?: () => void;
  onCollectButterfly?: () => void;
  staticRender?: boolean;
  background?: GardenTime;
  onCaptureReady?: (capture: (() => Promise<string | null>) | null) => void;
  children?: ReactNode;
}

export function MyPlantScene({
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
  passiveTotal = 0,
  passiveGolden = 0,
  passiveBusy = false,
  boostActive = false,
  butterflyAvailable = false,
  onCollectPassive,
  onActivateBee,
  onCollectButterfly,
  staticRender = false,
  background = 'day',
  onCaptureReady,
  children,
}: Props) {
  const sceneRef = useRef<HTMLDivElement>(null);
  const [inViewport, setInViewport] = useState(true);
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

  const animated = !staticRender && documentVisible && inViewport && !reducedMotion;
  const day = Math.max(0, Math.min(30, growthDay ?? 0));

  return (
    <div
      ref={sceneRef}
      className={['myplant-scene', `myplant-scene--${reaction}`, staticRender && 'myplant-scene--static', !documentVisible && 'myplant-scene--paused', className].filter(Boolean).join(' ')}
      data-growth-day={day}
      data-motion={animated ? 'animated' : 'static'}
      style={{ '--water-progress': Math.max(0, Math.min(1, waterProgress)) } as CSSProperties}
    >
      <Suspense fallback={<MyPlantTreeFallback growthDay={growthDay} stage={stage} appearance={appearance} />}>
        <MyPlantWorld
          stage={stage}
          growthDay={growthDay}
          seed={seed}
          theme={theme}
          appearance={appearance}
          quality={quality}
          background={background}
          reaction={reaction}
          waterProgress={waterProgress}
          waterAmountMl={waterAmountMl}
          passiveTotal={passiveTotal}
          passiveGolden={passiveGolden}
          passiveBusy={passiveBusy}
          boostActive={boostActive}
          butterflyAvailable={butterflyAvailable}
          onCollectPassive={onCollectPassive}
          onActivateBee={onActivateBee}
          onCollectButterfly={onCollectButterfly}
          animated={animated}
          onCaptureReady={onCaptureReady}
        />
      </Suspense>
      {waterProgress > 0 ? (
        <span className="myplant-water-progress-label" aria-hidden="true">
          {Math.round(waterProgress * waterAmountMl).toLocaleString('pt-BR')} ml
        </span>
      ) : null}
      {children}
    </div>
  );
}
