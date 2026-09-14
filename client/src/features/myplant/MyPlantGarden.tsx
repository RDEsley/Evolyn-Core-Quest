import { Camera, Leaf, Palette, Sparkles } from 'lucide-react';
import type { PlantExpression, PlantHomeSnapshot } from '@shared/myplant';
import { MyPlantMusicButton } from './MyPlantMusicButton';
import { MyPlantScene } from './MyPlantScene';
import { WaterHoldButton } from './WaterHoldButton';

interface Props {
  snapshot: PlantHomeSnapshot;
  reaction: PlantExpression;
  watering: boolean;
  claiming: boolean;
  waterProgress: number;
  message: string | null;
  muted: boolean;
  globalSound: boolean;
  musicBlocked: boolean;
  onMusicToggle: () => void;
  onWater: () => Promise<void>;
  onHoldingChange: (holding: boolean, progress: number) => void;
  onClaimPassive: (origin: HTMLElement) => void;
  onPhoto: () => void;
  onCustomize: () => void;
  onCollection: () => void;
}

function PassiveLeaves({ amount, busy, onCollect }: { amount: number; busy: boolean; onCollect: (origin: HTMLElement) => void }) {
  const count = amount <= 0 ? 0 : Math.min(7, Math.max(1, Math.ceil(amount / 15)));
  return (
    <div className="myplant-ground-leaves" aria-label={`${amount} Folhas prontas para coletar`}>
      {Array.from({ length: count }, (_, index) => (
        <button
          key={index}
          type="button"
          className={`myplant-ground-leaf myplant-ground-leaf--${index + 1}`}
          disabled={busy}
          onClick={(event) => onCollect(event.currentTarget)}
          aria-label={`Coletar todas as ${amount} Folhas`}
        ><Leaf aria-hidden /></button>
      ))}
    </div>
  );
}

export function MyPlantGarden(props: Props) {
  const percent = Math.round(props.snapshot.today.percent * 100);
  const completeToday = props.snapshot.today.growth_awarded;
  return (
    <section className="myplant-garden" aria-label="Jardim Evolyn">
      <div className="myplant-sky" aria-hidden>
        <span className="myplant-orb" />
        <span className="myplant-cloud myplant-cloud--one" />
        <span className="myplant-cloud myplant-cloud--two" />
        <span className="myplant-stars" />
        <span className="myplant-hill myplant-hill--far" />
        <span className="myplant-hill myplant-hill--near" />
        <span className="myplant-fence" />
      </div>

      <div className="myplant-hud">
        <div>
          <small>{props.snapshot.species === 'sprout_01' ? 'Broto Evolyn' : props.snapshot.species}</small>
          <strong>{props.snapshot.display_name}</strong>
          <span>Nível {props.snapshot.level.level} · {props.snapshot.level.label}</span>
        </div>
        <div className="myplant-hud__water">
          <span>{props.snapshot.today.water_ml} / {props.snapshot.today.goal_ml} ml</span>
          <b>{percent}%</b>
        </div>
      </div>
      <div className="myplant-water-track" role="progressbar" aria-label="Água de hoje" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
        <span style={{ width: `${percent}%` }} />
      </div>

      <div className="myplant-table" aria-hidden />
      <MyPlantScene stage={props.snapshot.stage} reaction={props.reaction} waterProgress={props.waterProgress} />
      <PassiveLeaves amount={props.snapshot.passive.accrued_leaves} busy={props.claiming || props.watering} onCollect={props.onClaimPassive} />

      {props.message ? <div className="myplant-float-message" role="status"><Sparkles size={15} aria-hidden />{props.message}</div> : null}

      <div className="myplant-garden-controls">
        <MyPlantMusicButton muted={props.muted} globalEnabled={props.globalSound} blocked={props.musicBlocked} onToggle={props.onMusicToggle} />
        <button type="button" onClick={props.onPhoto} aria-label="Abrir modo foto"><Camera aria-hidden /></button>
        <button type="button" onClick={props.onCustomize} aria-label="Personalizar planta"><Palette aria-hidden /></button>
        <button type="button" onClick={props.onCollection} aria-label="Abrir coleção"><Leaf aria-hidden /></button>
      </div>

      <WaterHoldButton
        busy={props.watering || props.claiming}
        completeToday={completeToday}
        onComplete={props.onWater}
        onHoldingChange={props.onHoldingChange}
      />
    </section>
  );
}
