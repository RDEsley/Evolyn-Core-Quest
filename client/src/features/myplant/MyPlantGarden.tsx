import { ArrowDown, ArrowUp, Camera, Droplets, LoaderCircle, LocateFixed, Pencil, Share2, Sparkles, Sprout } from 'lucide-react';
import { useState } from 'react';
import {
  isPlantDailyWaterComplete,
  plantWaterDisplayPercent,
  type GardenTime,
  type PlantExpression,
  type PlantGiftKind,
  type PlantHomeSnapshot,
  type PlantStage,
} from '@shared/myplant';
import type { LeafFlightSpawn } from '@/lib/leaf-flight';
import { BeeBoostButton } from './BeeBoostButton';
import { FloatingFeedbackLayer } from './FloatingFeedbackLayer';
import type { FloatingFeedbackItem } from './floating-feedback';
import { resolvePlantCameraOffset } from './tree3d/camera-framing';
import { resolvePlantTreeGrowth } from './tree3d/tree-growth-model';
import { MyPlantMusicButton } from './MyPlantMusicButton';
import { MyPlantGameButton } from './MyPlantGameButton';
import { MyPlantScene } from './MyPlantScene';
import { MyPlantTreeSpeech } from './MyPlantTreeSpeech';
import { PassiveGroundLeaves } from './PassiveGroundLeaves';
import { WaterHoldButton } from './WaterHoldButton';
import { MyPlantTreeLab } from './MyPlantTreeLab';
import type { MyPlantQaPreview } from './myplant-qa-preview';

interface Props {
  snapshot: PlantHomeSnapshot;
  growthDay: number;
  growthStage: PlantStage;
  previewActive: boolean;
  ageLabel: string;
  isAdmin: boolean;
  previewDay: number | null;
  onPreviewChange: (day: number | null) => void;
  adminPreview: MyPlantQaPreview;
  onAdminPreviewPatch: (patch: Partial<MyPlantQaPreview>) => void;
  onAdminPreviewReset: () => void;
  onAdminPreviewModeChange: (active: boolean) => void;
  onAdminPreviewGiftOpen: (kind: PlantGiftKind) => void;
  onAdminPreviewGrowthReplay: () => void;
  speechEnabled: boolean;
  background: GardenTime;
  reaction: PlantExpression;
  watering: boolean;
  settingsSaving: boolean;
  claiming: boolean;
  giftClaiming: boolean;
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
  onClaimPassive: (leafIds: string[], origins: LeafFlightSpawn[]) => void;
  sharingPhoto: boolean;
  onShare: () => void;
  onCustomize: () => void;
  onBeeBoost: () => void;
  onBeeActiveChange: (active: boolean) => void;
  onButterflyCollect: () => void;
  onGiftCollect: (giftId: string, origin: HTMLElement) => void;
  boostActionBusy: boolean;
  onCaptureReady: (capture: (() => Promise<string | null>) | null) => void;
  onRendererReady?: () => void;
}
export function MyPlantGarden(props: Props) {
  const [cameraOffsetY, setCameraOffsetY] = useState(0);
  const [cameraResetKey, setCameraResetKey] = useState(0);
  const [cameraToolsOpen, setCameraToolsOpen] = useState(false);
  const [treeLabOpen, setTreeLabOpen] = useState(false);
  const [rakeActive, setRakeActive] = useState(false);
  const [rakeSelectionCount, setRakeSelectionCount] = useState(0);
  const { today } = props.snapshot;
  const preview = props.adminPreview;
  const percent = plantWaterDisplayPercent(today);
  const completeToday = isPlantDailyWaterComplete(today);
  const previewOnly = props.previewActive;
  const cameraTreeHeight = resolvePlantTreeGrowth(props.growthDay, props.growthStage).height;
  const gardenTime = preview.gardenTime ?? props.background;
  const previewAppearance = {
    tree_skin_id: preview.appearance.tree_skin_id ?? props.snapshot.settings.tree_skin_id,
    ground_skin_id: preview.appearance.ground_skin_id ?? props.snapshot.settings.ground_skin_id,
    leaf_skin_id: preview.appearance.leaf_skin_id ?? props.snapshot.settings.leaf_skin_id,
  };
  const pendingLeaves = preview.pendingLeaves ?? (previewOnly ? [] : props.snapshot.passive.pending_leaves);
  const pendingGifts = preview.pendingGifts ?? (previewOnly ? [] : props.snapshot.pending_gifts);
  const boostActive = preview.beeBoostActive ?? props.boostActive;
  const butterflyAvailable = preview.butterflyAvailable ?? props.snapshot.boost.butterfly_available;
  const waterProgress = preview.hydrationProgress ?? props.waterProgress;
  const adjustCamera = (direction: -1 | 1) => {
    setCameraOffsetY((current) => resolvePlantCameraOffset(current + direction * 0.18, cameraTreeHeight));
  };
  const resetCamera = () => {
    setCameraOffsetY(0);
    setCameraResetKey((current) => current + 1);
    setCameraToolsOpen(false);
  };
  const collectLeaves = (leafIds: string[], origins: LeafFlightSpawn[]) => {
    if (preview.pendingLeaves !== null && leafIds.length > 0 && leafIds.every((id) => id.startsWith('qa-preview-leaf-'))) {
      props.onAdminPreviewPatch({ pendingLeaves: [] });
      return;
    }
    if (previewOnly) return;
    props.onClaimPassive(leafIds, origins);
  };
  return (
    <section
      className={['myplant-garden', boostActive ? 'myplant-garden--boost' : ''].filter(Boolean).join(' ')}
      data-garden-time={gardenTime}
      data-qa-preview={previewOnly ? 'active' : 'real'}
      data-qa-pending-evolution={preview.pendingEvolution ? 'true' : 'false'}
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
          <div className="myplant-hud__meta"><span>{props.ageLabel} de vida</span>{props.previewActive ? <b>Prévia admin · Dia {props.growthDay}</b> : null}{preview.pendingEvolution ? <b>evolução pendente</b> : null}</div>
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
        theme={preview.theme ?? 'default'}
        appearance={previewAppearance}
        pendingLeaves={pendingLeaves}
        pendingGifts={pendingGifts}
        passiveBusy={props.claiming || props.watering || props.giftClaiming}
        giftBusy={props.giftClaiming}
        rakeActive={rakeActive}
        boostActive={boostActive}
        butterflyAvailable={butterflyAvailable}
        onCollectPassive={collectLeaves}
        onRakeFinished={() => {
          setRakeActive(false);
          setRakeSelectionCount(0);
        }}
        onRakeSelectionChange={setRakeSelectionCount}
        onCollectButterfly={previewOnly ? undefined : props.onButterflyCollect}
        onCollectGift={props.onGiftCollect}
        reaction={props.reaction}
        waterProgress={waterProgress}
        waterAmountMl={props.snapshot.settings.cup_size_ml}
        cameraOffsetY={cameraOffsetY}
        cameraResetKey={cameraResetKey}
        background={gardenTime}
        onCaptureReady={props.onCaptureReady}
        onRendererReady={props.onRendererReady}
      >
        <PassiveGroundLeaves
          leaves={pendingLeaves}
          busy={props.claiming || props.watering || props.giftClaiming}
          raking={rakeActive}
          selectedCount={rakeSelectionCount}
          onStartRaking={() => setRakeActive(true)}
          onCancelRaking={() => {
            setRakeActive(false);
            setRakeSelectionCount(0);
          }}
          onCollectAll={collectLeaves}
        />
        <MyPlantTreeSpeech
          phrases={props.snapshot.settings.custom_phrases}
          enabled={Boolean(preview.phraseBubble ?? props.speechEnabled)
            && !rakeActive
            && !treeLabOpen
            && !props.sharingPhoto
            && !props.giftClaiming
            && !preview.pendingEvolution
            && props.reaction !== 'growth_surprise'}
        />
      </MyPlantScene>

      <FloatingFeedbackLayer items={props.feedbacks} onExpire={props.onFeedbackExpire} />

      <div className="myplant-garden-controls myplant-garden-controls--top">
        <MyPlantGameButton variant="violet" icon={Pencil} label="Personalizar planta" onClick={props.onCustomize} disabled={previewOnly} />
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
        <button
          type="button"
          className="myplant-camera-toggle"
          aria-label="Abrir controles de enquadramento"
          aria-expanded={cameraToolsOpen}
          aria-controls="myplant-camera-panel"
          onClick={() => setCameraToolsOpen((open) => !open)}
        >
          <Camera size={17} aria-hidden="true" />
        </button>
        {cameraToolsOpen ? (
          <div id="myplant-camera-panel" className="myplant-camera-panel" role="group" aria-label="Enquadramento da árvore">
            <button type="button" onClick={() => adjustCamera(1)}><ArrowUp size={16} aria-hidden="true" />Olhar mais alto</button>
            <button type="button" onClick={() => adjustCamera(-1)}><ArrowDown size={16} aria-hidden="true" />Olhar mais baixo</button>
            <button type="button" onClick={resetCamera}><LocateFixed size={16} aria-hidden="true" />Recentralizar árvore</button>
          </div>
        ) : null}
      </div>
      {props.isAdmin ? <div className="myplant-tree-lab-anchor"><MyPlantTreeLab
        isAdmin
        realGrowthDay={props.snapshot.growth_day}
        ageLabel={props.ageLabel}
        previewDay={props.previewDay}
        onPreviewChange={props.onPreviewChange}
        preview={preview}
        onOpenChange={setTreeLabOpen}
        onPreviewPatch={props.onAdminPreviewPatch}
        onPreviewReset={props.onAdminPreviewReset}
        onPreviewModeChange={props.onAdminPreviewModeChange}
        onPreviewGiftOpen={props.onAdminPreviewGiftOpen}
        onReplayGrowth={props.onAdminPreviewGrowthReplay}
      /></div> : null}
      <BeeBoostButton
        boost={props.snapshot.boost}
        disabled={props.boostActionBusy || previewOnly}
        onActivate={props.onBeeBoost}
        onActiveChange={props.onBeeActiveChange}
      />
      {butterflyAvailable ? (
        <button
          type="button"
          className="myplant-butterfly-action"
          onClick={props.onButterflyCollect}
          disabled={props.boostActionBusy || previewOnly}
          aria-label="Coletar borboleta e receber cinco minutos de boost"
        >
          Borboleta · +5 min
        </button>
      ) : null}

      <WaterHoldButton
        busy={props.watering || props.claiming || props.settingsSaving}
        previewOnly={previewOnly}
        amountMl={props.snapshot.settings.cup_size_ml}
        completeToday={completeToday}
        onComplete={props.onWater}
        onHoldingChange={props.onHoldingChange}
      />
    </section>
  );
}
