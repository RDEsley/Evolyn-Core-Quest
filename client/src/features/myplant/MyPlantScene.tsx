import { useEffect, useRef, useState } from 'react';
import { ImageOff } from 'lucide-react';
import type { PlantExpression, PlantGaze, PlantStage } from '@shared/myplant';
import { MYPLANT_POT_ASSETS, MYPLANT_STAGE_ASSETS, PLANT_STAGE_VISUALS } from './myplant-assets';
import { PlantFaceRig } from './PlantFaceRig';

interface Props {
  stage: PlantStage;
  reaction: PlantExpression;
  waterProgress?: number;
}

export function MyPlantScene({ stage, reaction, waterProgress = 0 }: Props) {
  const [blinking, setBlinking] = useState(false);
  const [gaze, setGaze] = useState<PlantGaze>('center');
  const [missing, setMissing] = useState(false);
  const visual = PLANT_STAGE_VISUALS[stage];
  const timers = useRef<number[]>([]);

  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced || !visual.showFace || reaction !== 'idle') return;
    const schedule = () => {
      const id = window.setTimeout(() => {
        setBlinking(true);
        timers.current.push(window.setTimeout(() => setBlinking(false), 150));
        setGaze((current) => (current === 'center' ? (Math.random() > 0.5 ? 'left' : 'right') : 'center'));
        schedule();
      }, 2_800 + Math.random() * 3_400);
      timers.current.push(id);
    };
    schedule();
    return () => {
      timers.current.forEach(window.clearTimeout);
      timers.current = [];
    };
  }, [reaction, visual.showFace]);

  return (
    <div className={`myplant-scene myplant-scene--${reaction}`} style={{ '--water-progress': waterProgress } as React.CSSProperties}>
      <div className="myplant-scene__halo" aria-hidden />
      {waterProgress > 0 ? (
        <div className="myplant-watering-fx" aria-hidden>
          <span className="myplant-water-bubble">{Math.round(waterProgress * 250)} ml</span>
          <i /><i /><i /><i />
          <b />
        </div>
      ) : null}
      <img className="myplant-pot myplant-pot--back" src={MYPLANT_POT_ASSETS.back} alt="" onError={(event) => { event.currentTarget.hidden = true; setMissing(true); }} />
      <div
        className="myplant-character-rig"
        style={{
          '--plant-scale': visual.scale,
          '--plant-x': `${visual.xPct}%`,
          '--plant-y': `${visual.yPct}%`,
        } as React.CSSProperties}
      >
        <img
          className="myplant-character-body"
          src={MYPLANT_STAGE_ASSETS[stage]}
          alt={`Sua planta no estágio ${stage.toUpperCase()}`}
          onError={(event) => { event.currentTarget.hidden = true; setMissing(true); }}
        />
        {visual.showFace && visual.face ? (
          <PlantFaceRig expression={reaction} gaze={gaze} blinking={blinking} layout={visual.face} />
        ) : null}
      </div>
      <img className="myplant-pot myplant-pot--front" src={MYPLANT_POT_ASSETS.front} alt="" onError={(event) => { event.currentTarget.hidden = true; setMissing(true); }} />
      {missing ? (
        <div className="myplant-scene__asset-notice" role="status">
          <ImageOff size={18} aria-hidden />
          <span>Arte da planta indisponível neste dispositivo.</span>
        </div>
      ) : null}
    </div>
  );
}
