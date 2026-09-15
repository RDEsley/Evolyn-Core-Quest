import { useEffect, useState } from 'react';
import { PLANT_SPEECH_VISIBLE_MS } from './plant-speech';

interface Props {
  text: string;
  onDone: () => void;
}

/** Balão de fala com digitação estilo NPC; some após 5s. */
export function PlantSpeechBubble({ text, onDone }: Props) {
  const [shown, setShown] = useState('');
  const reduceMotion =
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  useEffect(() => {
    setShown(reduceMotion ? text : '');
    if (reduceMotion) {
      const hide = window.setTimeout(onDone, PLANT_SPEECH_VISIBLE_MS);
      return () => window.clearTimeout(hide);
    }

    let index = 0;
    const charMs = Math.max(28, Math.min(70, Math.floor(1_800 / Math.max(1, text.length))));
    const typing = window.setInterval(() => {
      index += 1;
      setShown(text.slice(0, index));
      if (index >= text.length) window.clearInterval(typing);
    }, charMs);

    const hide = window.setTimeout(onDone, PLANT_SPEECH_VISIBLE_MS);
    return () => {
      window.clearInterval(typing);
      window.clearTimeout(hide);
    };
  }, [text, onDone, reduceMotion]);

  return (
    <div className="myplant-speech" role="status" aria-live="polite">
      <p className="myplant-speech__bubble">
        <span>{shown}</span>
        {shown.length < text.length ? <i className="myplant-speech__caret" aria-hidden /> : null}
      </p>
      <span className="myplant-speech__tail" aria-hidden />
    </div>
  );
}
