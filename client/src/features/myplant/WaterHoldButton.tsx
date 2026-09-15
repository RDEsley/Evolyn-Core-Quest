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
  const resetTimer = useRef<number | undefined>(undefined);
  const onCompleteRef = useRef(onComplete);
  const onHoldingChangeRef = useRef(onHoldingChange);

  useEffect(() => {
    onCompleteRef.current = onComplete;
    onHoldingChangeRef.current = onHoldingChange;
  }, [onComplete, onHoldingChange]);

  const applyProgress = (value: number) => {
    setProgress(value);
  };

  const stopFrame = () => {
    if (frame.current !== undefined) {
      cancelAnimationFrame(frame.current);
      frame.current = undefined;
    }
  };

  const cancel = () => {
    const wasHolding = holding.current;
    const finished = completedHold.current;
    holding.current = false;
    stopFrame();

    if (wasHolding) {
      stopPlantWateringSound(finished ? 90 : 80);
    }

    if (!finished) {
      applyProgress(0);
      lastSoundStep.current = -1;
      onHoldingChangeRef.current?.(false, 0);
    }
  };

  useEffect(
    () => () => {
      holding.current = false;
      stopFrame();
      if (resetTimer.current !== undefined) window.clearTimeout(resetTimer.current);
      stopPlantWateringSound(60);
    },
    [],
  );

  const start = () => {
    if (busy || completeToday || holding.current || completedHold.current) return;
    if (resetTimer.current !== undefined) {
      window.clearTimeout(resetTimer.current);
      resetTimer.current = undefined;
    }
    void actionHaptic();
    completedHold.current = false;
    startPlantWateringSound();
    holding.current = true;
    startedAt.current = performance.now();
    lastSoundStep.current = -1;
    applyProgress(0);

    const tick = (now: number) => {
      if (!holding.current) return;
      const next = Math.min(1, (now - startedAt.current) / HOLD_MS);
      applyProgress(next);
      onHoldingChangeRef.current?.(true, next);

      const soundStep = Math.floor(next * 10);
      if (soundStep !== lastSoundStep.current) {
        lastSoundStep.current = soundStep;
        playPlantWaterLoop(next);
      }

      if (next >= 1) {
        holding.current = false;
        completedHold.current = true;
        stopFrame();
        stopPlantWateringSound(90);
        onHoldingChangeRef.current?.(false, 1);
        resetTimer.current = window.setTimeout(() => {
          applyProgress(0);
          resetTimer.current = undefined;
        }, 140);
        void onCompleteRef.current().finally(() => {
          applyProgress(0);
          lastSoundStep.current = -1;
          completedHold.current = false;
        });
        return;
      }

      frame.current = requestAnimationFrame(tick);
    };

    frame.current = requestAnimationFrame(tick);
  };

  const label = busy
    ? 'Regando…'
    : completeToday
      ? 'Cuidado feito'
      : progress > 0.02
        ? `${Math.round(progress * PLANT_WATER_DOSE_ML)} ml`
        : 'Segure';

  return (
    <button
      type="button"
      className={['myplant-water-button', progress > 0 ? 'is-filling' : ''].filter(Boolean).join(' ')}
      disabled={busy || completeToday}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        event.preventDefault();
        event.currentTarget.setPointerCapture(event.pointerId);
        start();
      }}
      onPointerUp={cancel}
      onPointerCancel={cancel}
      onLostPointerCapture={cancel}
      onBlur={cancel}
      onContextMenu={(event) => event.preventDefault()}
      onKeyDown={(event) => {
        if ((event.key === ' ' || event.key === 'Enter') && !event.repeat) {
          event.preventDefault();
          start();
        }
      }}
      onKeyUp={(event) => {
        if (event.key === ' ' || event.key === 'Enter') cancel();
      }}
      style={{ '--hold-progress': progress } as React.CSSProperties}
      aria-label={`Segure para regar com ${PLANT_WATER_DOSE_ML} mililitros`}
    >
      <span className="myplant-water-button__fill" aria-hidden />
      <span className="myplant-water-button__shine" aria-hidden />
      <span className="myplant-water-button__content">
        <Droplets size={30} strokeWidth={2.75} aria-hidden />
        <strong>{label}</strong>
        <small>{completeToday ? 'Volte amanhã' : `${PLANT_WATER_DOSE_ML} ml`}</small>
      </span>
    </button>
  );
}
