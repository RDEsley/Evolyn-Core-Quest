import { useEffect, useState } from 'react';
import type { PlantExpression, PlantStage } from '@shared/myplant';
import { EvolynPlantTree } from './plant-tree/EvolynPlantTree';
import { plantTreeStageFromMyPlant } from './plant-tree/plant-tree-stage';

interface Props {
  stage: PlantStage;
  growthDay?: number;
  seed?: string;
  reaction: PlantExpression;
  waterProgress?: number;
  /** Renderização determinística usada em composições exportadas. */
  staticRender?: boolean;
}

export function MyPlantScene({ stage, growthDay, seed, reaction, waterProgress = 0, staticRender = false }: Props) {
  const [documentVisible, setDocumentVisible] = useState(
    () => typeof document === 'undefined' || document.visibilityState !== 'hidden',
  );

  useEffect(() => {
    const syncVisibility = () => setDocumentVisible(document.visibilityState !== 'hidden');
    document.addEventListener('visibilitychange', syncVisibility);
    syncVisibility();
    return () => {
      document.removeEventListener('visibilitychange', syncVisibility);
    };
  }, []);

  return (
    <div
      className={`myplant-scene myplant-scene--${reaction}${staticRender ? ' myplant-scene--static' : ''}${documentVisible ? '' : ' myplant-scene--paused'}`}
      style={{ '--water-progress': waterProgress } as React.CSSProperties}
    >
      <div className="myplant-scene__halo" aria-hidden="true" />
      {waterProgress > 0 ? (
        <div className="myplant-watering-fx" aria-hidden="true">
          <span className="myplant-water-bubble">{Math.round(waterProgress * 250)} ml</span>
          <i /><i /><i /><i /><i />
          <b />
        </div>
      ) : null}
      <div
        className="myplant-tree-rig"
        style={{ '--plant-scale': 1, '--plant-x': '0%', '--plant-y': '0%' } as React.CSSProperties}
      >
        <EvolynPlantTree
          className="myplant-tree-art"
          stage={plantTreeStageFromMyPlant(stage)}
          growthDay={growthDay}
          seed={seed}
          theme="default"
          animated={!staticRender && documentVisible}
          quality="auto"
        />
      </div>
    </div>
  );
}
