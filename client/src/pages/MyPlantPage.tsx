import { useCallback, useEffect, useRef, useState } from 'react';
import { BellRing, ChevronRight, Info, Leaf, LoaderCircle, RefreshCw, Sprout, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import {
  resolveGardenTime,
  resolvePlantLevel,
  type PlantExpression,
  type PlantHomeSnapshot,
  type PlantSettings,
} from '@shared/myplant';
import {
  claimMyPlantGrowthReward,
  claimMyPlantPassive,
  getMyPlantHome,
  updateMyPlantSettings,
  waterMyPlant,
} from '@/lib/api/plant';
import { emitWalletChanged } from '@/lib/wallet-events';
import { emitLeafFlight } from '@/lib/leaf-flight';
import { successHaptic } from '@/lib/platform/native-runtime';
import {
  playPlantGrowthSound,
  playPlantHappy,
  playPlantWaterComplete,
  preloadEventSounds,
  stopPlantGrowthSound,
} from '@/lib/sounds/engine';
import { useAuth } from '@/hooks/useAuth';
import { MyPlantGarden } from '@/features/myplant/MyPlantGarden';
import { GrowthTrack } from '@/features/myplant/GrowthTrack';
import { useMyPlantMusic } from '@/features/myplant/useMyPlantMusic';
import { MYPLANT_STAGE_ASSETS } from '@/features/myplant/myplant-assets';
import {
  createFloatingFeedback,
  enqueueFloatingFeedback,
  type FloatingFeedbackItem,
  type FloatingFeedbackKind,
} from '@/features/myplant/floating-feedback';
import '@/features/myplant/myplant.css';

function nextStage(stage: PlantHomeSnapshot['stage']): PlantHomeSnapshot['stage'] | null {
  const stages = ['d0', 'd1', 'd2', 'd3', 'd4', 'd5', 'd6', 'd7'] as const;
  const index = stages.indexOf(stage);
  return index >= 0 && index < stages.length - 1 ? stages[index + 1] : null;
}

function readCachedSnapshot(cacheKey: string): PlantHomeSnapshot | null {
  try {
    const value = JSON.parse(localStorage.getItem(cacheKey) ?? 'null') as Partial<PlantHomeSnapshot> | null;
    if (!value?.plant_id || !value.today || !value.passive || !value.stage) return null;
    return {
      ...value,
      display_name: value.display_name || 'Broto Evolyn',
      level: value.level ?? resolvePlantLevel(value.growth_day ?? 0),
      settings: value.settings ?? {
        reminders_enabled: false,
        reminder_start: '08:00',
        reminder_end: '20:00',
        reminder_interval_minutes: 180,
        cup_size_ml: 250,
        daily_water_goal_ml: value.today.goal_ml,
      },
      rewards: value.rewards ?? [],
    } as PlantHomeSnapshot;
  } catch {
    return null;
  }
}

export function MyPlantPage() {
  const navigate = useNavigate();
  const { user, applyUser } = useAuth();
  const cacheKey = `evolyn:myplant:snapshot:${user?.id ?? 'anonymous'}`;
  const [snapshot, setSnapshot] = useState<PlantHomeSnapshot | null>(() => readCachedSnapshot(cacheKey));
  const [loading, setLoading] = useState(!snapshot);
  const [error, setError] = useState<string | null>(null);
  const [watering, setWatering] = useState(false);
  const [claiming, setClaiming] = useState(false);
  const [claimingDay, setClaimingDay] = useState<number | null>(null);
  const [reaction, setReaction] = useState<PlantExpression>('idle');
  const [waterProgress, setWaterProgress] = useState(0);
  const [feedbacks, setFeedbacks] = useState<FloatingFeedbackItem[]>([]);
  const [background, setBackground] = useState(resolveGardenTime);
  const [photoMode, setPhotoMode] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsSaving, setSettingsSaving] = useState(false);
  const requestVersion = useRef(0);
  const reactionTimer = useRef<number | undefined>(undefined);
  const globalSound = user?.preferencias?.som_habilitado ?? true;
  const musicVolume = user?.preferencias?.music_volume ?? user?.preferencias?.sfx_volume ?? 0.7;
  const music = useMyPlantMusic(globalSound, musicVolume);

  const commitSnapshot = useCallback(
    (next: PlantHomeSnapshot) => {
      setSnapshot(next);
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
    setLoading(true);
    setError(null);
    try {
      const next = await getMyPlantHome();
      if (version === requestVersion.current) commitSnapshot(next);
    } catch {
      if (version === requestVersion.current) {
        setError('Sem conexão. Você ainda pode ver o último estado salvo.');
      }
    } finally {
      if (version === requestVersion.current) setLoading(false);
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
    document.documentElement.classList.toggle('myplant-photo-active', photoMode);
    return () => document.documentElement.classList.remove('myplant-photo-active');
  }, [photoMode]);

  useEffect(() => {
    if (background !== 'night' || reaction !== 'idle') return;
    const sleepTimer = window.setTimeout(() => setReaction('sleep'), 30_000);
    return () => window.clearTimeout(sleepTimer);
  }, [background, reaction]);

  useEffect(() => {
    if (!snapshot) return;
    const following = nextStage(snapshot.stage);
    if (following) {
      const image = new Image();
      image.src = MYPLANT_STAGE_ASSETS[following];
    }
  }, [snapshot]);

  const reactFor = (next: PlantExpression, duration = 1_650) => {
    setReaction(next);
    if (reactionTimer.current) window.clearTimeout(reactionTimer.current);
    reactionTimer.current = window.setTimeout(() => setReaction('idle'), duration);
  };

  const handleWater = async () => {
    if (watering || claiming) return;
    requestVersion.current += 1;
    setLoading(false);
    setWatering(true);
    const previousStage = snapshot?.stage;
    try {
      const result = await waterMyPlant(crypto.randomUUID());
      commitSnapshot(result.snapshot);
      playPlantWaterComplete();
      void successHaptic();
      if (result.growth_advanced && result.snapshot.stage !== previousStage) {
        playPlantGrowthSound(playPlantHappy);
        reactFor('growth_surprise', 1_350);
        pushFeedback('Crescimento +1 dia', 'growth');
      } else {
        playPlantHappy();
        reactFor(result.snapshot.today.growth_awarded ? 'complete_today' : 'happy');
        pushFeedback(`+${result.amount_ml} ml · Que refrescante!`, 'water');
      }
    } catch {
      reactFor('waiting', 1_200);
      pushFeedback('A rega não foi salva. Tente novamente.', 'error');
    } finally {
      setWatering(false);
      setWaterProgress(0);
    }
  };

  const handleClaimPassive = async (origin: HTMLElement) => {
    if (claiming || watering || !snapshot?.passive.claimable) return;
    requestVersion.current += 1;
    setLoading(false);
    setClaiming(true);
    const prior = snapshot;
    commitSnapshot({
      ...snapshot,
      passive: { ...snapshot.passive, accrued_leaves: 0, claimable: false },
    });
    try {
      const result = await claimMyPlantPassive(crypto.randomUUID());
      commitSnapshot(result.snapshot);
      applyUser(result.user);
      if (result.wallet_event) {
        emitLeafFlight(result.leaves, 'leaf', origin);
        emitWalletChanged(result.wallet_event);
      }
      reactFor('happy');
      pushFeedback(
        result.leaves > 0 ? `+${result.leaves} Folhas` : 'As próximas Folhas ainda estão crescendo.',
        'leaves',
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

  if (loading && !snapshot) {
    return (
      <div className="myplant-loading">
        <LoaderCircle className="animate-spin" aria-hidden />
        <span>Preparando seu jardim…</span>
      </div>
    );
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

  return (
    <main
      className={`myplant-page myplant-page--${background}${photoMode ? ' myplant-page--photo' : ''}`}
      aria-labelledby="myplant-title"
    >
      {photoMode ? (
        <button className="myplant-photo-close" type="button" onClick={() => setPhotoMode(false)}>
          <X aria-hidden /> Sair do modo foto
        </button>
      ) : null}
      <header className="myplant-header">
        <div>
          <span>
            <Sprout size={13} aria-hidden /> Jardim Evolyn
          </span>
          <h1 id="myplant-title">MyPlant</h1>
        </div>
        <small>Dia {snapshot.growth_day} de 30</small>
      </header>
      {error ? (
        <button type="button" className="myplant-offline" onClick={() => void load()}>
          {error} <RefreshCw size={14} aria-hidden />
        </button>
      ) : null}
      <MyPlantGarden
        snapshot={snapshot}
        reaction={reaction}
        watering={watering}
        claiming={claiming}
        waterProgress={waterProgress}
        feedbacks={feedbacks}
        onFeedbackExpire={expireFeedback}
        muted={music.muted}
        globalSound={globalSound}
        musicBlocked={music.blocked}
        onMusicToggle={music.toggle}
        onWater={handleWater}
        onHoldingChange={(holding, progress) => {
          setWaterProgress(progress);
          if (holding) setReaction('watering');
          else if (reaction === 'watering') setReaction('idle');
        }}
        onClaimPassive={(origin) => void handleClaimPassive(origin)}
        onPhoto={() => setPhotoMode(true)}
        onCustomize={() => navigate('/myplant/customize')}
        onCollection={() => navigate('/myplant/collection')}
      />

      <div className="myplant-workbench">
        <GrowthTrack
          growthDay={snapshot.growth_day}
          rewards={snapshot.rewards}
          claimingDay={claimingDay}
          onClaim={(day, origin) => void handleReward(day, origin)}
        />
        <section className="myplant-panel myplant-next-card">
          <Sprout aria-hidden />
          <div>
            <span>Próxima recompensa</span>
            <strong>{nextRewardLabel}</strong>
          </div>
        </section>
        <button
          type="button"
          className="myplant-panel myplant-link-card"
          onClick={() => navigate('/myplant/collection')}
        >
          <Leaf aria-hidden />
          <span>
            <strong>Minha coleção</strong>
            <small>Veja sua planta, vaso e estatísticas reais</small>
          </span>
          <ChevronRight aria-hidden />
        </button>
        <button
          type="button"
          className="myplant-panel myplant-link-card"
          onClick={() => setSettingsOpen((open) => !open)}
        >
          <BellRing aria-hidden />
          <span>
            <strong>Lembretes de cuidado</strong>
            <small>{snapshot.settings.reminders_enabled ? 'Ativos no seu horário' : 'Desativados'}</small>
          </span>
          <ChevronRight aria-hidden />
        </button>
        {settingsOpen ? (
          <section className="myplant-panel myplant-settings" aria-label="Configurações de cuidado">
            <label>
              <span>Ativar lembretes</span>
              <input
                disabled={settingsSaving}
                type="checkbox"
                checked={snapshot.settings.reminders_enabled}
                onChange={(event) => void saveSettings({ reminders_enabled: event.target.checked })}
              />
            </label>
            <div>
              <label>
                Início
                <input
                  disabled={settingsSaving}
                  type="time"
                  value={snapshot.settings.reminder_start}
                  onChange={(event) => void saveSettings({ reminder_start: event.target.value })}
                />
              </label>
              <label>
                Fim
                <input
                  disabled={settingsSaving}
                  type="time"
                  value={snapshot.settings.reminder_end}
                  onChange={(event) => void saveSettings({ reminder_end: event.target.value })}
                />
              </label>
            </div>
            <label>
              <span>Lembrar a cada</span>
              <select
                disabled={settingsSaving}
                value={snapshot.settings.reminder_interval_minutes}
                onChange={(event) =>
                  void saveSettings({ reminder_interval_minutes: Number(event.target.value) })
                }
              >
                <option value={60}>1 hora</option>
                <option value={120}>2 horas</option>
                <option value={180}>3 horas</option>
                <option value={240}>4 horas</option>
              </select>
            </label>
            <label>
              <span>Meu copo</span>
              <select
                disabled={settingsSaving}
                value={snapshot.settings.cup_size_ml}
                onChange={(event) => void saveSettings({ cup_size_ml: Number(event.target.value) })}
              >
                {[150, 200, 250, 300, 350, 500].map((ml) => (
                  <option key={ml} value={ml}>
                    {ml} ml
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span>Meta diária</span>
              <select
                disabled={settingsSaving}
                value={snapshot.settings.daily_water_goal_ml}
                onChange={(event) =>
                  void saveSettings({ daily_water_goal_ml: Number(event.target.value) })
                }
              >
                {[1000, 1500, 2000, 2500, 3000, 3500].map((ml) => (
                  <option key={ml} value={ml}>
                    {ml.toLocaleString('pt-BR')} ml
                  </option>
                ))}
              </select>
            </label>
            <output className="myplant-settings__status" aria-live="polite">
              {settingsSaving ? 'Salvando…' : ''}
            </output>
          </section>
        ) : null}
        <section className="myplant-panel myplant-info">
          <Info aria-hidden />
          <div>
            <strong>Um cuidado por dia</strong>
            <p>
              Ao alcançar 80% da meta, sua planta cresce no máximo uma vez naquele dia. A rega continua
              sendo registrada pelo servidor.
            </p>
          </div>
        </section>
      </div>
    </main>
  );
}
