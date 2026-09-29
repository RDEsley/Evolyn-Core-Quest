import { forwardRef } from 'react';
import { Droplets, Sparkles, Sprout } from 'lucide-react';
import {
  formatPlantAgeLabel,
  plantWaterDisplayPercent,
  resolvePlantAgeDays,
  type GardenTime,
  type PlantHomeSnapshot,
} from '@shared/myplant';
import { MyPlantTreeFallback } from './tree3d/MyPlantTreeFallback';

interface Props {
  snapshot: PlantHomeSnapshot;
  background: GardenTime;
  sceneImage?: string | null;
}

/** Estável, sem controles de jogo, para gerar uma imagem social vertical. */
export const MyPlantShareCard = forwardRef<HTMLElement, Props>(function MyPlantShareCard({ snapshot, background, sceneImage }, ref) {
  const ageLabel = formatPlantAgeLabel(resolvePlantAgeDays(snapshot.planted_at));
  const waterPercent = plantWaterDisplayPercent(snapshot.today);

  return (
    <article ref={ref} className={`myplant-share-card myplant-share-card--${background}`} aria-label={`Cartão de ${snapshot.display_name}`}>
      <div className="myplant-share-card__orb" aria-hidden="true" />
      <header className="myplant-share-card__header">
        <span className="myplant-share-card__brand"><Sprout size={15} aria-hidden="true" /> MyPlant</span>
        <span className="myplant-share-card__level"><Sparkles size={13} aria-hidden="true" /> {snapshot.level.label}</span>
        <h2>{snapshot.display_name}</h2>
        <p>{ageLabel} · Dia {snapshot.growth_day} de 30</p>
      </header>

      <div className="myplant-share-card__scene" aria-hidden="true">
        {sceneImage ? (
          <img src={sceneImage} alt="" />
        ) : (
          <MyPlantTreeFallback stage={snapshot.stage} growthDay={snapshot.growth_day} appearance={snapshot.settings} />
        )}
      </div>

      <footer className="myplant-share-card__water">
        <div><Droplets size={15} aria-hidden="true" /><span>Hidratação de hoje</span><strong>{waterPercent}%</strong></div>
        <span className="myplant-share-card__track" aria-hidden="true"><i style={{ width: `${waterPercent}%` }} /></span>
        <small>{snapshot.today.water_ml.toLocaleString('pt-BR')} / {snapshot.today.goal_ml.toLocaleString('pt-BR')} ml</small>
      </footer>
      <span className="myplant-share-card__signature">Evolyn</span>
    </article>
  );
});
