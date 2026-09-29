import { useCallback, useEffect, useRef, useState } from 'react';
import { BellRing, CircleHelp, Droplets, Grid2x2, Leaf, RefreshCw, Sparkles, Sprout } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  formatPlantAgeLabel,
  resolvePlantStage,
  resolveGardenTime,
  resolvePlantLevel,
  resolveRecommendedWaterGoalMl,
  resolvePlantAgeDays,
  type PlantExpression,
  type PlantHomeSnapshot,
  type PlantSettings,
} from '@shared/myplant';
import {
  claimMyPlantGrowthReward,
  claimMyPlantPassive,
  getMyPlantHome,
  updateMyPlantSettings,
  activateMyPlantBoost,
  waterMyPlant,
} from '@/lib/api/plant';
import { emitWalletChanged } from '@/lib/wallet-events';
import { emitLeafFlight, type LeafFlightSpawn } from '@/lib/leaf-flight';
import { successHaptic } from '@/lib/platform/native-runtime';
import {
  playPlantGrowthSound,
  playPlantHappy,
  playPlantWaterComplete,
  preloadEventSounds,
  stopPlantGrowthSound,
} from '@/lib/sounds/engine';
import { useAuth } from '@/hooks/useAuth';
import { idempotencyKeyToUuid } from '@shared/utils/idempotency';
import { MyPlantGarden } from '@/features/myplant/MyPlantGarden';
import { MyPlantShareCard } from '@/features/myplant/MyPlantShareCard';
import { GrowthTrack } from '@/features/myplant/GrowthTrack';
import { MyPlantReminderPanel } from '@/features/myplant/MyPlantReminderPanel';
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

type WorkbenchView = 'care' | 'reminders';
type PlantSceneCapture = () => Promise<string | null>;
const MYPLANT_INTRO_KEY = 'evolyn:myplant-intro:v2';

function shouldShowMyPlantIntro() {
  try {
    return localStorage.getItem(MYPLANT_INTRO_KEY) !== 'seen';
  } catch {
    return false;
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
  const pendingWaterKeysRef = useRef(new Map<number, string>());
  const { user, applyUser } = useAuth();
  const cacheKey = `evolyn:myplant:snapshot:${user?.id ?? 'anonymous'}`;
  const cachedSnapshotRef = useRef<PlantHomeSnapshot | null>(readCachedSnapshot(cacheKey));
  const [snapshot, setSnapshot] = useState<PlantHomeSnapshot | null>(null);
  const [booting, setBooting] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [watering, setWatering] = useState(false);
  const [claiming, setClaiming] = useState(false);
  const [claimingDay, setClaimingDay] = useState<number | null>(null);
  const [reaction, setReaction] = useState<PlantExpression>('idle');
  const [waterProgress, setWaterProgress] = useState(0);
  const [feedbacks, setFeedbacks] = useState<FloatingFeedbackItem[]>([]);
  const [background, setBackground] = useState(resolveGardenTime);
  const [sharingPhoto, setSharingPhoto] = useState(false);
  const [shareSceneImage, setShareSceneImage] = useState<string | null>(null);
  const shareCardRef = useRef<HTMLElement | null>(null);
  const sceneCaptureRef = useRef<PlantSceneCapture | null>(null);
  const [workbenchView, setWorkbenchView] = useState<WorkbenchView>('care');
  const [previewGrowthDay, setPreviewGrowthDay] = useState<number | null>(null);
  const [boostActive, setBoostActive] = useState(false);
  const [boostActionBusy, setBoostActionBusy] = useState(false);
  const boostActionLock = useRef(false);
  const [settingsSaving, setSettingsSaving] = useState(false);
  const [introOpen, setIntroOpen] = useState(shouldShowMyPlantIntro);
  const requestVersion = useRef(0);
  const reactionTimer = useRef<number | undefined>(undefined);
  const globalSound = user?.preferencias?.som_habilitado ?? true;
  const music = useMyPlantMusicContext();

  const registerSceneCapture = useCallback((capture: PlantSceneCapture | null) => {
    sceneCaptureRef.current = capture;
  }, []);

  const commitSnapshot = useCallback(
    (next: PlantHomeSnapshot) => {
      setSnapshot(next);
      setBoostActive(next.boost?.active === true);
      cachedSnapshotRef.current = next;
      localStorage.setItem(cacheKey, JSON.stringify(next));
    },
    [cacheKey],
  );

  const pushFeedback = useCallback((text: string, kind: FloatingFeedbackKind = 'info') => {
    setFeedbacks((current) => enqueueFloatingFeedback(current, createFloatingFeedback(text, kind)));
  }, []);

  const expireFeedback = useCallback((id: string) => {
    setFeedbacks((current) => current.filter((item) => item.id !== id));
  }, []);

  const load = useCallback(async () => {
    const version = ++requestVersion.current;
    setError(null);
    if (!cachedSnapshotRef.current) setBooting(true);
    try {
      const next = await getMyPlantHome();
      if (version !== requestVersion.current) return;
      commitSnapshot(next);
    } catch {
      if (version !== requestVersion.current) return;
      const cached = cachedSnapshotRef.current;
      if (cached) commitSnapshot(cached);
      setError('Sem conexão. Você ainda pode ver o último estado salvo.');
    } finally {
      if (version === requestVersion.current) setBooting(false);
    }
  }, [commitSnapshot]);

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

  const handleWater = async (
    amountMl = snapshot?.settings.cup_size_ml ?? 250,
    requestedIdempotencyKey?: string,
  ): Promise<boolean> => {
    if (watering || claiming || ![150, 200, 250, 300, 350, 500].includes(amountMl)) return false;
    const idempotencyKey = requestedIdempotencyKey
      ?? pendingWaterKeysRef.current.get(amountMl)
      ?? crypto.randomUUID();
    if (!requestedIdempotencyKey) pendingWaterKeysRef.current.set(amountMl, idempotencyKey);
    requestVersion.current += 1;
    setWatering(true);
    const previousStage = snapshot?.stage;
    if (snapshot) {
      const waterMl = snapshot.today.water_ml + amountMl;
      commitSnapshot({
        ...snapshot,
        today: {
          ...snapshot.today,
          water_ml: waterMl,
          percent: Math.min(1, waterMl / snapshot.today.goal_ml),
        },
      });
    }
    try {
      const result = await waterMyPlant(idempotencyKey, amountMl);
      pendingWaterKeysRef.current.delete(amountMl);
      if (result.snapshot) commitSnapshot(result.snapshot);
      else {
        pushFeedback('Rega salva. Atualizando o estado da planta...', 'info');
        void load();
      }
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
        playPlantHappy();
        reactFor(result.snapshot?.today.growth_awarded ? 'complete_today' : 'happy');
      }
      return true;
    } catch {
      reactFor('waiting', 1_200);
      pushFeedback('Não foi possível confirmar a rega. Sincronizando; tente novamente em instantes.', 'info');
      void load();
      return false;
    } finally {
      setWatering(false);
      setWaterProgress(0);
    }
  };

  const notificationWaterActionKey = searchParams.get('notification_action') === 'water'
    ? searchParams.get('occurrence_key')
    : null;
  useEffect(() => {
    handleWaterRef.current = handleWater;
  });
  useEffect(() => {
    if (
      !snapshot ||
      !notificationWaterActionKey ||
      processedWaterNotificationRef.current === notificationWaterActionKey
    ) return;
    processedWaterNotificationRef.current = notificationWaterActionKey;
    let cancelled = false;
    const amountMl = snapshot.settings.cup_size_ml;
    void idempotencyKeyToUuid(`myplant-water:${notificationWaterActionKey}`).then(async (key) => {
      if (cancelled) return;
      const saved = await handleWaterRef.current?.(amountMl, key);
      if (saved && !cancelled) {
        const next = new URLSearchParams(searchParams);
        next.delete('notification_action');
        next.delete('reminder_id');
        next.delete('occurrence_key');
        next.delete('amount_ml');
        setSearchParams(next, { replace: true });
      }
    });
    return () => {
      cancelled = true;
      if (processedWaterNotificationRef.current === notificationWaterActionKey) {
        processedWaterNotificationRef.current = null;
      }
    };
  }, [snapshot, notificationWaterActionKey, searchParams, setSearchParams]);

  const handleClaimPassive = async (origins: LeafFlightSpawn[]) => {
    if (claiming || watering || !snapshot?.passive.claimable) return;
    requestVersion.current += 1;
    setClaiming(true);
    const prior = snapshot;
    // Origens já capturadas no clique — o clear otimista remove as folhas do DOM.
    const flightOrigins = origins;
    const greenFlightOrigins = flightOrigins.filter((spawn) => spawn.tone !== 'golden');
    const goldenFlightOrigins = flightOrigins.filter((spawn) => spawn.tone === 'golden');
    commitSnapshot({
      ...snapshot,
      passive: { ...snapshot.passive, accrued_leaves: 0, accrued_golden_leaves: 0, accrued_total: 0, claimable: false },
    });
    try {
      const result = await claimMyPlantPassive(crypto.randomUUID());
      commitSnapshot(result.snapshot);
      applyUser(result.user);
      if (result.wallet_event.length > 0) {
        emitLeafFlight(
          result.leaves,
          'leaf',
          greenFlightOrigins.length > 0 ? greenFlightOrigins : (flightOrigins.length > 0 ? flightOrigins : null),
        );
        for (const event of result.wallet_event) emitWalletChanged(event);
        if (result.golden_leaves > 0) {
          emitLeafFlight(
            result.golden_leaves,
            'golden',
            goldenFlightOrigins.length > 0 ? goldenFlightOrigins : (flightOrigins.length > 0 ? flightOrigins : null),
          );
        }
      }
      reactFor('happy');
      const rewards = [
        ...(result.leaves > 0 ? [`+${result.leaves} Folhas`] : []),
        ...(result.golden_leaves > 0 ? [`+${result.golden_leaves} Folha${result.golden_leaves === 1 ? '' : 's'} Dourada${result.golden_leaves === 1 ? '' : 's'}`] : []),
      ];
      pushFeedback(
        rewards.length > 0 ? rewards.join(' · ') : 'As próximas Folhas ainda estão crescendo.',
        result.golden_leaves > 0 ? 'reward' : 'leaves',
      );
    } catch {
      commitSnapshot(prior);
      pushFeedback('Não foi possível coletar agora. As Folhas voltaram ao jardim.', 'error');
    } finally {
      setClaiming(false);
    }
  };

  const handleReward = async (day: number, origin: HTMLElement) => {
    if (claimingDay !== null) return;
    setClaimingDay(day);
    try {
      const result = await claimMyPlantGrowthReward(day, crypto.randomUUID());
      commitSnapshot(result.snapshot);
      applyUser(result.user);
      for (const event of result.wallet_events) {
        emitLeafFlight(event.delta, event.currency === 'leaves' ? 'leaf' : 'golden', origin);
        emitWalletChanged(event);
      }
      reactFor('happy');
      pushFeedback('Recompensa do crescimento coletada!', 'reward');
    } catch {
      pushFeedback('Não foi possível coletar essa recompensa.', 'error');
    } finally {
      setClaimingDay(null);
    }
  };

  const saveSettings = async (settings: Partial<PlantSettings>) => {
    if (!snapshot || settingsSaving) return;
    const previous = snapshot;
    const optimisticGoal = settings.daily_water_goal_ml ?? snapshot.today.goal_ml;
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
      commitSnapshot({
        ...snapshot,
        settings: saved,
        today: {
          ...snapshot.today,
          goal_ml: saved.daily_water_goal_ml,
          percent: Math.min(1, snapshot.today.water_ml / saved.daily_water_goal_ml),
        },
      });
      window.dispatchEvent(new Event('evolyn:myplant-reminders-updated'));
      pushFeedback('Preferências de cuidado salvas.', 'info');
    } catch {
      commitSnapshot(previous);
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
      const result = await activateMyPlantBoost(action, crypto.randomUUID());
      setBoostActive(result.active);
      if (action === 'butterfly') {
        showGameToast(result.status === 'butterfly_unavailable' ? 'A borboleta já voou para longe.' : 'Borboleta encontrada! +5 min de boost');
      } else if (result.status === 'activated') {
        showGameToast('Abelhinha! Folhas 3× por 15 min');
      } else if (result.status === 'already_active') {
        showGameToast('O boost da abelhinha já está ativo.');
      } else {
        showGameToast('O boost gratuito de hoje já foi usado.');
      }
      await load();
    } catch {
      showGameToast(action === 'butterfly' ? 'Não foi possível coletar a borboleta.' : 'Não foi possível ativar o boost agora.', { variant: 'error' });
      void load();
    } finally {
      boostActionLock.current = false;
      setBoostActionBusy(false);
    }
  }, [load, snapshot]);

  const sharePlantPhoto = async () => {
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
      const blob = await exportElementBlob(card, {
        pixelRatio: 3,
        width: 360,
        height: 450,
      });
      await shareOrDownloadImage(
        blob,
        `evolyn-myplant-${plantName.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'jardim'}.png`,
        `Olha como está ${plantName}, minha planta no Evolyn! 🌱`,
      );
    } catch {
      showGameToast('Não foi possível preparar a foto agora.', { variant: 'error' });
    } finally {
      setShareSceneImage(null);
      setSharingPhoto(false);
    }
  };

  if (booting) {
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
  const nextRewardLabel = nextReward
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
  const ageLabel = formatPlantAgeLabel(resolvePlantAgeDays(snapshot.planted_at));
  const closeIntro = () => {
    try {
      localStorage.setItem(MYPLANT_INTRO_KEY, 'seen');
    } catch {
      // Intro persistence is best-effort when browser storage is unavailable.
    }
    setIntroOpen(false);
  };

  return (
    <main
      className={`myplant-page myplant-page--${background}`}
      aria-labelledby="myplant-title"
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
        previewActive={previewGrowthDay !== null && user?.role === 'admin'}
        ageLabel={ageLabel}
        isAdmin={user?.role === 'admin'}
        previewDay={previewGrowthDay}
        onPreviewChange={setPreviewGrowthDay}
        speechEnabled={workbenchView === 'care' && !sharingPhoto && !watering && !introOpen}
        background={background}
        reaction={reaction}
        watering={watering}
        claiming={claiming}
        waterProgress={waterProgress}
        feedbacks={feedbacks}
        onFeedbackExpire={expireFeedback}
        muted={music.muted}
        musicAvailable={music.available}
        globalSound={globalSound}
        musicBlocked={music.blocked}
        onMusicToggle={music.toggle}
        onWater={async (amountMl) => { await handleWater(amountMl); }}
        onHoldingChange={(holding, progress, amountMl) => {
          setWaterProgress(progress);
          if (holding) setReaction('watering');
          else {
            if (progress >= 1) pushFeedback(`+${amountMl} ml`, 'water');
            if (reaction === 'watering') setReaction('idle');
          }
        }}
        onClaimPassive={(origins) => void handleClaimPassive(origins)}
        sharingPhoto={sharingPhoto}
        onShare={() => void sharePlantPhoto()}
        onCustomize={() => navigate('/myplant/customize')}
        boostActive={boostActive}
        onBeeBoost={() => void activateBoost('free')}
        onBeeActiveChange={setBoostActive}
        onButterflyCollect={() => void activateBoost('butterfly')}
        boostActionBusy={boostActionBusy}
        onCaptureReady={registerSceneCapture}
      />
      <div className="myplant-share-card-export" aria-hidden="true">
        <MyPlantShareCard ref={shareCardRef} snapshot={snapshot} background={background} sceneImage={shareSceneImage} />
      </div>

      <div className={`myplant-workbench${workbenchView === 'care' ? '' : ' myplant-workbench--subview'}`}>
        <div className="myplant-workbench__content">
        <nav className="myplant-section-tabs" aria-label="Seções da MyPlant">
          <button type="button" className={workbenchView === 'care' ? 'is-active' : ''} aria-pressed={workbenchView === 'care'} onClick={() => setWorkbenchView('care')}><Sprout size={16} aria-hidden />Cuidar</button>
          <button type="button" className={workbenchView === 'reminders' ? 'is-active' : ''} aria-pressed={workbenchView === 'reminders'} onClick={() => setWorkbenchView((view) => view === 'reminders' ? 'care' : 'reminders')}><BellRing size={16} aria-hidden />Hidratação</button>
          <button type="button" onClick={() => navigate('/myplant/collection')}><Grid2x2 size={16} aria-hidden />Coleção</button>
        </nav>
        {workbenchView === 'reminders' ? (
          <MyPlantReminderPanel
            settings={snapshot.settings}
            saving={settingsSaving}
            recommendedGoalMl={recommendedWaterGoal.amountMl}
            recommendationPersonalized={recommendedWaterGoal.personalized}
            onChange={(patch) => void saveSettings(patch)}
          />
        ) : (
          <>
            <section className="myplant-panel myplant-next-card">
              <span className="myplant-next-card__icon"><Sprout aria-hidden strokeWidth={2.6} /></span>
              <div>
                <span>Próximo marco</span>
                <strong>{nextRewardLabel}</strong>
              </div>
            </section>
            <GrowthTrack
              growthDay={snapshot.growth_day}
              plantAgeLabel={formatPlantAgeLabel(resolvePlantAgeDays(snapshot.planted_at))}
              rewards={snapshot.rewards}
              claimingDay={claimingDay}
              onClaim={(day, origin) => void handleReward(day, origin)}
            />
            <button type="button" className="myplant-intro-link" onClick={() => setIntroOpen(true)}>
              <CircleHelp size={15} aria-hidden /> Como funciona a MyPlant
            </button>
          </>
        )}
        </div>
      </div>
      <Modal open={introOpen} onClose={closeIntro} labelledBy="myplant-intro-title">
        <section className="myplant-intro-modal">
          <div className="myplant-intro-modal__eyebrow"><Sprout size={16} aria-hidden /> MyPlant</div>
          <h2 id="myplant-intro-title">Sua árvore Evolyn</h2>
          <p>Ela cresce junto com a sua constância.</p>
          <ul>
            <li><Droplets size={19} aria-hidden /><span><strong>Regue todos os dias</strong><small>Complete sua meta de hidratação.</small></span></li>
            <li><Sprout size={19} aria-hidden /><span><strong>Veja ela crescer</strong><small>O visual evolui ao longo dos dias.</small></span></li>
            <li><Leaf size={19} aria-hidden /><span><strong>Colha Folhas</strong><small>Elas aparecem no jardim e podem ser coletadas.</small></span></li>
            <li><Sparkles size={19} aria-hidden /><span><strong>Use Boosts</strong><small>A abelha acelera suas Folhas quando disponível.</small></span></li>
          </ul>
          <button type="button" className="myplant-intro-modal__action" onClick={closeIntro}>Cuidar da minha árvore</button>
        </section>
      </Modal>
    </main>
  );
}
