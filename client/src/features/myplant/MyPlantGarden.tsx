import { Droplets, Hexagon, LoaderCircle, Pencil, Share2, Sparkles, Sprout } from 'lucide-react';
import {
  isPlantDailyWaterComplete,
  plantWaterDisplayPercent,
  type GardenTime,
  type PlantExpression,
  type PlantHomeSnapshot,
} from '@shared/myplant';
import type { LeafFlightSpawn } from '@/lib/leaf-flight';
import { BeeBoostButton } from './BeeBoostButton';
import { FloatingFeedbackLayer } from './FloatingFeedbackLayer';
import type { FloatingFeedbackItem } from './floating-feedback';
import { MyPlantMusicButton } from './MyPlantMusicButton';
import { MyPlantScene } from './MyPlantScene';
import { PassiveGroundLeaves } from './PassiveGroundLeaves';
import { WaterHoldButton } from './WaterHoldButton';

interface Props {
  snapshot: PlantHomeSnapshot;
  background: GardenTime;
  reaction: PlantExpression;
  watering: boolean;
  claiming: boolean;
  waterProgress: number;
  feedbacks: FloatingFeedbackItem[];
  onFeedbackExpire: (id: string) => void;
  muted: boolean;
  musicAvailable: boolean;
  globalSound: boolean;
  musicBlocked: boolean;
  boostActive: boolean;
  onMusicToggle: () => void;
  onWater: (amountMl: number) => Promise<void>;
  onHoldingChange: (holding: boolean, progress: number, amountMl: number) => void;
  onClaimPassive: (origins: LeafFlightSpawn[]) => void;
  sharingPhoto: boolean;
  onShare: () => void;
  onCustomize: () => void;
  onBeeBoost: (active: boolean) => void;
  onBeeMessage: (message: string) => void;
  onBoostRefresh: () => Promise<void>;
  onCaptureReady: (capture: (() => Promise<string | null>) | null) => void;
}
export function MyPlantGarden(props: Props) {
  const { today } = props.snapshot;
  const percent = plantWaterDisplayPercent(today);
  const completeToday = isPlantDailyWaterComplete(today);
  return (
    <section
      className={['myplant-garden', props.boostActive ? 'myplant-garden--boost' : ''].filter(Boolean).join(' ')}
      aria-label="Jardim Evolyn"
    >
      <div className="myplant-atmosphere" aria-hidden="true">
        <span className="myplant-orb" />
        <span className="myplant-cloud myplant-cloud--left" />
        <span className="myplant-cloud myplant-cloud--right" />
      </div>

      <div className="myplant-hud">
        <span className="myplant-hud__avatar" aria-hidden><Sprout strokeWidth={2.6} /></span>
        <div className="myplant-hud__identity">
          <span><Sparkles size={12} aria-hidden /> MyPlant · Dia {props.snapshot.growth_day} de 30</span>
          <h1 id="myplant-title">{props.snapshot.display_name}</h1>
          <div className="myplant-hud__water-row">
            <Droplets aria-hidden strokeWidth={2.75} />
            <b>
              {today.water_ml.toLocaleString('pt-BR')}
              {' / '}
              {today.goal_ml.toLocaleString('pt-BR')} ml
            </b>
            <div
              className="myplant-water-track"
              role="progressbar"
              aria-label="Meta de água de hoje"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={percent}
            >
              <span style={{ width: `${percent}%` }} />
            </div>
            <strong>{percent}%</strong>
          </div>
        </div>
      </div>

      <MyPlantScene
        stage={props.snapshot.stage}
        growthDay={props.snapshot.growth_day}
        seed={props.snapshot.planted_at ?? props.snapshot.plant_id}
        reaction={props.reaction}
        waterProgress={props.waterProgress}
        waterAmountMl={props.snapshot.settings.cup_size_ml}
        background={props.background}
        onCaptureReady={props.onCaptureReady}
      >
        <PassiveGroundLeaves
          amount={props.snapshot.passive.accrued_total}
          goldenAmount={props.snapshot.passive.accrued_golden_leaves}
          busy={props.claiming || props.watering}
          onCollect={props.onClaimPassive}
        />
      </MyPlantScene>

      <FloatingFeedbackLayer items={props.feedbacks} onExpire={props.onFeedbackExpire} />

      <div className="myplant-garden-controls myplant-garden-controls--top">
        <button
          type="button"
          className="myplant-toy-button myplant-toy-button--customize"
          onClick={props.onCustomize}
          aria-label="Personalizar planta"
        >
          <span className="myplant-toy-button__glow" aria-hidden />
          <Pencil aria-hidden strokeWidth={2.6} />
        </button>
        <button
          type="button"
          className="myplant-toy-button myplant-toy-button--camera"
          onClick={props.onShare}
          disabled={props.sharingPhoto}
          aria-label={props.sharingPhoto ? 'Preparando compartilhamento da planta' : 'Compartilhar planta'}
        >
          <span className="myplant-toy-button__glow" aria-hidden />
          {props.sharingPhoto
            ? <LoaderCircle className="is-spinning" aria-hidden strokeWidth={2.6} />
            : <Share2 aria-hidden strokeWidth={2.6} />}
        </button>
      </div>
      <div className="myplant-garden-controls myplant-garden-controls--music">
        <MyPlantMusicButton
          available={props.musicAvailable}
          muted={props.muted}
          globalEnabled={props.globalSound}
          blocked={props.musicBlocked}
          onToggle={props.onMusicToggle}
        />
      </div>
      <BeeBoostButton boost={props.snapshot.boost} onBoost={props.onBeeBoost} onMessage={props.onBeeMessage} onRefresh={props.onBoostRefresh} />

      <WaterHoldButton
        busy={props.watering || props.claiming}
        amountMl={props.snapshot.settings.cup_size_ml}
        completeToday={completeToday}
        onComplete={props.onWater}
        onHoldingChange={props.onHoldingChange}
      />
      {props.boostActive ? (
        <span className="myplant-boost-aura" aria-hidden>
          <Hexagon />
        </span>
      ) : null}
    </section>
  );
}
