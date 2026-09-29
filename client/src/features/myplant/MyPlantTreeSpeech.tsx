import { useEffect, useState } from 'react';
import { DEFAULT_MYPLANT_PHRASES } from '@shared/myplant';

export function MyPlantTreeSpeech({ phrases, enabled }: { phrases: string[]; enabled: boolean }) {
  const [visible, setVisible] = useState(false);
  const [index, setIndex] = useState(-1);
  const phraseList = phrases.length > 0 ? phrases : DEFAULT_MYPLANT_PHRASES;

  useEffect(() => {
    setVisible(false);
    if (!enabled || phraseList.length === 0 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    let hideTimer: number | undefined;
    const show = () => {
      setIndex((current) => (current + 1) % phraseList.length);
      setVisible(true);
      hideTimer = window.setTimeout(() => setVisible(false), 4_800);
    };
    const showTimer = window.setTimeout(show, 14_000);
    const interval = window.setInterval(show, 42_000);
    return () => {
      if (showTimer !== undefined) window.clearTimeout(showTimer);
      if (hideTimer !== undefined) window.clearTimeout(hideTimer);
      if (interval !== undefined) window.clearInterval(interval);
    };
  }, [enabled, phraseList]);

  if (!enabled || !visible || phraseList.length === 0) return null;
  return <div className="myplant-tree-speech" role="status" aria-live="polite">{phraseList[Math.max(0, index) % phraseList.length]}</div>;
}
