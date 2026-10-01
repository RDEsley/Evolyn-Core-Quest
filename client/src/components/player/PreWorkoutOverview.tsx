import { useReducedMotion } from 'framer-motion';
import { ArrowLeft, Clock3, Dumbbell, Layers3, ListMusic, Timer } from 'lucide-react';
import { useState } from 'react';
import { GameButton } from '@/components/ui/GameButton';
import { LottieView } from '@/components/ui/LottieView';
import { TrainingPlaylistSheet } from '@/features/training-music/TrainingPlaylistSheet';
import { useLottieAsset } from '@/hooks/useLottieAsset';
import { formatTime } from '@/lib/utils';
import type { ActiveWorkout } from '@/types';
import { MUSCULO_TAG_LABELS } from '@/types';

const RITMO_LOTTIE_URL = '/assets/monte-seu-ritmo.json';

interface Props {
  workout: ActiveWorkout;
  intensityLabel?: string | null;
  soundEnabled: boolean;
  musicVolume: number;
  onStart: () => void;
  onBack: () => void;
}

/** Visão geral compacta antes do timer — Lottie lazy. */
export function PreWorkoutOverview({ workout, intensityLabel, soundEnabled, musicVolume, onStart, onBack }: Props) {
  const [showPlaylist, setShowPlaylist] = useState(false);
  const reduceMotion = Boolean(useReducedMotion());
  const ritmo = useLottieAsset(RITMO_LOTTIE_URL, !reduceMotion);
  const exerciseCount = workout.queue.length;
  const setCount = workout.queue.reduce((total, item) => total + item.series, 0);
  const restSec = workout.config.descanso_padrao_seg;
  const durationEstimate = workout.queue.reduce((total, item) => {
    const work =
      item.modo === 'tempo'
        ? (item.tempo_seg ?? item.tempo_recomendado ?? 30) * item.series
        : (item.repeticoes ?? 12) * 3 * item.series;
    const rest = (item.descanso_seg ?? restSec) * Math.max(0, item.series - 1);
    return total + work + rest;
  }, 0);

  const focusCounts = new Map<string, number>();
  for (const item of workout.queue) {
    const key = item.musculo_principal;
    focusCounts.set(key, (focusCounts.get(key) ?? 0) + 1);
  }
  const focus = [...focusCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  const focusLabel = focus
    ? (MUSCULO_TAG_LABELS[focus as keyof typeof MUSCULO_TAG_LABELS] ?? focus)
    : 'Core';

  return (
    <div className="preworkout game-app fixed inset-0 z-50 flex flex-col overflow-hidden">
      <div className="preworkout__ambient" aria-hidden />
      <header className="preworkout__header relative z-10 flex items-center gap-2 px-4 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <button type="button" className="game-icon-btn" onClick={onBack} aria-label="Voltar">
          <ArrowLeft size={20} />
        </button>
        <div className="min-w-0 flex-1">
          <p className="text-[0.65rem] font-extrabold uppercase tracking-wide text-emerald-700/80">
            Antes de começar
          </p>
          <h1 className="truncate text-base font-extrabold text-stone-800">{workout.treino_nome}</h1>
        </div>
      </header>

      <div className="relative z-10 flex flex-1 flex-col gap-4 overflow-y-auto px-4 pb-4 pt-2">
        {!reduceMotion && ritmo ? (
          <div className="preworkout__lottie mx-auto" aria-hidden>
            <LottieView data={ritmo} loop contain />
          </div>
        ) : (
          <div className="preworkout__lottie preworkout__lottie--still mx-auto" aria-hidden />
        )}

        <div className="preworkout__stats" aria-label="Resumo da sessão">
          <span>
            <Dumbbell size={15} aria-hidden />
            <strong>{exerciseCount}</strong>
            <small>exercícios</small>
          </span>
          <span>
            <Layers3 size={15} aria-hidden />
            <strong>{setCount}</strong>
            <small>séries</small>
          </span>
          <span>
            <Clock3 size={15} aria-hidden />
            <strong>~{formatTime(Math.max(60, durationEstimate))}</strong>
            <small>duração</small>
          </span>
          <span>
            <Timer size={15} aria-hidden />
            <strong>{restSec}s</strong>
            <small>descanso</small>
          </span>
        </div>

        <p className="text-center text-sm font-bold text-stone-600">
          Foco: {focusLabel}
          {intensityLabel ? ` · ${intensityLabel}` : ''}
        </p>

        <button
          type="button"
          className="preworkout__music-button"
          onClick={() => setShowPlaylist(true)}
        >
          <ListMusic size={17} aria-hidden />
          Escolher música do treino
        </button>

        <p className="text-center text-xs font-semibold text-emerald-800/80">
          Recompensa do dia: 100–150 XP
        </p>

        <ul className="preworkout__queue">
          {workout.queue.slice(0, 8).map((item, index) => (
            <li key={`${item.slug}-${index}`}>
              <span className="preworkout__queue-idx">{index + 1}</span>
              <span className="min-w-0 flex-1 truncate font-bold text-stone-800">{item.nome}</span>
              <small className="shrink-0 text-stone-500">
                {item.series}×
                {item.modo === 'reps' ? `${item.repeticoes ?? 12}` : `${item.tempo_seg ?? item.tempo_recomendado ?? 30}s`}
              </small>
            </li>
          ))}
          {workout.queue.length > 8 && (
            <li className="justify-center text-xs font-bold text-stone-400">
              +{workout.queue.length - 8} exercícios
            </li>
          )}
        </ul>

        <p className="text-center text-xs font-semibold text-stone-500">
          O cronômetro só começa quando você tocar em Começar treino.
        </p>
      </div>

      <div className="relative z-10 flex flex-col gap-2 border-t border-stone-200/80 bg-white/90 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-sm">
        <GameButton size="lg" className="w-full" onClick={onStart}>
          Começar treino
        </GameButton>
        <GameButton size="lg" variant="secondary" className="w-full" onClick={onBack}>
          Voltar
        </GameButton>
      </div>

      <TrainingPlaylistSheet
        open={showPlaylist}
        onClose={() => setShowPlaylist(false)}
        soundEnabled={soundEnabled}
        musicVolume={musicVolume}
      />
    </div>
  );
}
