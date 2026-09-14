import { useEffect, useRef, useState } from 'react';
import { Droplets } from 'lucide-react';
import { PLANT_WATER_DOSE_ML } from '@shared/myplant';
import { actionHaptic } from '@/lib/platform/native-runtime';
import {
  playPlantWaterLoop,
  startPlantWateringSound,
  stopPlantWateringSound,
} from '@/lib/sounds/engine';

const HOLD_MS = 1_500;

interface Props {
  busy: boolean;
  completeToday?: boolean;
  onComplete: () => Promise<void>;
  onHoldingChange?: (holding: boolean, progress: number) => void;
}

export function WaterHoldButton({ busy, completeToday = false, onComplete, onHoldingChange }: Props) {
  const [progress, setProgress] = useState(0);
  const frame = useRef<number | undefined>(undefined);
  const startedAt = useRef(0);
  const holding = useRef(false);
  const lastSoundStep = useRef(-1);
  const completedHold = useRef(false);

  const cancel = () => {
    const wasHolding = holding.current;
    const finished = completedHold.current;
    holding.current = false;
    if (frame.current) cancelAnimationFrame(frame.current);
    if (wasHolding || (!finished && progress > 0)) {
      stopPlantWateringSound(finished ? 90 : 80);
    }
    if (!finished) {
      setProgress(0);
      lastSoundStep.current = -1;
      onHoldingChange?.(false, 0);
    }
    completedHold.current = false;
  };

  useEffect(
    () => () => {
      holding.current = false;
      if (frame.current) cancelAnimationFrame(frame.current);
      stopPlantWateringSound(60);
    },
    [],
  );

  const start = () => {
    if (busy || completeToday || holding.current) return;
    void actionHaptic();
    completedHold.current = false;
    startPlantWateringSound();
    holding.current = true;
    startedAt.current = performance.now();
    const tick = (now: number) => {
      if (!holding.current) return;
      const next = Math.min(1, (now - startedAt.current) / HOLD_MS);
      setProgress(next);
      onHoldingChange?.(true, next);
      const soundStep = Math.floor(next * 10);
      if (soundStep !== lastSoundStep.current) {
        lastSoundStep.current = soundStep;
        playPlantWaterLoop(next);
      }
      if (next >= 1) {
        holding.current = false;
        completedHold.current = true;
        stopPlantWateringSound(90);
        onHoldingChange?.(false, 1);
        void onComplete().finally(() => {
          setProgress(0);
          lastSoundStep.current = -1;
          completedHold.current = false;
        });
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
      disabled={busy || completeToday}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        start();
      }}
      onPointerUp={cancel}
      onPointerCancel={cancel}
      onBlur={cancel}
      onKeyDown={(event) => {
        if ((event.key === ' ' || event.key === 'Enter') && !event.repeat) start();
      }}
      onKeyUp={(event) => {
        if (event.key === ' ' || event.key === 'Enter') cancel();
      }}
      style={{ '--hold-progress': progress } as React.CSSProperties}
      aria-label={`Segure para regar com ${PLANT_WATER_DOSE_ML} mililitros`}
    >
      <span className="myplant-water-button__ring" aria-hidden />
      <span className="myplant-water-button__fill" aria-hidden />
      <Droplets size={28} aria-hidden />
      <span>
        {busy
          ? 'Regando…'
          : completeToday
            ? 'Cuidado concluído'
            : progress > 0
              ? `${Math.round(progress * PLANT_WATER_DOSE_ML)} ml`
              : 'Segure'}
      </span>
      <small>{completeToday ? 'Volte amanhã' : `${PLANT_WATER_DOSE_ML} ml`}</small>
    </button>
  );
}
