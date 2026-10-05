import { useCallback, useEffect, useRef, useState } from 'react';
import type { LottieViewProps } from './LottieView';
import { useLottie } from 'lottie-react';
import { observeInertAncestors } from '@/lib/observe-inert-ancestors';

/** Renderiza um JSON Lottie já carregado (ver `useLottieAsset`) — fonte única pro app inteiro. */
export default function LottieRenderer({
  data,
  loop,
  cover = false,
  speed = 1,
  subframes = true,
  visibilityRoot,
  contain = false,
  onComplete,
  fallback,
}: LottieViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [readySource, setReadySource] = useState<{ data: unknown; loop: boolean } | null>(null);
  const ready = Boolean(readySource && readySource.data === data && readySource.loop === loop);
  const onDOMLoaded = useCallback(() => setReadySource({ data, loop }), [data, loop]);
  const { View, animationItem } = useLottie(
    {
      animationData: data ?? undefined,
      loop,
      autoplay: false,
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
    animationItem?.setSpeed(speed);
    animationItem?.setSubframe(subframes);
  }, [animationItem, speed, subframes]);
  useEffect(() => {
    if (!animationItem) return;
    // Um loop só começa depois de confirmar visibilidade, evitando trabalho no boot oculto.
    let inViewport = typeof IntersectionObserver === 'undefined';
    let blocked = false;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => {
      if (blocked || document.visibilityState === 'hidden' || (loop && (!inViewport || motion.matches))) animationItem.pause();
      else animationItem.play();
    };
    const observer = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(([entry]) => {
      inViewport = entry.isIntersecting;
      sync();
    });
    if (containerRef.current) observer?.observe(containerRef.current);
    const releaseBlockedObserver = containerRef.current ? observeInertAncestors(containerRef.current, (value) => {
      blocked = value;
      sync();
    }) : undefined;
    document.addEventListener('visibilitychange', sync);
    motion.addEventListener('change', sync);
    if (!releaseBlockedObserver) sync();
    return () => {
      observer?.disconnect();
      releaseBlockedObserver?.();
      document.removeEventListener('visibilitychange', sync);
      motion.removeEventListener('change', sync);
    };
  }, [animationItem, loop, visibilityRoot]);
  return (
    <div ref={containerRef} style={{ position: 'relative', width: '100%', height: '100%' }}>
      {!ready && fallback && <div style={{ position: 'absolute', inset: 0 }}>{fallback}</div>}
      <div style={{ width: '100%', height: '100%', visibility: fallback && !ready ? 'hidden' : undefined }}>
        {View}
      </div>
    </div>
  );
}
