import { useEffect, useState, type CSSProperties } from 'react';
import { useReducedMotion } from 'framer-motion';
import {
  advanceBootTipState,
  BOOT_TIP_ROTATE_MS,
  createInitialBootTipState,
  randomBootTip,
} from '@/lib/boot-tips';
import type { BootProgressState } from '@/lib/boot-progress';
import type { BootThemeId } from '@/lib/boot-theme';
import { BOOT_BACKGROUND_SRC } from '@/lib/boot-theme';
import { SYSTEM_LOADING_STYLE } from '@/config/system-loading';
import { PageLoader } from '@/components/ui/PageLoader';

interface Props {
  theme: BootThemeId;
  progress: BootProgressState;
  exiting?: boolean;
}

/** O boot usa a mesma escolha visual dos carregamentos de páginas. */
export function AppBootScreen(props: Props) {
  if (SYSTEM_LOADING_STYLE === 'legacy') return <LegacyAppBootScreen {...props} />;
  return (
    <div className="app-boot-screen app-boot-screen--evolyn">
      <PageLoader priority="boot" />
    </div>
  );
}

function LegacyAppBootScreen({ theme, progress, exiting = false }: Props) {
  const reduceMotion = Boolean(useReducedMotion());
  const halloween = theme === 'halloween';
  const [staticTip] = useState(() => randomBootTip(halloween));
  const [{ order, index }, setTipState] = useState(() => createInitialBootTipState(halloween));
  const backgroundSrc = BOOT_BACKGROUND_SRC[theme];

  useEffect(() => {
    const image = new Image();
    image.src = backgroundSrc;
  }, [backgroundSrc]);

  useEffect(() => {
    if (reduceMotion || exiting || progress.phase === 'error') return undefined;
    const id = window.setInterval(() => {
      setTipState((current) => advanceBootTipState(current.order, current.index, halloween));
    }, BOOT_TIP_ROTATE_MS);
    return () => window.clearInterval(id);
  }, [exiting, halloween, progress.phase, reduceMotion]);

  const tip = reduceMotion ? staticTip : (order[index] ?? order[0]);
  const percent = Math.max(0, Math.min(100, Math.round(progress.percent)));
  const status = progress.status;

  return (
    <div
      className={`app-boot-screen app-boot-screen--${theme}${exiting ? ' is-exiting' : ''}`}
      style={{ '--boot-bg-image': `url('${backgroundSrc}')` } as CSSProperties}
      role="status"
      aria-live="polite"
      aria-label="Carregando Evolyn"
    >
      <div className="app-boot-screen__scrim" aria-hidden />
      <div className="app-boot-screen__panel">
        <p className="app-boot-screen__status" key={status}>
          {status}
        </p>
        <div
          className="app-boot-screen__track"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
          aria-label="Progresso da inicialização"
        >
          <span className="app-boot-screen__fill" style={{ width: `${percent}%` }} />
        </div>
        <p className="app-boot-screen__tip" key={tip}>
          {tip}
        </p>
      </div>
    </div>
  );
}
