import { useCallback, useEffect, useRef, useState } from 'react';
import type { LottieViewProps } from './LottieView';
import { useLottie } from 'lottie-react';

/** Renderiza um JSON Lottie já carregado (ver `useLottieAsset`) — fonte única pro app inteiro. */
export default function LottieRenderer({
  data,
  loop,
  cover = false,
  speed = 1,
  contain = false,
  onComplete,
  fallback,
}: LottieViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const onDOMLoaded = useCallback(() => setReady(true), []);
  const { View, setSpeed, animationItem } = useLottie(
    {
      animationData: data ?? undefined,
      loop,
      onComplete: !loop ? onComplete : undefined,
      onDOMLoaded: fallback ? onDOMLoaded : undefined,
      rendererSettings: cover
        ? { preserveAspectRatio: 'xMidYMin slice' }
        : contain
          ? { preserveAspectRatio: 'xMidYMid meet' }
          : undefined,
    },
    { width: '100%', height: '100%' },
  );
  useEffect(() => {
    setSpeed(speed);
  }, [setSpeed, speed]);
  useEffect(() => {
    if (!animationItem) return;
    let inViewport = true;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => {
      if (document.visibilityState === 'hidden' || (loop && (!inViewport || motion.matches))) animationItem.pause();
      else animationItem.play();
    };
    const observer = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(([entry]) => {
      inViewport = entry.isIntersecting;
      sync();
    });
    if (containerRef.current) observer?.observe(containerRef.current);
    document.addEventListener('visibilitychange', sync);
    motion.addEventListener('change', sync);
    sync();
    return () => {
      observer?.disconnect();
      document.removeEventListener('visibilitychange', sync);
      motion.removeEventListener('change', sync);
    };
  }, [animationItem, loop]);
  return (
    <div ref={containerRef} style={{ position: 'relative', width: '100%', height: '100%' }}>
      {!ready && fallback && <div style={{ position: 'absolute', inset: 0 }}>{fallback}</div>}
      {View}
    </div>
  );
}
