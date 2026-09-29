import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { DEFAULT_MYPLANT_PHRASES } from '@shared/myplant';
import { resolveMyPlantSpeechPosition, type MyPlantSpeechRect } from './myplant-tree-speech-position';

export function MyPlantTreeSpeech({ phrases, enabled }: { phrases: string[]; enabled: boolean }) {
  const [visible, setVisible] = useState(false);
  const [positionReady, setPositionReady] = useState(false);
  const [index, setIndex] = useState(-1);
  const bubbleRef = useRef<HTMLDivElement>(null);
  const positionReadyRef = useRef(false);
  const phraseList = phrases.length > 0 ? phrases : DEFAULT_MYPLANT_PHRASES;

  useEffect(() => {
    setVisible(false);
    positionReadyRef.current = false;
    setPositionReady(false);
    if (!enabled || phraseList.length === 0) return undefined;
    let hideTimer: number | undefined;
    const show = () => {
      setIndex((current) => (current + 1) % phraseList.length);
      setVisible(true);
      hideTimer = window.setTimeout(() => {
        positionReadyRef.current = false;
        setPositionReady(false);
        setVisible(false);
      }, 4_800);
    };
    const showTimer = window.setTimeout(show, 14_000);
    const interval = window.setInterval(show, 42_000);
    return () => {
      if (showTimer !== undefined) window.clearTimeout(showTimer);
      if (hideTimer !== undefined) window.clearTimeout(hideTimer);
      if (interval !== undefined) window.clearInterval(interval);
    };
  }, [enabled, phraseList]);

  useLayoutEffect(() => {
    const bubble = bubbleRef.current;
    const scene = bubble?.parentElement;
    if (!visible || !bubble || !scene) return undefined;

    const updatePosition = () => {
      const sceneRect = scene.getBoundingClientRect();
      const anchorX = Number.parseFloat(scene.style.getPropertyValue('--myplant-tree-anchor-x'));
      const anchorY = Number.parseFloat(scene.style.getPropertyValue('--myplant-tree-anchor-y'));
      const garden = scene.closest('.myplant-garden');
      const obstacleSelectors = [
        '.myplant-hud',
        '.myplant-garden-controls--top',
        '.myplant-garden-controls--music',
        '.myplant-tree-lab-anchor',
        '.myplant-butterfly-action',
        '.myplant-ground-leaves',
        '.myplant-bee-fab',
        '.myplant-water-button',
      ];
      const obstacles: MyPlantSpeechRect[] = obstacleSelectors
        .flatMap((selector) => garden ? [...garden.querySelectorAll<HTMLElement>(selector)] : [])
        .filter((element) => {
          const style = window.getComputedStyle(element);
          return style.display !== 'none' && style.visibility !== 'hidden';
        })
        .map((element) => {
          const rect = element.getBoundingClientRect();
          return {
            left: rect.left - sceneRect.left,
            top: rect.top - sceneRect.top,
            right: rect.right - sceneRect.left,
            bottom: rect.bottom - sceneRect.top,
          };
        });
      const resolved = resolveMyPlantSpeechPosition({
        anchorX,
        anchorY,
        sceneWidth: scene.clientWidth,
        sceneHeight: scene.clientHeight,
        bubbleWidth: bubble.offsetWidth,
        bubbleHeight: bubble.offsetHeight,
        obstacles,
      });
      if (!resolved) {
        bubble.style.visibility = 'hidden';
        if (positionReadyRef.current) {
          positionReadyRef.current = false;
          setPositionReady(false);
        }
        return;
      }

      bubble.style.left = `${resolved.left}px`;
      bubble.style.top = `${resolved.bottom}px`;
      bubble.style.visibility = 'visible';
      if (!positionReadyRef.current) {
        positionReadyRef.current = true;
        setPositionReady(true);
      }
    };

    scene.addEventListener('myplanttreeanchor', updatePosition);
    window.addEventListener('resize', updatePosition);
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(updatePosition);
    observer?.observe(scene);
    observer?.observe(bubble);
    updatePosition();

    return () => {
      scene.removeEventListener('myplanttreeanchor', updatePosition);
      window.removeEventListener('resize', updatePosition);
      observer?.disconnect();
    };
  }, [visible]);

  if (!enabled || !visible || phraseList.length === 0) return null;
  return (
    <div
      ref={bubbleRef}
      className="myplant-tree-speech"
      role="status"
      aria-live="polite"
      aria-hidden={!positionReady}
      style={{ left: 0, top: 0, visibility: positionReady ? 'visible' : 'hidden' }}
    >
      {phraseList[Math.max(0, index) % phraseList.length]}
    </div>
  );
}
