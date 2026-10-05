import { Backpack, Camera, Droplets, LoaderCircle, Palette, Pencil, Share2, Sprout } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  isPlantDailyWaterComplete,
  plantWaterDisplayPercent,
  type GardenTime,
  type PlantExpression,
  type PlantGiftKind,
  type PlantHomeSnapshot,
  type PlantStage,
} from '@shared/myplant';
import { emitLeafFlight, LEAF_FLIGHT_CANCELLED_EVENT, type LeafFlightSpawn } from '@/lib/leaf-flight';
import { successHaptic } from '@/lib/platform/native-runtime';
import { playClick, playLeafCollect, playSuccess } from '@/lib/sounds';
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
  onBeeBoost: () => Promise<{ status: string } | undefined> | { status: string } | undefined;
  onBeeActiveChange: (active: boolean) => void;
  onButterflyCollect: () => Promise<{ status: string } | undefined> | { status: string } | undefined;
  onGiftCollect: (giftId: string, origin: HTMLElement) => void;
  boostActionBusy: boolean;
  onCaptureReady: (capture: (() => Promise<string | null>) | null) => void;
  introOpen?: boolean;
  onRendererReady?: () => void;
}
const CAMERA_HINT_KEY = 'evolyn:myplant-camera-hint:v1';

function hasSeenCameraHint() {
  try { return localStorage.getItem(CAMERA_HINT_KEY) === 'seen'; } catch { return true; }
}

export function MyPlantGarden(props: Props) {
  const navigate = useNavigate();
  const [cameraFree, setCameraFree] = useState(false);
  const [treeLabOpen, setTreeLabOpen] = useState(false);
  const [rakeActive, setRakeActive] = useState(false);
  const [rakeSelectionCount, setRakeSelectionCount] = useState(0);
  const [cameraHintVisible, setCameraHintVisible] = useState(!hasSeenCameraHint());
  const [previewClock, setPreviewClock] = useState(0);
  const previewButterflyLock = useRef(false);
  const { today } = props.snapshot;
  const preview = props.adminPreview;
  const percent = plantWaterDisplayPercent(today);
  const completeToday = isPlantDailyWaterComplete(today);
  const previewOnly = props.previewActive;
  const gardenTime = preview.gardenTime ?? props.background;
  const previewAppearance = useMemo(() => ({
    theme_id: props.snapshot.settings.theme_id,
    tree_skin_id: preview.appearance.tree_skin_id ?? props.snapshot.settings.tree_skin_id,
    ground_skin_id: preview.appearance.ground_skin_id ?? props.snapshot.settings.ground_skin_id,
    leaf_skin_id: preview.appearance.leaf_skin_id ?? props.snapshot.settings.leaf_skin_id,
  }), [props.snapshot.settings.theme_id, preview.appearance.tree_skin_id, preview.appearance.ground_skin_id, preview.appearance.leaf_skin_id,
    props.snapshot.settings.tree_skin_id, props.snapshot.settings.ground_skin_id, props.snapshot.settings.leaf_skin_id]);
  const pendingLeaves = preview.pendingLeaves ?? (previewOnly ? [] : props.snapshot.passive.pending_leaves);
  const pendingGifts = preview.pendingGifts ?? (previewOnly ? [] : props.snapshot.pending_gifts);
  const boostActive = previewOnly && preview.beeBoostUntil
    ? Date.parse(preview.beeBoostUntil) > previewClock
    : preview.beeBoostActive ?? props.boostActive;
  const butterflyAvailable = preview.butterflyAvailable ?? props.snapshot.boost.butterfly_available;
  const previewButterflyAvailable = previewOnly && preview.butterflyAvailable === true;
  const butterflyDisabled = props.boostActionBusy || (previewOnly && !previewButterflyAvailable);
  const shownBoost = previewOnly && preview.beeBoostActive !== null
    ? { ...props.snapshot.boost, active: boostActive, multiplier: boostActive ? 3 : 1, boost_until: boostActive ? preview.beeBoostUntil : null }
    : props.snapshot.boost;
  const waterProgress = preview.hydrationProgress ?? props.waterProgress;
  useEffect(() => {
    if (!cameraHintVisible || props.introOpen) return undefined;
    const timer = window.setTimeout(() => setCameraHintVisible(false), 7_000);
    try { localStorage.setItem(CAMERA_HINT_KEY, 'seen'); } catch { /* Hint can still be dismissed for this visit. */ }
    return () => window.clearTimeout(timer);
  }, [cameraHintVisible, props.introOpen]);
  useEffect(() => {
    if (!previewOnly || !preview.beeBoostUntil) return undefined;
    const update = () => setPreviewClock(Date.now());
    update();
    const timer = window.setInterval(update, 1_000);
    return () => window.clearInterval(timer);
  }, [previewOnly, preview.beeBoostUntil]);
  useEffect(() => {
    if (butterflyAvailable) previewButterflyLock.current = false;
  }, [butterflyAvailable]);
  const dismissCameraHint = () => {
    setCameraHintVisible(false);
    try { localStorage.setItem(CAMERA_HINT_KEY, 'seen'); } catch { /* Best-effort preference. */ }
  };
  const collectLeaves = (leafIds: string[], origins: LeafFlightSpawn[]) => {
    if (preview.pendingLeaves !== null && leafIds.length > 0 && leafIds.every((id) => id.startsWith('qa-preview-leaf-'))) {
      playLeafCollect(preview.pendingLeaves.some((leaf) => leafIds.includes(leaf.id) && leaf.tone === 'golden') ? 'golden' : 'leaf');
      props.onAdminPreviewPatch({ pendingLeaves: [] });
      return;
    }
    if (previewOnly || !props.snapshot.passive.claimable) return;
    props.onClaimPassive(leafIds, origins);
  };
  const collectButterfly = async () => {
    if (butterflyDisabled) return;
    if (previewButterflyAvailable) {
      if (previewButterflyLock.current) return;
      previewButterflyLock.current = true;
      playClick();
      props.onAdminPreviewPatch({
        butterflyAvailable: false,
        butterflyPreviewCollected: true,
        beeBoostActive: true,
        beeBoostUntil: new Date(Date.now() + 5 * 60_000).toISOString(),
      });
      playSuccess();
      void successHaptic();
      return;
    }
    playClick();
    const result = await props.onButterflyCollect();
    if (result?.status === 'activated') {
      playSuccess();
      void successHaptic();
    }
  };
  return (
    <section
      className={['myplant-garden', boostActive ? 'myplant-garden--boost' : '', cameraFree ? 'myplant-garden--camera-free' : ''].filter(Boolean).join(' ')}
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

      <Link to="/myplant/customize" className="myplant-hud" aria-label={`Editar nome e frases de ${props.snapshot.display_name}`} onClick={playClick}>
        <span className="myplant-hud__avatar" aria-hidden><Sprout strokeWidth={2.6} /></span>
        <span className="myplant-hud__identity">
          <h1 id="myplant-title">{props.snapshot.display_name}</h1>
          <div className="myplant-hud__meta"><span>{props.ageLabel}</span><b>{props.growthDay}/30 dias de cuidado</b>{props.previewActive ? <b>Prévia admin</b> : null}{preview.pendingEvolution ? <b>evolução pendente</b> : null}</div>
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
        </span>
        <Pencil className="myplant-hud__edit" size={14} aria-hidden />
      </Link>

      {props.snapshot.today.care_plant_id && props.snapshot.today.care_plant_id !== props.snapshot.plant_id ? <p className="myplant-care-target" role="status">A água de hoje continua em {props.snapshot.today.care_plant_name ?? 'sua árvore anterior'}. O crescimento de {props.snapshot.display_name} começa no próximo dia de cuidado.</p> : null}

      <MyPlantScene
        stage={props.growthStage}
        growthDay={props.growthDay}
        seed={props.snapshot.planted_at ?? props.snapshot.plant_id}
        theme={preview.theme ?? 'default'}
        species={props.snapshot.species}
        appearance={previewAppearance}
        pendingLeaves={pendingLeaves}
        pendingGifts={pendingGifts}
        passiveBusy={props.claiming || props.watering || props.giftClaiming}
        giftBusy={props.giftClaiming}
        rakeActive={rakeActive}
        cameraFree={cameraFree}
        boostActive={boostActive}
        butterflyAvailable={butterflyAvailable}
        onCollectPassive={collectLeaves}
        onRakeFinished={() => {
          setRakeActive(false);
          setRakeSelectionCount(0);
        }}
        onRakeSelectionChange={setRakeSelectionCount}
        onRakeTouch={(origins) => {
          if (previewOnly || !props.snapshot.passive.claimable) return;
          const common = origins.filter((origin) => origin.tone !== 'golden');
          const golden = origins.filter((origin) => origin.tone === 'golden');
          if (common.length > 0) emitLeafFlight(common.length, 'leaf', common.slice(0, 8));
          if (golden.length > 0) emitLeafFlight(golden.length, 'golden', golden.slice(0, 5));
        }}
        onRakeCancelled={() => window.dispatchEvent(new Event(LEAF_FLIGHT_CANCELLED_EVENT))}
        onCollectButterfly={() => void collectButterfly()}
        onCollectGift={props.onGiftCollect}
        reaction={props.reaction}
        waterProgress={waterProgress}
        waterAmountMl={props.snapshot.settings.cup_size_ml}
        background={gardenTime}
        onCaptureReady={props.onCaptureReady}
        onRendererReady={props.onRendererReady}
      >
        <PassiveGroundLeaves
          leaves={pendingLeaves}
          busy={props.claiming || props.watering || props.giftClaiming}
          disabled={cameraFree}
          raking={rakeActive}
          onStartRaking={() => setRakeActive(true)}
          onCancelRaking={() => {
            setRakeActive(false);
            setRakeSelectionCount(0);
            window.dispatchEvent(new Event(LEAF_FLIGHT_CANCELLED_EVENT));
          }}
          onCollectAll={collectLeaves}
        />
        <MyPlantTreeSpeech
          phrases={props.snapshot.settings.custom_phrases}
          enabled={Boolean(preview.phraseBubble ?? props.speechEnabled)
            && !rakeActive
            && !cameraFree
            && !treeLabOpen
            && !props.sharingPhoto
            && !props.giftClaiming
            && !preview.pendingEvolution
            && props.reaction !== 'growth_surprise'}
        />
      </MyPlantScene>

      <FloatingFeedbackLayer items={props.feedbacks} onExpire={props.onFeedbackExpire} />

      <div className="myplant-garden-controls myplant-garden-controls--top">
        <MyPlantGameButton variant="violet" icon={Palette} label="Coleção e personalização visual" title="Coleção" onClick={() => navigate('/myplant/collection')} disabled={previewOnly} />
        <MyPlantGameButton variant="amber" icon={Backpack} label="Inventário" title="Inventário" onClick={() => navigate('/myplant/inventory')} />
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
        <div className="myplant-camera-anchor">
          <button
            type="button"
            className="myplant-camera-toggle"
            aria-label={cameraFree ? 'Sair da câmera livre' : 'Ativar câmera livre'}
            title={cameraFree ? 'Sair da câmera livre' : 'Câmera livre'}
            aria-pressed={cameraFree}
            onClick={() => {
              playClick();
              dismissCameraHint();
              setRakeActive(false);
              setRakeSelectionCount(0);
              if (rakeActive) window.dispatchEvent(new Event(LEAF_FLIGHT_CANCELLED_EVENT));
              setCameraFree((active) => !active);
            }}
          >
            <Camera size={17} aria-hidden="true" />
          </button>
          {cameraHintVisible && !props.introOpen ? <span className="myplant-camera-hint" role="status">Câmera livre · arraste para girar e aproxime com dois dedos</span> : null}
        </div>
      </div>
      {props.isAdmin ? <div className="myplant-tree-lab-anchor"><MyPlantTreeLab
        isAdmin
        realGrowthDay={props.snapshot.growth_day}
        realBoost={props.snapshot.boost}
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
        boost={shownBoost}
        disabled={props.boostActionBusy || previewOnly}
        onActivate={() => props.onBeeBoost()}
        onActiveChange={(active) => {
          if (!previewOnly) props.onBeeActiveChange(active);
          else if (!active && preview.beeBoostUntil) props.onAdminPreviewPatch({ beeBoostActive: false, beeBoostUntil: null });
        }}
      />
      {butterflyAvailable ? (
        <button
          type="button"
          className="myplant-butterfly-action"
          onClick={() => void collectButterfly()}
          disabled={butterflyDisabled}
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
      {rakeActive && pendingLeaves.length > 0 ? (
        <span className="myplant-rake-hint" role="status" aria-live="polite">
          Segure e arraste sobre as folhas{rakeSelectionCount > 0 ? ` · ${rakeSelectionCount}` : ''}
        </span>
      ) : null}
    </section>
  );
}
