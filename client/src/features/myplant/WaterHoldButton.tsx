import { useEffect, useRef, useState } from 'react';
import { Droplets } from 'lucide-react';
import { PLANT_WATER_DOSE_ML } from '@shared/myplant';
import { actionHaptic } from '@/lib/platform/native-runtime';

const HOLD_MS = 1_500;

interface Props {
  busy: boolean;
  onComplete: () => Promise<void>;
}

export function WaterHoldButton({ busy, onComplete }: Props) {
  const [progress, setProgress] = useState(0);
  const frame = useRef<number | undefined>(undefined);
  const startedAt = useRef(0);
  const holding = useRef(false);

  const cancel = () => {
    holding.current = false;
    if (frame.current) cancelAnimationFrame(frame.current);
    setProgress(0);
  };

  useEffect(() => cancel, []);

  const start = () => {
    if (busy || holding.current) return;
    void actionHaptic();
    holding.current = true;
    startedAt.current = performance.now();
    const tick = (now: number) => {
      if (!holding.current) return;
      const next = Math.min(1, (now - startedAt.current) / HOLD_MS);
      setProgress(next);
      if (next >= 1) {
        holding.current = false;
        void onComplete().finally(() => setProgress(0));
        return;
      }
      frame.current = requestAnimationFrame(tick);
    };
    frame.current = requestAnimationFrame(tick);
  };

  return (
    <button
      type="button"
      className="myplant-water-button"
      disabled={busy}
      onPointerDown={(event) => { event.currentTarget.setPointerCapture(event.pointerId); start(); }}
      onPointerUp={cancel}
      onPointerCancel={cancel}
      onKeyDown={(event) => { if ((event.key === ' ' || event.key === 'Enter') && !event.repeat) start(); }}
      onKeyUp={(event) => { if (event.key === ' ' || event.key === 'Enter') cancel(); }}
      style={{ '--hold-progress': progress } as React.CSSProperties}
      aria-label={`Segure para regar com ${PLANT_WATER_DOSE_ML} mililitros`}
    >
      <span className="myplant-water-button__fill" aria-hidden />
      <Droplets size={23} aria-hidden />
      <span>{busy ? 'Regando…' : progress > 0 ? `${Math.round(progress * PLANT_WATER_DOSE_ML)} ml` : 'Segure para regar'}</span>
      <small>{PLANT_WATER_DOSE_ML} ml</small>
    </button>
  );
}
