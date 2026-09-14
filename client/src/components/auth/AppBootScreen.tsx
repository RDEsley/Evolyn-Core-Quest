import { useEffect, useState } from 'react';
import { useReducedMotion } from 'framer-motion';
import { APP_BOOT_MARK_SRC } from '@/lib/brand';
import {
  advanceBootPhraseState,
  createInitialBootPhraseState,
  randomBootPhrase,
} from '@/lib/app-boot-phrases';

const PHRASE_INTERVAL_MS = 4000;

/** Loading inicial exclusivo da abertura do app — não substitui loaders internos. */
export function AppBootScreen() {
  const reduceMotion = Boolean(useReducedMotion());
  const [staticPhrase] = useState(randomBootPhrase);
  const [{ order, index }, setPhraseState] = useState(createInitialBootPhraseState);

  useEffect(() => {
    if (reduceMotion) return undefined;
    const id = window.setInterval(() => {
      setPhraseState((current) => advanceBootPhraseState(current.order, current.index));
    }, PHRASE_INTERVAL_MS);
    return () => window.clearInterval(id);
  }, [reduceMotion]);

  const phrase = reduceMotion ? staticPhrase : (order[index] ?? order[0]);

  return (
    <div
      className="app-boot-screen"
      role="status"
      aria-live="polite"
      aria-label="Carregando Evolyn"
    >
      <div className="app-boot-screen__glow" aria-hidden />
      <div className="app-boot-screen__mark-wrap">
        <img
          src={APP_BOOT_MARK_SRC}
          alt=""
          className="app-boot-screen__mark"
          width={128}
          height={128}
        />
      </div>
      <p className="app-boot-screen__tagline" key={phrase}>
        {phrase}
      </p>
    </div>
  );
}
