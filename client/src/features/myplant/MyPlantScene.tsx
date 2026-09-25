import { useCallback, useEffect, useRef, useState } from 'react';
import { ImageOff } from 'lucide-react';
import type { PlantExpression, PlantGaze, PlantStage } from '@shared/myplant';
import { MYPLANT_POT_ASSETS, MYPLANT_STAGE_ASSETS, PLANT_STAGE_VISUALS } from './myplant-assets';
import { PlantFaceRig } from './PlantFaceRig';
import { PlantSpeechBubble } from './PlantSpeechBubble';
import { canPlantSpeak, pickPlantSpeechLine } from './plant-speech';

interface Props {
  stage: PlantStage;
  reaction: PlantExpression;
  waterProgress?: number;
  /** Incrementa após uma rega bem-sucedida para disparar fala (D3+). */
  speechNonce?: number;
  /** Renderização determinística usada em composições exportadas. */
  staticRender?: boolean;
}

export function MyPlantScene({ stage, reaction, waterProgress = 0, speechNonce = 0, staticRender = false }: Props) {
  const [blinking, setBlinking] = useState(false);
  const [gaze, setGaze] = useState<PlantGaze>('center');
  const [missing, setMissing] = useState(false);
  const [speech, setSpeech] = useState<string | null>(null);
  const lastSpeech = useRef<string | null>(null);
  const lastNonce = useRef(0);
  const visual = PLANT_STAGE_VISUALS[stage];
  const timers = useRef<number[]>([]);

  useEffect(() => {
    setSpeech(null);
  }, [stage]);

  useEffect(() => {
    if (staticRender || !speechNonce || speechNonce === lastNonce.current) return;
    lastNonce.current = speechNonce;
    if (!canPlantSpeak(stage)) return;
    const line = pickPlantSpeechLine(lastSpeech.current);
    lastSpeech.current = line;
    setSpeech(line);
  }, [speechNonce, stage, staticRender]);

  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (staticRender || reduced || !visual.showFace || reaction !== 'idle') return;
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
  }, [reaction, visual.showFace, staticRender]);

  const clearSpeech = useCallback(() => setSpeech(null), []);

  return (
    <div className={`myplant-scene myplant-scene--${reaction}`} style={{ '--water-progress': waterProgress } as React.CSSProperties}>
      <div className="myplant-scene__halo" aria-hidden />
      {waterProgress > 0 ? (
        <div className="myplant-watering-fx" aria-hidden>
          <span className="myplant-water-bubble">{Math.round(waterProgress * 250)} ml</span>
          <i /><i /><i /><i /><i />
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
        {speech ? <PlantSpeechBubble text={speech} onDone={clearSpeech} /> : null}
        <img
          className="myplant-character-body"
          src={MYPLANT_STAGE_ASSETS[stage]}
          alt={`Sua planta no estágio ${stage.toUpperCase()}`}
          onError={(event) => { event.currentTarget.hidden = true; setMissing(true); }}
          draggable={false}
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
