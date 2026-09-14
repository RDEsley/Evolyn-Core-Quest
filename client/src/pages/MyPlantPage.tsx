import { useCallback, useEffect, useRef, useState } from 'react';
import { Leaf, LoaderCircle, RefreshCw, Sparkles } from 'lucide-react';
import type { PlantExpression, PlantHomeSnapshot } from '@shared/myplant';
import { claimMyPlantPassive, getMyPlantHome, waterMyPlant } from '@/lib/api/plant';
import { emitWalletChanged } from '@/lib/wallet-events';
import { successHaptic } from '@/lib/platform/native-runtime';
import { playSuccess } from '@/lib/sounds/engine';
import { useAuth } from '@/hooks/useAuth';
import { MyPlantScene } from '@/features/myplant/MyPlantScene';
import { WaterHoldButton } from '@/features/myplant/WaterHoldButton';
import { MyPlantMusicButton } from '@/features/myplant/MyPlantMusicButton';
import { useMyPlantMusic } from '@/features/myplant/useMyPlantMusic';
import { MYPLANT_STAGE_ASSETS } from '@/features/myplant/myplant-assets';
import '@/features/myplant/myplant.css';

function timeOfDay(): 'morning' | 'day' | 'evening' | 'night' {
  const hour = new Date().getHours();
  if (hour < 6 || hour >= 21) return 'night';
  if (hour < 11) return 'morning';
  if (hour < 18) return 'day';
  return 'evening';
}

function nextStage(stage: PlantHomeSnapshot['stage']): PlantHomeSnapshot['stage'] | null {
  const stages = ['d0', 'd1', 'd2', 'd3', 'd4', 'd5', 'd6', 'd7'] as const;
  const index = stages.indexOf(stage);
  return index >= 0 && index < stages.length - 1 ? stages[index + 1] : null;
}

export function MyPlantPage() {
  const { user, applyUser } = useAuth();
  const cacheKey = `evolyn:myplant:snapshot:${user?.id ?? 'anonymous'}`;
  const [snapshot, setSnapshot] = useState<PlantHomeSnapshot | null>(() => {
    try { return JSON.parse(localStorage.getItem(cacheKey) ?? 'null') as PlantHomeSnapshot | null; }
    catch { return null; }
  });
  const [loading, setLoading] = useState(!snapshot);
  const [error, setError] = useState<string | null>(null);
  const [watering, setWatering] = useState(false);
  const [claiming, setClaiming] = useState(false);
  const [reaction, setReaction] = useState<PlantExpression>('idle');
  const [message, setMessage] = useState<string | null>(null);
  const [background] = useState(timeOfDay);
  const requestVersion = useRef(0);
  const reactionTimer = useRef<number | undefined>(undefined);
  const globalSound = user?.preferencias?.som_habilitado ?? true;
  const musicVolume = user?.preferencias?.music_volume ?? user?.preferencias?.sfx_volume ?? 0.7;
  const music = useMyPlantMusic(globalSound, musicVolume);

  const commitSnapshot = useCallback((next: PlantHomeSnapshot) => {
    setSnapshot(next);
    localStorage.setItem(cacheKey, JSON.stringify(next));
  }, [cacheKey]);

  const load = useCallback(async () => {
    const version = ++requestVersion.current;
    setLoading(true);
    setError(null);
    try {
      const next = await getMyPlantHome();
      if (version === requestVersion.current) commitSnapshot(next);
    } catch {
      if (version === requestVersion.current) setError('Não foi possível atualizar agora. Mostrando o último estado salvo.');
    } finally {
      if (version === requestVersion.current) setLoading(false);
    }
  }, [commitSnapshot]);

  useEffect(() => { void load(); return () => { requestVersion.current += 1; }; }, [load]);
  useEffect(() => () => { if (reactionTimer.current) window.clearTimeout(reactionTimer.current); }, []);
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

  const reactHappy = () => {
    setReaction('happy');
    if (reactionTimer.current) window.clearTimeout(reactionTimer.current);
    reactionTimer.current = window.setTimeout(() => setReaction('idle'), 1_650);
  };

  const handleWater = async () => {
    if (watering || claiming) return;
    requestVersion.current += 1;
    setLoading(false);
    setWatering(true);
    setMessage(null);
    try {
      const result = await waterMyPlant(crypto.randomUUID());
      commitSnapshot(result.snapshot);
      reactHappy();
      playSuccess();
      void successHaptic();
      setMessage(result.growth_advanced ? 'Sua planta cresceu!' : 'Água recebida. Que refrescante!');
    } catch {
      setMessage('A rega não foi salva. Tente novamente.');
    } finally {
      setWatering(false);
    }
  };

  const handleClaim = async () => {
    if (claiming || watering || !snapshot?.passive.claimable) return;
    requestVersion.current += 1;
    setLoading(false);
    setClaiming(true);
    try {
      const result = await claimMyPlantPassive(crypto.randomUUID());
      commitSnapshot(result.snapshot);
      applyUser(result.user);
      if (result.wallet_event) emitWalletChanged(result.wallet_event);
      reactHappy();
      playSuccess();
      void successHaptic();
      setMessage(result.leaves > 0 ? `+${result.leaves} Folhas coletadas` : 'As próximas Folhas ainda estão crescendo.');
    } catch {
      setMessage('Não foi possível coletar agora.');
    } finally {
      setClaiming(false);
    }
  };

  const percent = Math.round((snapshot?.today.percent ?? 0) * 100);
  if (loading && !snapshot) {
    return <div className="myplant-loading"><LoaderCircle className="animate-spin" aria-hidden /><span>Preparando seu jardim…</span></div>;
  }

  if (!snapshot) {
    return (
      <section className="myplant-empty" role="alert">
        <Leaf size={34} aria-hidden />
        <h1>Seu jardim espera por você</h1>
        <p>{error ?? 'Não foi possível iniciar o MyPlant.'}</p>
        <button type="button" onClick={() => void load()}><RefreshCw size={17} aria-hidden /> Tentar novamente</button>
      </section>
    );
  }

  return (
    <main className={`myplant-page myplant-page--${background}`} aria-labelledby="myplant-title">
      <header className="myplant-header">
        <div>
          <span><Sparkles size={13} aria-hidden /> Seu cantinho vivo</span>
          <h1 id="myplant-title">MyPlant</h1>
        </div>
        <MyPlantMusicButton muted={music.muted} globalEnabled={globalSound} blocked={music.blocked} onToggle={music.toggle} />
      </header>

      {error ? <button type="button" className="myplant-offline" onClick={() => void load()}>{error} <RefreshCw size={14} aria-hidden /></button> : null}

      <section className="myplant-garden-card">
        <div className="myplant-stage-label">Estágio {snapshot.stage.toUpperCase()} · Dia de crescimento {snapshot.growth_day}/30</div>
        <MyPlantScene stage={snapshot.stage} reaction={reaction} />
        <div className="myplant-progress-card">
          <div className="myplant-progress-card__row">
            <span>Água de hoje</span>
            <strong>{snapshot.today.water_ml} / {snapshot.today.goal_ml} ml</strong>
          </div>
          <div className="myplant-progress" role="progressbar" aria-label="Hidratação diária" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
            <span style={{ width: `${percent}%` }} />
          </div>
          <small>{snapshot.today.growth_awarded ? 'Crescimento de hoje conquistado' : `Chegue a 80% para crescer · ${percent}%`}</small>
        </div>
        <WaterHoldButton busy={watering || claiming} onComplete={handleWater} />
        {message ? <p className="myplant-message" role="status">{message}</p> : null}
      </section>

      <button type="button" className="myplant-passive-card" disabled={claiming || watering || !snapshot.passive.claimable} onClick={() => void handleClaim()}>
        <span className="myplant-passive-card__icon"><Leaf size={21} aria-hidden /></span>
        <span><strong>Folhas crescendo</strong><small>Até {snapshot.passive.cap} a cada 24 horas</small></span>
        <b>{claiming ? 'Coletando…' : snapshot.passive.claimable ? `Coletar ${snapshot.passive.accrued_leaves}` : 'Crescendo…'}</b>
      </button>
    </main>
  );
}
