import { useReducedMotion } from 'framer-motion';
import { BrandMark } from '@/components/brand/BrandMark';
import { SYSTEM_LOADING_ASSET } from '@/config/system-loading';
import { useLottieAsset } from '@/hooks/useLottieAsset';
import { LottieView } from './LottieView';
import { MiniErrorBoundary } from './MiniErrorBoundary';

/** A animação é decorativa; o status acessível fica no PageLoader. */
export function EvolynLoadingAnimation({ visibilityRoot }: { visibilityRoot?: HTMLElement }) {
  const reduceMotion = useReducedMotion();
  const data = useLottieAsset(SYSTEM_LOADING_ASSET, !reduceMotion);
  const fallback = (
    <div className="flex h-full w-full items-center justify-center">
      <BrandMark size={112} alt="" className="h-auto w-1/2 max-w-28 object-contain" />
    </div>
  );

  return (
    <div className="aspect-square w-[min(15rem,44vw,32dvh)] shrink-0" aria-hidden="true">
      <MiniErrorBoundary fallback={fallback}>
        <LottieView data={reduceMotion ? null : data} loop contain subframes={false} visibilityRoot={visibilityRoot} fallback={fallback} />
      </MiniErrorBoundary>
    </div>
  );
}
