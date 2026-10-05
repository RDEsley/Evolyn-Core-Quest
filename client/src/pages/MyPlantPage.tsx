import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { BellRing, CircleHelp, Droplets, Gift, Leaf, RefreshCw, Sprout, X } from 'lucide-react';
import { useReducedMotion } from 'framer-motion';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  formatPlantAgeLabel,
  resolvePlantStage,
  resolveGardenTime,
  resolvePlantLevel,
  resolveRecommendedWaterGoalMl,
  resolvePlantAgeDays,
  normalizePlantGiftRewards,
  isPlantGrowthGiftMilestone,
  type PlantExpression,
  type PlantGiftKind,
  type PlantGiftReward,
  type PlantHomeSnapshot,
  type PlantSettings,
} from '@shared/myplant';
import {
  claimMyPlantGrowthReward,
  claimMyPlantGift,
  getMyPlantHome,
  harvestMyPlantLeaves,
  updateMyPlantSettings,
  activateMyPlantBoost,
  waterMyPlant,
  activePlantTarget,
} from '@/lib/api/plant';
import { emitWalletChanged } from '@/lib/wallet-events';
import { emitLeafFlight, LEAF_FLIGHT_CANCELLED_EVENT, type LeafFlightSpawn } from '@/lib/leaf-flight';
import { emitXpEarned } from '@/lib/xp-orbs';
import { successHaptic } from '@/lib/platform/native-runtime';
import {
  playClick,
  playPlantGrowthSound,
  playPlantHappy,
  playLeafCollect,
  playPlantWaterComplete,
  playSuccess,
  playTabSwitch,
  preloadEventSounds,
  stopPlantGrowthSound,
} from '@/lib/sounds/engine';
import { useAuth } from '@/hooks/useAuth';
import { idempotencyKeyToUuid } from '@shared/utils/idempotency';
import { MyPlantGarden } from '@/features/myplant/MyPlantGarden';
import { getMyPlantSnapshotCacheKey, persistMyPlantSnapshot } from '@/features/myplant/myplant-snapshot-cache';
import { requestWateringWithRecovery } from '@/features/myplant/watering-request';
import { MyPlantShareCard } from '@/features/myplant/MyPlantShareCard';
import { GrowthTrack } from '@/features/myplant/GrowthTrack';
import { MyPlantGiftOpening, type MyPlantGiftReceipt } from '@/features/myplant/MyPlantGiftOpening';
import { MyPlantReminderPanel } from '@/features/myplant/MyPlantReminderPanel';
import { MyPlantProductionCard } from '@/features/myplant/MyPlantProductionCard';
import { LottieView } from '@/components/ui/LottieView';
import { useLottieAsset } from '@/hooks/useLottieAsset';
import { EMPTY_MYPLANT_QA_PREVIEW, type MyPlantQaPreview } from '@/features/myplant/myplant-qa-preview';
import { useMyPlantMusicContext } from '@/features/myplant/MyPlantMusicContext';
import { showGameToast } from '@/lib/game-toast';
import { exportElementBlob, shareOrDownloadImage } from '@/lib/share-card';
import { PageLoader } from '@/components/ui/PageLoader';
import { Modal } from '@/components/ui/Modal';
import {
  createFloatingFeedback,
  enqueueFloatingFeedback,
  type FloatingFeedbackItem,
  type FloatingFeedbackKind,
} from '@/features/myplant/floating-feedback';
import '@/features/myplant/myplant.css';
import '@/features/myplant/myplant-workbench-mobile.css';
import '@/features/myplant/myplant-world.css';

type WorkbenchView = 'care' | 'hydration' | 'notifications';
type PlantSceneCapture = () => Promise<string | null>;
interface MyPlantSharePreview { blob: Blob; url: string; filename: string; message: string }
const MYPLANT_INTRO_KEY = 'evolyn:myplant-intro:v3';
const TREE_INTRO_LOTTIE_URL = '/assets/tree-animation.json';

function shouldShowMyPlantIntro(userId: string | undefined) {
  if (!userId) return false;
  try {
    return localStorage.getItem(`${MYPLANT_INTRO_KEY}:${userId}`) !== 'seen';
  } catch {
    return true;
  }
}

function readCachedSnapshot(cacheKey: string): PlantHomeSnapshot | null {
  try {
    const value = JSON.parse(localStorage.getItem(cacheKey) ?? 'null') as Partial<PlantHomeSnapshot> | null;
    if (!value?.plant_id || !value.today || !value.passive || !value.stage) return null;
    return {
      ...value,
      display_name: value.display_name || 'Broto Evolyn',
      level: value.level ?? resolvePlantLevel(value.growth_day ?? 0),
      settings: {
        reminders_enabled: false,
        reminder_start: '08:00',
        reminder_end: '20:00',
        reminder_interval_minutes: 180,
        cup_size_ml: 250,
        daily_water_goal_ml: value.today.goal_ml,
        ...value.settings,
        water_goal_mode: value.settings?.water_goal_mode ?? 'standard',
      },
      rewards: value.rewards ?? [],
      pending_gifts: Array.isArray(value.pending_gifts) ? value.pending_gifts : [],
      boost: value.boost ?? {
        active: false,
        boost_until: null,
        multiplier: 1,
        free_used_today: false,
        rewarded_ads_used: 0,
        rewarded_ads_remaining: 3,
        rewarded_ads_available: false,
        butterfly_available: false,
        butterfly_next_check_at: null,
        golden_bonus_pp: 0,
      },
      passive: {
        ...value.passive,
        accrued_golden_leaves: Number(value.passive?.accrued_golden_leaves) || 0,
        accrued_total: Number(value.passive?.accrued_total) || Number(value.passive?.accrued_leaves) || 0,
        pending_leaves: Array.isArray(value.passive?.pending_leaves) ? value.passive.pending_leaves : [],
      },
    } as PlantHomeSnapshot;
  } catch {
    return null;
  }
}

export function MyPlantPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const processedWaterNotificationRef = useRef<string | null>(null);
  const handleWaterRef = useRef<((amountMl?: number, idempotencyKey?: string) => Promise<boolean>) | null>(null);
  const pendingWaterKeysRef = useRef(new Map<string, string>());
  const waterActionLockRef = useRef(false);
  const pendingHarvestRef = useRef<{ leafIds: string[]; idempotencyKey: string } | null>(null);
  const pendingGiftClaimKeysRef = useRef(new Map<string, string>());
  const pendingGiftWalletEventsRef = useRef<Awaited<ReturnType<typeof claimMyPlantGift>>['wallet_events']>([]);
  const pendingGiftRewardsRef = useRef<PlantGiftReward[]>([]);
  const pendingGiftUserRef = useRef<Awaited<ReturnType<typeof claimMyPlantGift>>['user'] | null>(null);
  const giftSettlementDoneRef = useRef(false);
  const giftActionLockRef = useRef(false);
  const { user, applyUser } = useAuth();
  const currentAccountIdRef = useRef(user?.id);
  useLayoutEffect(() => {
    currentAccountIdRef.current = user?.id;
    pendingGiftWalletEventsRef.current = [];
    pendingGiftRewardsRef.current = [];
    pendingGiftUserRef.current = null;
    return () => { currentAccountIdRef.current = undefined; };
  }, [user?.id]);
  const isCurrentAccount = useCallback(() => !!currentAccountIdRef.current && currentAccountIdRef.current === user?.id, [user?.id]);
  const cacheKey = getMyPlantSnapshotCacheKey(user?.id);
  const [snapshotState, setSnapshotState] = useState(() => ({
    cacheKey,
    snapshot: null as PlantHomeSnapshot | null,
  }));
  const cachedSnapshotRef = useRef({ cacheKey, snapshot: readCachedSnapshot(cacheKey) });
  const snapshot = snapshotState.cacheKey === cacheKey ? snapshotState.snapshot : null;
  const [bootState, setBootState] = useState(() => ({ cacheKey, booting: true }));
  const booting = bootState.cacheKey === cacheKey ? bootState.booting : true;
  const [error, setError] = useState<string | null>(null);
  const [watering, setWatering] = useState(false);
  const [claiming, setClaiming] = useState(false);
  const [claimingDay, setClaimingDay] = useState<number | null>(null);
  const [giftClaimingId, setGiftClaimingId] = useState<string | null>(null);
  const [giftSelection, setGiftSelection] = useState<{ id: string; kind: PlantGiftKind; preview: boolean } | null>(null);
  const [giftReceipt, setGiftReceipt] = useState<MyPlantGiftReceipt | null>(null);
  const [giftError, setGiftError] = useState<string | null>(null);
  const [reaction, setReaction] = useState<PlantExpression>('idle');
  const [waterProgress, setWaterProgress] = useState(0);
  const [feedbacks, setFeedbacks] = useState<FloatingFeedbackItem[]>([]);
  const [background, setBackground] = useState(resolveGardenTime);
  const [sharingPhoto, setSharingPhoto] = useState(false);
  const [sharePreview, setSharePreview] = useState<MyPlantSharePreview | null>(null);
  const [shareSceneImage, setShareSceneImage] = useState<string | null>(null);
  const shareCardRef = useRef<HTMLElement | null>(null);
  const sceneCaptureRef = useRef<PlantSceneCapture | null>(null);
  const [workbenchView, setWorkbenchView] = useState<WorkbenchView>('care');
  const [adminPreview, setAdminPreview] = useState<MyPlantQaPreview>(EMPTY_MYPLANT_QA_PREVIEW);
  const [adminPreviewMode, setAdminPreviewMode] = useState(false);
  const hydrationScrollFrameRef = useRef<number | null>(null);
  const [previewGrowthDay, setPreviewGrowthDay] = useState<number | null>(null);
  const [boostActive, setBoostActive] = useState(false);
  const [boostActionBusy, setBoostActionBusy] = useState(false);
  const boostActionLock = useRef(false);
  const [settingsSaving, setSettingsSaving] = useState(false);
  const [introOpen, setIntroOpen] = useState(() => shouldShowMyPlantIntro(user?.id));
  const [sceneReady, setSceneReady] = useState(false);
  const requestVersion = useRef(0);
  const reactionTimer = useRef<number | undefined>(undefined);
  const globalSound = user?.preferencias?.som_habilitado ?? true;
  const music = useMyPlantMusicContext();
  const reduceMotion = useReducedMotion();
  const introTreeAnimation = useLottieAsset(TREE_INTRO_LOTTIE_URL, introOpen && !reduceMotion);

  useEffect(() => {
    setIntroOpen(shouldShowMyPlantIntro(user?.id));
  }, [user?.id]);

  useEffect(() => () => {
    if (sharePreview?.url) URL.revokeObjectURL(sharePreview.url);
  }, [sharePreview?.url]);

  const registerSceneCapture = useCallback((capture: PlantSceneCapture | null) => {
    sceneCaptureRef.current = capture;
  }, []);
  const handleSceneReady = useCallback(() => setSceneReady(true), []);

  const commitSnapshot = useCallback(
    (next: PlantHomeSnapshot) => {
      if (!isCurrentAccount()) return;
      const current = cachedSnapshotRef.current;
      if (current.cacheKey !== cacheKey) return;
      if (current.cacheKey === cacheKey && (current.snapshot?.active_revision ?? 0) > (next.active_revision ?? 0)) return;
      setSnapshotState({ cacheKey, snapshot: next });
      setBoostActive(next.boost?.active === true);
      cachedSnapshotRef.current = { cacheKey, snapshot: next };
      persistMyPlantSnapshot(cacheKey, next);
    },
    [cacheKey, isCurrentAccount],
  );

  const pushFeedback = useCallback((text: string, kind: FloatingFeedbackKind = 'info') => {
    const feedback = createFloatingFeedback(text, kind);
    setFeedbacks((current) => enqueueFloatingFeedback(current, feedback));
  }, []);

  const expireFeedback = useCallback((id: string) => {
    setFeedbacks((current) => current.filter((item) => item.id !== id));
  }, []);

  const load = useCallback(async () => {
    if (!isCurrentAccount()) return;
    const version = ++requestVersion.current;
    setError(null);
    const cached = cachedSnapshotRef.current.cacheKey === cacheKey
      ? cachedSnapshotRef.current.snapshot
      : readCachedSnapshot(cacheKey);
    cachedSnapshotRef.current = { cacheKey, snapshot: cached };
    setBootState({ cacheKey, booting: true });
    try {
      const next = await getMyPlantHome();
      if (version !== requestVersion.current) return;
      commitSnapshot(next);
    } catch {
      if (version !== requestVersion.current) return;
      if (cached) commitSnapshot(cached);
      setError('Sem conexão. Você ainda pode ver o último estado salvo.');
    } finally {
      if (version === requestVersion.current) setBootState({ cacheKey, booting: false });
    }
  }, [cacheKey, commitSnapshot, isCurrentAccount]);

  useEffect(() => setSceneReady(false), [cacheKey]);
  useEffect(() => { setGiftSelection(null); setGiftReceipt(null); setGiftError(null); }, [cacheKey]);

  useEffect(() => {
    void load();
    return () => {
      requestVersion.current += 1;
    };
  }, [load]);

  useEffect(
    () => () => {
      if (reactionTimer.current) window.clearTimeout(reactionTimer.current);
      setFeedbacks([]);
    },
    [],
  );

  useEffect(() => {
    preloadEventSounds(['plantWatering', 'plantGrownUp']);
    return () => stopPlantGrowthSound(80);
  }, []);

  useEffect(() => () => {
    if (hydrationScrollFrameRef.current !== null) {
      window.cancelAnimationFrame(hydrationScrollFrameRef.current);
    }
  }, []);

  useEffect(() => {
    const update = () => setBackground(resolveGardenTime());
    const timer = window.setInterval(update, 60_000);
    document.addEventListener('visibilitychange', update);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', update);
    };
  }, []);

  useEffect(() => {
    if (background !== 'night' || reaction !== 'idle') return;
    const sleepTimer = window.setTimeout(() => setReaction('sleep'), 30_000);
    return () => window.clearTimeout(sleepTimer);
  }, [background, reaction]);

  const reactFor = (next: PlantExpression, duration = 1_650) => {
    setReaction(next);
    if (reactionTimer.current) window.clearTimeout(reactionTimer.current);
    reactionTimer.current = window.setTimeout(() => setReaction('idle'), duration);
  };

  const patchAdminPreview = (patch: Partial<MyPlantQaPreview>) => {
    setAdminPreview((current) => ({
      ...current,
      ...patch,
      appearance: patch.appearance ? { ...current.appearance, ...patch.appearance } : current.appearance,
    }));
    setAdminPreviewMode(true);
  };

  const resetAdminPreview = () => {
    setAdminPreview(EMPTY_MYPLANT_QA_PREVIEW);
    setAdminPreviewMode(false);
  };

  const openAdminPreviewGift = (kind: PlantGiftKind) => {
    if (user?.role !== 'admin') return;
    setGiftSelection({ id: `qa-preview-gift:${kind}`, kind, preview: true });
    setGiftReceipt(null);
    setGiftError(null);
    pendingGiftWalletEventsRef.current = [];
    pendingGiftRewardsRef.current = [];
    pendingGiftUserRef.current = null;
    giftSettlementDoneRef.current = false;
  };

  const replayAdminPreviewGrowth = () => {
    if (user?.role === 'admin' && globalSound) playPlantGrowthSound(playPlantHappy);
  };

  const handleWater = async (
    amountMl = snapshot?.settings.cup_size_ml ?? 250,
    requestedIdempotencyKey?: string,
  ): Promise<boolean> => {
    if (waterActionLockRef.current || watering || claiming || settingsSaving || ![150, 200, 250, 300, 350, 500].includes(amountMl)) return false;
    waterActionLockRef.current = true;
    const waterKey = `${cacheKey}:${snapshot?.plant_id}:${snapshot?.active_revision}:${snapshot?.today.day_key}:${amountMl}`;
    const idempotencyKey = requestedIdempotencyKey
      ?? pendingWaterKeysRef.current.get(waterKey)
      ?? crypto.randomUUID();
    pendingWaterKeysRef.current.set(waterKey, idempotencyKey);
    requestVersion.current += 1;
    setWatering(true);
    const previousStage = snapshot?.stage;
    try {
      const result = await requestWateringWithRecovery(
        () => waterMyPlant(idempotencyKey, amountMl, snapshot ? activePlantTarget(snapshot) : undefined),
      );
      if (!isCurrentAccount()) return false;
      pendingWaterKeysRef.current.delete(waterKey);
      if (result.snapshot) {
        requestVersion.current += 1;
        commitSnapshot(result.snapshot);
      }
      else {
        pushFeedback('Rega salva. Atualizando o estado da planta...', 'info');
        void load();
      }
      pushFeedback(`+${amountMl} ml`, 'water');
      playPlantWaterComplete();
      void successHaptic();
      if (result.growth_advanced && result.snapshot && result.snapshot.stage !== previousStage) {
        playPlantGrowthSound(playPlantHappy);
        reactFor('growth_surprise', 1_350);
        pushFeedback('Crescimento +1 dia', 'growth');
      } else if (result.growth_advanced && !result.snapshot) {
        playPlantGrowthSound(playPlantHappy);
        reactFor('growth_surprise', 1_350);
        pushFeedback('Crescimento registrado. Sincronizando...', 'growth');
      } else {
        reactFor(result.snapshot?.today.growth_awarded ? 'complete_today' : 'happy');
      }
      return true;
    } catch {
      reactFor('waiting', 1_200);
      pushFeedback('Não foi possível confirmar a rega. Sincronizando; tente novamente em instantes.', 'info');
      void load();
      return false;
    } finally {
      waterActionLockRef.current = false;
      setWatering(false);
      setWaterProgress(0);
    }
  };

  const notificationWaterActionKey = searchParams.get('notification_action') === 'water'
    ? searchParams.get('occurrence_key')
    : null;
  const notificationCupSizeMl = snapshot?.settings.cup_size_ml;
  useEffect(() => {
    handleWaterRef.current = handleWater;
  });
  useEffect(() => {
    if (
      !notificationWaterActionKey ||
      notificationCupSizeMl === undefined ||
      processedWaterNotificationRef.current === notificationWaterActionKey
    ) return;
    processedWaterNotificationRef.current = notificationWaterActionKey;
    void idempotencyKeyToUuid(`myplant-water:${notificationWaterActionKey}`).then(async (key) => {
      const saved = await handleWaterRef.current?.(notificationCupSizeMl, key);
      if (saved) {
        const next = new URLSearchParams(searchParams);
        next.delete('notification_action');
        next.delete('reminder_id');
        next.delete('occurrence_key');
        next.delete('amount_ml');
        setSearchParams(next, { replace: true });
      }
    });
  }, [notificationWaterActionKey, notificationCupSizeMl, searchParams, setSearchParams]);

  const handleClaimPassive = async (leafIds: string[], origins: LeafFlightSpawn[]) => {
    if (claiming || watering || leafIds.length === 0 || !snapshot?.passive.claimable) return;
    const stableIds = [...new Set(leafIds)].sort();
    if (stableIds.length !== leafIds.length) return;
    const pending = pendingHarvestRef.current;
    const sameRetry = pending !== null
      && pending.leafIds.length === stableIds.length
      && pending.leafIds.every((id, index) => id === stableIds[index]);
    const idempotencyKey = sameRetry && pending ? pending.idempotencyKey : crypto.randomUUID();
    pendingHarvestRef.current = { leafIds: stableIds, idempotencyKey };
    requestVersion.current += 1;
    setClaiming(true);
    const prior = snapshot;

    const applyHarvest = (result: Awaited<ReturnType<typeof harvestMyPlantLeaves>>) => {
      if (!isCurrentAccount()) return;
      pendingHarvestRef.current = null;
      commitSnapshot(result.snapshot);
      applyUser(result.user);
      if (result.golden_leaves > 0) playLeafCollect('golden');
      else if (result.leaves > 0) playLeafCollect('leaf');
      if (result.wallet_event.length > 0) {
        const commonOrigins = origins.filter((spawn) => spawn.tone !== 'golden');
        const goldenOrigins = origins.filter((spawn) => spawn.tone === 'golden');
        if (origins.length === 0) emitLeafFlight(result.leaves, 'leaf', commonOrigins.length > 0 ? commonOrigins : null);
        for (const event of result.wallet_event) emitWalletChanged(event);
        if (origins.length === 0) emitLeafFlight(result.golden_leaves, 'golden', goldenOrigins.length > 0 ? goldenOrigins : null);
      } else if (origins.length > 0) {
        window.dispatchEvent(new Event(LEAF_FLIGHT_CANCELLED_EVENT));
      }
      reactFor('happy');
      const rewards = [
        ...(result.leaves > 0 ? [`+${result.leaves} Folhas`] : []),
        ...(result.golden_leaves > 0 ? [`+${result.golden_leaves} Folha${result.golden_leaves === 1 ? '' : 's'} Dourada${result.golden_leaves === 1 ? '' : 's'}`] : []),
      ];
      pushFeedback(rewards.length > 0 ? rewards.join(' \u00b7 ') : 'As pr\u00f3ximas Folhas ainda est\u00e3o crescendo.', result.golden_leaves > 0 ? 'reward' : 'leaves');
    };

    try {
      applyHarvest(await harvestMyPlantLeaves(stableIds, idempotencyKey, snapshot ? activePlantTarget(snapshot) : undefined));
    } catch {
      try {
        // The first response can be lost after commit; retrying the same key safely recovers its receipt.
        applyHarvest(await harvestMyPlantLeaves(stableIds, idempotencyKey, snapshot ? activePlantTarget(snapshot) : undefined));
      } catch {
        try {
          commitSnapshot(await getMyPlantHome());
        } catch {
          commitSnapshot(prior);
        }
        pushFeedback('Não foi possível sincronizar a colheita. As Folhas continuam salvas no jardim.', 'error');
        if (origins.length > 0) window.dispatchEvent(new Event(LEAF_FLIGHT_CANCELLED_EVENT));
      }
    } finally {
      setClaiming(false);
    }
  };

  const handleReward = async (day: number, origin?: HTMLElement) => {
    if (claimingDay !== null) return;
    setClaimingDay(day);
    try {
      const result = await claimMyPlantGrowthReward(day, crypto.randomUUID(), snapshot?.plant_id);
      if (!isCurrentAccount()) return;
      commitSnapshot(result.snapshot);
      applyUser(result.user);
      if (result.gift) {
        reactFor('happy');
        pushFeedback('Presente liberado na árvore!', 'reward');
      } else if (result.status === 'claimed') {
        playSuccess();
        for (const event of result.wallet_events) {
          emitLeafFlight(event.delta, event.currency === 'leaves' ? 'leaf' : 'golden', origin);
          emitWalletChanged(event);
        }
        reactFor('happy');
        const rewardCopy = [
          ...(result.reward.leaves > 0 ? [`+${result.reward.leaves} Folhas`] : []),
          ...(result.reward.golden_leaves > 0 ? [`+${result.reward.golden_leaves} Folha${result.reward.golden_leaves === 1 ? '' : 's'} Dourada${result.reward.golden_leaves === 1 ? '' : 's'}`] : []),
        ].join(' · ');
        pushFeedback(rewardCopy || 'Recompensa coletada.', 'reward');
      } else {
        pushFeedback('Recompensa já coletada.', 'info');
      }
    } catch {
      pushFeedback('Não foi possível coletar essa recompensa.', 'error');
    } finally {
      setClaimingDay(null);
    }
  };

  const handleOpenGift = (giftId: string) => {
    if (giftId.startsWith('qa-preview-gift:')) {
      const kind = giftId.slice('qa-preview-gift:'.length);
      if (user?.role === 'admin' && (kind === 'evolution' || kind === 'watering' || kind === 'mega')) {
        openAdminPreviewGift(kind);
      }
      return;
    }
    if (adminPreviewMode || giftSelection || giftActionLockRef.current) return;
    const gift = snapshot?.pending_gifts.find((item) => item.id === giftId);
    if (!gift) return;
    setGiftSelection({ id: gift.id, kind: gift.kind, preview: false });
    setGiftReceipt(null);
    setGiftError(null);
    pendingGiftWalletEventsRef.current = [];
    pendingGiftRewardsRef.current = [];
    pendingGiftUserRef.current = null;
    giftSettlementDoneRef.current = false;
  };

  const claimSelectedGift = async () => {
    if (!giftSelection || giftReceipt || giftActionLockRef.current) return;
    if (giftSelection.preview) {
      const rewards: PlantGiftReward[] = giftSelection.kind === 'mega'
        ? [
            { type: 'leaves', amount: 120 },
            { type: 'golden_leaves', amount: 2 },
            { type: 'xp', amount: 25 },
            { type: 'item', item_id: 'frozen_streak', amount: 1, label: 'Frozen Streak' },
          ]
        : [{ type: 'leaves', amount: giftSelection.kind === 'evolution' ? 30 : 12 }];
      setGiftReceipt({ kind: giftSelection.kind, rewards, preview: true });
      reactFor('happy');
      return;
    }
    giftActionLockRef.current = true;
    setGiftClaimingId(giftSelection.id);
    setGiftError(null);
    const idempotencyKey = pendingGiftClaimKeysRef.current.get(giftSelection.id) ?? crypto.randomUUID();
    pendingGiftClaimKeysRef.current.set(giftSelection.id, idempotencyKey);
    try {
      const result = await claimMyPlantGift(giftSelection.id, idempotencyKey);
      if (!isCurrentAccount()) return;
      pendingGiftClaimKeysRef.current.delete(giftSelection.id);
      pendingGiftWalletEventsRef.current = result.status === 'claimed' ? result.wallet_events : [];
      const rewards = normalizePlantGiftRewards(result.rewards, result.reward);
      pendingGiftRewardsRef.current = result.status === 'claimed' ? rewards : [];
      pendingGiftUserRef.current = result.user;
      commitSnapshot(result.snapshot);
      void successHaptic();
      setGiftReceipt({
        kind: result.gift.kind,
        rewards,
      });
      reactFor('happy');
    } catch {
      setGiftError('Não houve confirmação. Toque novamente para verificar o mesmo presente.');
      void load();
    } finally {
      giftActionLockRef.current = false;
      setGiftClaimingId(null);
    }
  };

  const finishGift = (origin?: HTMLElement, animateRewards = true) => {
    if (!isCurrentAccount()) return;
    if (!giftSettlementDoneRef.current) {
      giftSettlementDoneRef.current = true;
      const isPreview = giftSelection?.preview ?? giftReceipt?.preview ?? false;
      if (!isPreview) {
        for (const event of pendingGiftWalletEventsRef.current) {
          if (animateRewards) {
            emitLeafFlight(event.delta, event.currency === 'leaves' ? 'leaf' : 'golden', origin);
            emitWalletChanged(event);
          }
        }
        for (const reward of pendingGiftRewardsRef.current) {
          if (reward.type === 'xp' && animateRewards) emitXpEarned(reward.amount, origin);
        }
        const itemRewards = pendingGiftRewardsRef.current.filter((reward) => reward.type === 'item');
        if (animateRewards && itemRewards.length > 0) {
          const itemSummary = itemRewards.map((reward) => {
            const label = reward.label || reward.item_id.replace(/[_-]+/g, ' ').replace(/\b\w/g, (letter) => letter.toLocaleUpperCase('pt-BR'));
            return `${label} ×${reward.amount}`;
          }).join(', ');
          showGameToast(`${itemSummary} adicionado ao inventário.`, {
            variant: 'success',
            actionLabel: 'Ver inventário',
            onAction: () => navigate('/myplant/inventory'),
          });
        }
        if (pendingGiftUserRef.current) applyUser(pendingGiftUserRef.current);
      }
    }
    pendingGiftWalletEventsRef.current = [];
    pendingGiftRewardsRef.current = [];
    pendingGiftUserRef.current = null;
    setGiftSelection(null);
    setGiftReceipt(null);
    setGiftError(null);
  };

  const saveSettings = async (settings: Partial<PlantSettings>) => {
    if (!snapshot || settingsSaving) return;
    const previous = snapshot;
    const optimisticGoal = snapshot.today.care_plant_id || snapshot.today.water_ml > 0
      ? snapshot.today.goal_ml
      : settings.daily_water_goal_ml ?? snapshot.today.goal_ml;
    commitSnapshot({
      ...snapshot,
      settings: { ...snapshot.settings, ...settings },
      today: {
        ...snapshot.today,
        goal_ml: optimisticGoal,
        percent: Math.min(1, snapshot.today.water_ml / optimisticGoal),
      },
    });
    setSettingsSaving(true);
    try {
      const saved = await updateMyPlantSettings(settings);
      if (!isCurrentAccount()) return;
      const latest = (cachedSnapshotRef.current.cacheKey === cacheKey ? cachedSnapshotRef.current.snapshot : null) ?? snapshot;
      const savedGoal = latest.today.care_plant_id || latest.today.water_ml > 0 ? latest.today.goal_ml : saved.daily_water_goal_ml;
      commitSnapshot({
        ...latest,
        settings: saved,
        today: {
          ...latest.today,
          goal_ml: savedGoal,
          percent: Math.min(1, latest.today.water_ml / savedGoal),
        },
      });
      window.dispatchEvent(new Event('evolyn:myplant-reminders-updated'));
      pushFeedback('Preferências de cuidado salvas.', 'info');
    } catch {
      const latest = (cachedSnapshotRef.current.cacheKey === cacheKey ? cachedSnapshotRef.current.snapshot : null) ?? previous;
      commitSnapshot({
        ...latest,
        settings: previous.settings,
        today: {
          ...latest.today,
          goal_ml: previous.today.goal_ml,
          percent: Math.min(1, latest.today.water_ml / previous.today.goal_ml),
        },
      });
      pushFeedback('Não foi possível salvar as preferências.', 'error');
    } finally {
      setSettingsSaving(false);
    }
  };

  const activateBoost = useCallback(async (action: 'free' | 'butterfly') => {
    if (!snapshot || boostActionLock.current) return;
    if (action === 'free' && snapshot.boost.active) {
      showGameToast('O boost da abelhinha já está ativo.');
      return;
    }
    if (action === 'free' && snapshot.boost.free_used_today) {
      showGameToast('O boost gratuito de hoje já foi usado. Anúncios recompensados estarão disponíveis em breve.');
      return;
    }
    if (action === 'butterfly' && !snapshot.boost.butterfly_available) {
      showGameToast('A borboleta já voou para longe.');
      void load();
      return;
    }
    boostActionLock.current = true;
    setBoostActionBusy(true);
    try {
      const result = await activateMyPlantBoost(action, crypto.randomUUID(), snapshot ? activePlantTarget(snapshot) : undefined);
      if (!isCurrentAccount()) return;
      setBoostActive(result.active);
      if (action === 'butterfly' && result.status !== 'activated' && result.status !== 'butterfly_unavailable') {
        showGameToast('O boost da abelhinha j\u00E1 est\u00E1 ativo.');
        await load();
        return result;
      }
      if (action === 'butterfly') {
        showGameToast(result.status === 'butterfly_unavailable' ? 'A borboleta já voou para longe.' : 'Borboleta encontrada! +5 min de boost');
      } else if (result.status === 'activated') {
        showGameToast(`Abelhinha! Folhas ${result.multiplier}× por 15 min`);
      } else if (result.status === 'already_active') {
        showGameToast('O boost da abelhinha já está ativo.');
      } else {
        showGameToast('O boost gratuito de hoje já foi usado.');
      }
      await load();
      return result;
    } catch {
      showGameToast(action === 'butterfly' ? 'Não foi possível coletar a borboleta.' : 'Não foi possível ativar o boost agora.', { variant: 'error' });
      void load();
    } finally {
      boostActionLock.current = false;
      setBoostActionBusy(false);
    }
  }, [isCurrentAccount, load, snapshot]);

  const preparePlantShare = async () => {
    const card = shareCardRef.current;
    if (!card || sharingPhoto || !snapshot) return;
    const plantName = snapshot.display_name;
    setSharingPhoto(true);
    try {
      const sceneImage = await sceneCaptureRef.current?.() ?? null;
      setShareSceneImage(sceneImage);
      await new Promise<void>((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
      });
      const blob = await exportElementBlob(card, { pixelRatio: 3, width: 360, height: 450 });
      const filename = `evolyn-myplant-${plantName.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'jardim'}.png`;
      setSharePreview({
        blob,
        url: URL.createObjectURL(blob),
        filename,
        message: `Olha como está ${plantName}, minha planta no Evolyn! 🌱`,
      });
    } catch {
      showGameToast('Não foi possível preparar a foto agora.', { variant: 'error' });
    } finally {
      setShareSceneImage(null);
      setSharingPhoto(false);
    }
  };

  const sharePreparedPlant = async () => {
    if (!sharePreview || sharingPhoto) return;
    setSharingPhoto(true);
    try {
      await shareOrDownloadImage(sharePreview.blob, sharePreview.filename, sharePreview.message);
    } catch {
      showGameToast('Não foi possível compartilhar a foto agora.', { variant: 'error' });
    } finally {
      setSharePreview(null);
      setSharingPhoto(false);
    }
  };
  if (booting && !snapshot) {
    return <PageLoader />;
  }

  if (!snapshot) {
    return (
      <section className="myplant-empty" role="alert">
        <Leaf size={34} aria-hidden />
        <h1>Seu jardim espera por você</h1>
        <p>{error ?? 'Não foi possível iniciar o MyPlant.'}</p>
        <button type="button" onClick={() => void load()}>
          <RefreshCw size={17} aria-hidden /> Tentar novamente
        </button>
      </section>
    );
  }

  const nextReward =
    snapshot.rewards.find((reward) => reward.status === 'claimable') ??
    snapshot.rewards.find((reward) => reward.status === 'locked');
  const nextRewardIsGift = nextReward !== undefined && isPlantGrowthGiftMilestone(nextReward.day);
  const nextRewardLabel = nextRewardIsGift
    ? `Dia ${nextReward.day}`
    : nextReward
      ? `Dia ${nextReward.day} · ${
          nextReward.leaves > 0
            ? `${nextReward.leaves} Folhas`
            : `${nextReward.golden_leaves} Folha${nextReward.golden_leaves === 1 ? '' : 's'} Dourada${nextReward.golden_leaves === 1 ? '' : 's'}`
        }`
      : 'Trilha completa';
  const recommendedWaterGoal = resolveRecommendedWaterGoalMl({
    idade: user?.idade,
    altura_cm: user?.altura_cm,
    peso_kg: user?.peso_kg,
  });
  const renderedGrowthDay = previewGrowthDay ?? snapshot.growth_day;
  const renderedStage = resolvePlantStage(renderedGrowthDay);
  const ageLabel = formatPlantAgeLabel(snapshot.active_seconds === undefined ? resolvePlantAgeDays(snapshot.planted_at) : Math.max(1, Math.floor(snapshot.active_seconds / 86400) + 1));
  const adminPreviewActive = user?.role === 'admin' && (previewGrowthDay !== null || adminPreviewMode);
  const closeIntro = () => {
    if (!adminPreviewActive) {
      try {
        localStorage.setItem(`${MYPLANT_INTRO_KEY}:${user?.id}`, 'seen');
      } catch {
        // Intro persistence is best-effort when browser storage is unavailable.
      }
    }
    setIntroOpen(false);
  };
  const openWorkbenchView = (view: WorkbenchView) => {
    setWorkbenchView(view);
    if (hydrationScrollFrameRef.current !== null) {
      window.cancelAnimationFrame(hydrationScrollFrameRef.current);
    }
    hydrationScrollFrameRef.current = window.requestAnimationFrame(() => {
      const panel = document.getElementById(`myplant-${view}-panel`);
      if (!panel) return;
      const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      panel.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' });
      hydrationScrollFrameRef.current = null;
    });
  };

  return (
    <>
    {!sceneReady ? (
      <div className="myplant-scene-boot-overlay">
        <PageLoader />
      </div>
    ) : null}
    <main
      className={`myplant-page myplant-page--${background}`}
      aria-labelledby="myplant-title"
      aria-hidden={!sceneReady}
      inert={!sceneReady}
    >
      {error ? (
        <button type="button" className="myplant-offline" onClick={() => void load()}>
          {error} <RefreshCw size={14} aria-hidden />
        </button>
      ) : null}
      <MyPlantGarden
        snapshot={snapshot}
        growthDay={renderedGrowthDay}
        growthStage={renderedStage}
        previewActive={adminPreviewActive}
        ageLabel={ageLabel}
        isAdmin={user?.role === 'admin'}
        previewDay={previewGrowthDay}
        onPreviewChange={setPreviewGrowthDay}
        adminPreview={adminPreview}
        onAdminPreviewPatch={patchAdminPreview}
        onAdminPreviewReset={resetAdminPreview}
        onAdminPreviewModeChange={setAdminPreviewMode}
        onAdminPreviewGiftOpen={openAdminPreviewGift}
        onAdminPreviewGrowthReplay={replayAdminPreviewGrowth}
        speechEnabled={workbenchView === 'care' && !sharingPhoto && !watering && !claiming && !introOpen && giftSelection === null && previewGrowthDay === null}
        background={background}
        reaction={reaction}
        watering={watering}
        settingsSaving={settingsSaving}
        claiming={claiming}
        giftClaiming={giftClaimingId !== null}
        waterProgress={waterProgress}
        feedbacks={feedbacks}
        onFeedbackExpire={expireFeedback}
        muted={music.muted}
        musicAvailable={music.available}
        globalSound={globalSound}
        musicBlocked={music.blocked}
        onMusicToggle={music.toggle}
        onWater={async (amountMl) => { await handleWater(amountMl); }}
        onHoldingChange={(holding, progress) => {
          setWaterProgress(progress);
          if (holding) setReaction('watering');
          else {
            if (reaction === 'watering') setReaction('idle');
          }
        }}
        onClaimPassive={(leafIds, origins) => void handleClaimPassive(leafIds, origins)}
        sharingPhoto={sharingPhoto}
        onShare={() => void preparePlantShare()}
        boostActive={boostActive}
        onBeeBoost={() => activateBoost('free')}
        onBeeActiveChange={setBoostActive}
        onButterflyCollect={() => activateBoost('butterfly')}
        onGiftCollect={(giftId) => handleOpenGift(giftId)}
        boostActionBusy={boostActionBusy}
        onCaptureReady={registerSceneCapture}
        onRendererReady={handleSceneReady}
        introOpen={introOpen}
      />
      <div className="myplant-share-card-export" aria-hidden="true">
        <MyPlantShareCard ref={shareCardRef} snapshot={snapshot} background={background} sceneImage={shareSceneImage} />
      </div>

      <Modal open={sharePreview !== null} onClose={() => setSharePreview(null)} variant="bare" overlayClassName="myplant-share-preview-overlay" panelClassName="myplant-share-preview-panel" labelledBy="myplant-share-preview-title">
        {sharePreview ? <section className="myplant-share-preview">
          <header>
            <h2 id="myplant-share-preview-title" className="myplant-share-preview__title">Prévia para compartilhar</h2>
            <button type="button" aria-label="Fechar prévia de compartilhamento" onClick={() => { playClick(); setSharePreview(null); }}><X size={22} aria-hidden /></button>
          </header>
          <div className="myplant-share-preview__image"><img src={sharePreview.url} alt={`Imagem que será compartilhada: ${snapshot.display_name}, sua planta MyPlant`} /></div>
          <button type="button" className="myplant-share-preview__action" disabled={sharingPhoto} onClick={() => { playClick(); void sharePreparedPlant(); }}>
            {sharingPhoto ? 'Abrindo opções…' : 'Compartilhar'}
          </button>
        </section> : null}
      </Modal>

      <div className={`myplant-workbench${workbenchView === 'care' ? '' : ' myplant-workbench--subview'}`}>
        <div className="myplant-workbench__content">
        <nav className="myplant-section-tabs" aria-label="Seções da MyPlant">
          <button type="button" className={workbenchView === 'care' ? 'is-active' : ''} aria-pressed={workbenchView === 'care'} onClick={() => { playTabSwitch(); setWorkbenchView('care'); }}><Sprout size={16} aria-hidden />Cuidar</button>
          <button type="button" className={workbenchView === 'hydration' ? 'is-active' : ''} aria-pressed={workbenchView === 'hydration'} onClick={() => { playTabSwitch(); openWorkbenchView('hydration'); }}><Droplets size={16} aria-hidden />Hidratação</button>
          <button type="button" className={workbenchView === 'notifications' ? 'is-active' : ''} aria-pressed={workbenchView === 'notifications'} onClick={() => { playTabSwitch(); openWorkbenchView('notifications'); }}><BellRing size={16} aria-hidden />Notificações</button>
        </nav>
        {workbenchView !== 'care' ? (
          <MyPlantReminderPanel
            view={workbenchView}
            settings={snapshot.settings}
            saving={settingsSaving}
            recommendedGoalMl={recommendedWaterGoal.amountMl}
            recommendationPersonalized={recommendedWaterGoal.personalized}
            onChange={(patch) => void saveSettings(patch)}
            id={`myplant-${workbenchView}-panel`}
          />
        ) : (
          <>
            <section className="myplant-panel myplant-next-card">
              <span className="myplant-next-card__icon">{nextRewardIsGift ? <Gift aria-hidden strokeWidth={2.6} /> : <Sprout aria-hidden strokeWidth={2.6} />}</span>
              <div>
                <span>Próximo marco</span>
                <strong>{nextRewardLabel}</strong>
              </div>
            </section>
            <MyPlantProductionCard snapshot={snapshot} boostActive={boostActive} />
            <section className="myplant-care-summary" aria-labelledby="myplant-care-summary-title">
              <div className="myplant-care-summary__heading">
                <h2 id="myplant-care-summary-title">Histórico desta árvore</h2>
                <p>Recompensas coletadas desde o plantio.</p>
              </div>
              <ul>
                <li>
                  <Leaf size={17} aria-hidden />
                  <strong>{snapshot.collected?.leaves ?? 0}</strong>
                  <span>Folhas coletadas</span>
                </li>
                <li>
                  <Leaf size={17} aria-hidden />
                  <strong>{snapshot.collected?.golden_leaves ?? 0}</strong>
                  <span>Folhas douradas</span>
                </li>
                <li><Gift size={17} aria-hidden /><strong>{snapshot.collected?.gifts ?? 0}</strong><span>Presentes abertos</span></li>
              </ul>
            </section>
            <GrowthTrack
              growthDay={snapshot.growth_day}
              plantAgeLabel={formatPlantAgeLabel(snapshot.active_seconds === undefined ? resolvePlantAgeDays(snapshot.planted_at) : Math.max(1, Math.floor(snapshot.active_seconds / 86400) + 1))}
              rewards={snapshot.rewards}
              claimingDay={adminPreviewMode || giftSelection ? -1 : claimingDay}
              onClaim={(day, origin) => void handleReward(day, origin)}
              onOpenGift={(day) => {
                const gift = snapshot.pending_gifts.find((item) => item.source === 'growth' && item.reward_day === day);
                if (gift) handleOpenGift(gift.id);
              }}
            />
            <button type="button" className="myplant-intro-link" onClick={() => { playClick(); setIntroOpen(true); }}>
              <CircleHelp size={15} aria-hidden /> Como funciona a MyPlant
            </button>
          </>
        )}
        </div>
      </div>
      <Modal open={introOpen} onClose={closeIntro} labelledBy="myplant-intro-title">
        <section className="myplant-intro-modal">
          <div className="myplant-intro-modal__tree" aria-hidden="true"><LottieView data={introTreeAnimation} loop={false} contain speed={2} /></div>
          <div className="myplant-intro-modal__eyebrow"><Sprout size={16} aria-hidden /> MyPlant</div>
          <h2 id="myplant-intro-title">Sua árvore Evolyn</h2>
          <p>Regue para crescer, use o rastelo nas Folhas e toque nos presentes para abri-los.</p>
          <ul>
            <li><Droplets size={18} aria-hidden /><span><strong>Cuide todos os dias</strong><small>Acompanhe sua meta de hidratação.</small></span></li>
            <li><Sprout size={18} aria-hidden /><span><strong>Explore o jardim</strong><small>Ative a câmera para girar e aproximar.</small></span></li>
          </ul>
          <button type="button" className="myplant-intro-modal__action" onClick={() => { playClick(); closeIntro(); }}>Cuidar da minha árvore</button>
        </section>
      </Modal>
      <MyPlantGiftOpening
        gift={giftSelection}
        receipt={giftReceipt}
        claiming={giftClaimingId !== null}
        error={giftError}
        onOpen={() => void claimSelectedGift()}
        onContinue={finishGift}
        onClose={() => finishGift(undefined, false)}
      />
    </main>
    </>
  );
}
