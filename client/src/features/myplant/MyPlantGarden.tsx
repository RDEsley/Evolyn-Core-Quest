import { Droplets, LoaderCircle, Pencil, Share2, Sparkles, Sprout } from 'lucide-react';
import {
  isPlantDailyWaterComplete,
  plantWaterDisplayPercent,
  type GardenTime,
  type PlantExpression,
  type PlantHomeSnapshot,
  type PlantStage,
} from '@shared/myplant';
import type { LeafFlightSpawn } from '@/lib/leaf-flight';
import { BeeBoostButton } from './BeeBoostButton';
import { FloatingFeedbackLayer } from './FloatingFeedbackLayer';
import type { FloatingFeedbackItem } from './floating-feedback';
import { MyPlantMusicButton } from './MyPlantMusicButton';
import { MyPlantGameButton } from './MyPlantGameButton';
import { MyPlantScene } from './MyPlantScene';
import { MyPlantTreeSpeech } from './MyPlantTreeSpeech';
import { PassiveGroundLeaves } from './PassiveGroundLeaves';
import { WaterHoldButton } from './WaterHoldButton';
import { MyPlantTreeLab } from './MyPlantTreeLab';

interface Props {
  snapshot: PlantHomeSnapshot;
  growthDay: number;
  growthStage: PlantStage;
  previewActive: boolean;
  ageLabel: string;
  isAdmin: boolean;
  previewDay: number | null;
  onPreviewChange: (day: number | null) => void;
  speechEnabled: boolean;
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
  onBeeBoost: () => void;
  onBeeActiveChange: (active: boolean) => void;
  onButterflyCollect: () => void;
  boostActionBusy: boolean;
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
          <span><Sparkles size={12} aria-hidden /> MyPlant · Dia {props.growthDay} de 30</span>
          <h1 id="myplant-title">{props.snapshot.display_name}</h1>
          <div className="myplant-hud__meta"><span>{props.ageLabel} de vida</span>{props.previewActive ? <b>Prévia admin · Dia {props.growthDay}</b> : null}</div>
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
        stage={props.growthStage}
        growthDay={props.growthDay}
        seed={props.snapshot.planted_at ?? props.snapshot.plant_id}
        appearance={props.snapshot.settings}
        passiveTotal={props.snapshot.passive.accrued_total}
        passiveGolden={props.snapshot.passive.accrued_golden_leaves}
        passiveBusy={props.claiming || props.watering}
        boostActive={props.boostActive}
        butterflyAvailable={props.snapshot.boost.butterfly_available}
        onCollectPassive={props.onClaimPassive}
        onActivateBee={props.onBeeBoost}
        onCollectButterfly={props.onButterflyCollect}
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
        <MyPlantTreeSpeech phrases={props.snapshot.settings.custom_phrases} enabled={props.speechEnabled} />
      </MyPlantScene>

      <FloatingFeedbackLayer items={props.feedbacks} onExpire={props.onFeedbackExpire} />

      <div className="myplant-garden-controls myplant-garden-controls--top">
        <MyPlantGameButton variant="violet" icon={Pencil} label="Personalizar planta" onClick={props.onCustomize} />
        <MyPlantGameButton
          variant="blue"
          icon={props.sharingPhoto ? LoaderCircle : Share2}
          label={props.sharingPhoto ? 'Preparando compartilhamento da planta' : 'Compartilhar planta'}
          onClick={props.onShare}
          disabled={props.sharingPhoto}
          className={props.sharingPhoto ? 'is-spinning' : ''}
        />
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
      {props.isAdmin ? <div className="myplant-tree-lab-anchor"><MyPlantTreeLab isAdmin realGrowthDay={props.snapshot.growth_day} ageLabel={props.ageLabel} previewDay={props.previewDay} onPreviewChange={props.onPreviewChange} /></div> : null}
      <BeeBoostButton
        boost={props.snapshot.boost}
        disabled={props.boostActionBusy}
        onActivate={props.onBeeBoost}
        onActiveChange={props.onBeeActiveChange}
      />
      {props.snapshot.boost.butterfly_available ? (
        <button
          type="button"
          className="myplant-butterfly-action"
          onClick={props.onButterflyCollect}
          disabled={props.boostActionBusy}
          aria-label="Coletar borboleta e receber cinco minutos de boost"
        >
          Borboleta · +5 min
        </button>
      ) : null}

      <WaterHoldButton
        busy={props.watering || props.claiming}
        amountMl={props.snapshot.settings.cup_size_ml}
        completeToday={completeToday}
        onComplete={props.onWater}
        onHoldingChange={props.onHoldingChange}
      />
    </section>
  );
}
