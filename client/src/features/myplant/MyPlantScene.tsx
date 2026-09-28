import { lazy, Suspense, useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import type { GardenTime, PlantExpression, PlantStage } from '@shared/myplant';
import type { EvolynTreeQuality, EvolynTreeTheme } from './tree3d/tree3d.types';
import { MyPlantTreeFallback } from './tree3d/MyPlantTreeFallback';

const MyPlantWorld = lazy(() => import('./tree3d/MyPlantWorld').then((module) => ({ default: module.MyPlantWorld })));

interface Props {
  stage: PlantStage;
  growthDay?: number;
  seed?: string;
  theme?: EvolynTreeTheme;
  quality?: EvolynTreeQuality;
  className?: string;
  reaction: PlantExpression;
  waterProgress?: number;
  waterAmountMl?: number;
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
  quality = 'auto',
  className,
  reaction,
  waterProgress = 0,
  waterAmountMl = 250,
  staticRender = false,
  background = 'day',
  onCaptureReady,
  children,
}: Props) {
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

  const animated = !staticRender && documentVisible && !reducedMotion;
  const day = Math.max(0, Math.min(30, growthDay ?? 0));

  return (
    <div
      className={['myplant-scene', `myplant-scene--${reaction}`, staticRender && 'myplant-scene--static', !documentVisible && 'myplant-scene--paused', className].filter(Boolean).join(' ')}
      data-growth-day={day}
      data-motion={animated ? 'animated' : 'static'}
      style={{ '--water-progress': Math.max(0, Math.min(1, waterProgress)) } as CSSProperties}
    >
      <Suspense fallback={<MyPlantTreeFallback growthDay={growthDay} stage={stage} />}>
        <MyPlantWorld
          stage={stage}
          growthDay={growthDay}
          seed={seed}
          theme={theme}
          quality={quality}
          background={background}
          reaction={reaction}
          waterProgress={waterProgress}
          waterAmountMl={waterAmountMl}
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
