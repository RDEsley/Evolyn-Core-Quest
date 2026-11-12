import type { ReactNode } from 'react';
import { Dumbbell, Play, RotateCcw, Shuffle, SlidersHorizontal, Timer } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';

interface Props {
  title: string | null;
  exerciseCount: number;
  estimatedMinutes: number | null;
  restSeconds: number;
  focus: string[];
  /** Faixa do plano/ciclos, acima do título. */
  plan?: ReactNode;
  /** Estado vazio ou de carregamento no lugar das ações. */
  status?: ReactNode;
  canSwap: boolean;
  swapping: boolean;
  resumeAvailable: boolean;
  onStart: () => void;
  onResume: () => void;
  onSwap: () => void;
  onCreate: () => void;
}

/** Cartão principal da aba Hoje: o treino recomendado e o botão de começar. */
export function TodayWorkoutCard({
  title,
  exerciseCount,
  estimatedMinutes,
  restSeconds,
  focus,
  plan,
  status,
  canSwap,
  swapping,
  resumeAvailable,
  onStart,
  onResume,
  onSwap,
  onCreate,
}: Props) {
  const ready = exerciseCount > 0;
  return (
    <Card as="section" variant="solid" tone="treino" art="rays" className="today-workout" aria-labelledby="today-workout-title">
      {plan}
      <p className="ev-eyebrow">Treino de hoje</p>
      <h2 id="today-workout-title" className="ev-title-lg today-workout__title">
        {title ?? 'Seu treino'}
      </h2>
      {ready ? (
        <>
          <div className="today-workout__meta">
            <span className="today-workout__pill"><Timer size={14} aria-hidden /> {estimatedMinutes == null ? '…' : `~${estimatedMinutes} min`}</span>
            <span className="today-workout__pill"><Dumbbell size={14} aria-hidden /> {exerciseCount} {exerciseCount === 1 ? 'exercício' : 'exercícios'}</span>
            <span className="today-workout__pill">Descanso {restSeconds}s</span>
          </div>
          {focus.length ? <p className="today-workout__focus">{focus.join(' · ')}</p> : null}
        </>
      ) : null}
      {status}
      <Button
        size="lg"
        block
        className="today-workout__start"
        disabled={!ready && !resumeAvailable}
        onClick={resumeAvailable ? onResume : onStart}
      >
        {resumeAvailable ? <RotateCcw size={20} aria-hidden /> : <Play size={20} fill="currentColor" aria-hidden />}
        {resumeAvailable ? 'Retomar treino' : 'Começar treino'}
      </Button>
      <div className="today-workout__more">
        {canSwap ? (
          <button type="button" className="today-workout__link" disabled={swapping} aria-busy={swapping} onClick={onSwap}>
            <Shuffle size={16} aria-hidden />
            <span>{swapping ? 'Trocando…' : 'Trocar treino'}</span>
          </button>
        ) : null}
        <button type="button" className="today-workout__link" onClick={onCreate}>
          <SlidersHorizontal size={16} aria-hidden />
          <span>Criar treino</span>
        </button>
      </div>
    </Card>
  );
}
