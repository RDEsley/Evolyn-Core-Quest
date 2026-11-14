import { Clock3, Dumbbell, Flame, Layers3, Trophy, Zap } from 'lucide-react';
import { Broto } from '@/components/ui/Broto';
import { GameLeafIcon } from '@/components/ui/CurrencyIcon';
import { resolveEquippedTitle } from '@/lib/cosmetic-title';
import { xpLevelFromTotal } from '@shared/types/xp-level';
import { resolvePetId } from '@shared/pets';
import { resolveCosmeticos, type IUserDocument } from '@/types';

interface WorkoutShareData {
  kind: 'workout';
  workoutName: string;
  dateLabel: string;
  xpGained: number;
  leavesGained?: number;
  durationLabel?: string;
  exerciseCount?: number;
  setCount?: number;
  /** Semanas seguidas (sequência 1.0). */
  streakAtual?: number;
}

interface RecordShareData {
  kind: 'record';
  exerciseName: string;
  previousValue: number;
  newValue: number;
  unidade: 'reps' | 'segundos';
  dateLabel: string;
}

interface StreakShareData {
  kind: 'streak';
  /** Semanas seguidas. */
  streakAtual: number;
  dateLabel: string;
}

export type ShareCardData = WorkoutShareData | RecordShareData | StreakShareData;

interface Props {
  data: ShareCardData;
  user: IUserDocument | null;
}

function shareHeading(data: ShareCardData) {
  if (data.kind === 'streak') return { eyebrow: 'Constância', title: 'Semana garantida!' };
  if (data.kind === 'record') return { eyebrow: 'Recorde pessoal', title: 'Novo recorde!' };
  return { eyebrow: 'Mais um passo', title: 'Treino concluído!' };
}

/** Arte vertical (story) exportada em 1080×1920: 270×480 com pixelRatio 4. Tema do app e o pet da pessoa. */
export function ShareCard({ data, user }: Props) {
  const firstName = user?.nome?.trim().split(/\s+/)[0] || 'Alguém';
  const level = xpLevelFromTotal(user?.gamificacao.nivel_xp ?? 0);
  const cosmeticos = resolveCosmeticos(user?.cosmeticos, user?.gamificacao.nivel_xp);
  const pet = resolvePetId(cosmeticos.pet_equipado);
  const equippedTitle = resolveEquippedTitle(cosmeticos.titulo_equipado)?.name;
  const heading = shareHeading(data);
  const weeks = data.kind === 'record' ? Number(user?.gamificacao.semanas_atual ?? 0) : data.streakAtual ?? Number(user?.gamificacao.semanas_atual ?? 0);

  return (
    <div className={`share-card share-card--${data.kind}`}>
      <header className="share-card__header">
        <span className="share-card__brand">Evolyn</span>
        <small>{data.dateLabel}</small>
      </header>

      <main className="share-card__content">
        <div className="share-card__pet">
          <Broto pet={pet} mood="party" size={124} animated={false} />
        </div>
        <p className="share-card__eyebrow">{heading.eyebrow}</p>
        <h2 className="share-card__title">{heading.title}</h2>
        <p className="share-card__name">
          {data.kind === 'workout'
            ? data.workoutName
            : data.kind === 'record'
              ? data.exerciseName
              : `${data.streakAtual} ${data.streakAtual === 1 ? 'semana seguida' : 'semanas seguidas'}`}
        </p>

        {data.kind === 'workout' ? (
          <>
            <div className="share-card__rewards">
              <strong><Zap size={13} aria-hidden /> +{data.xpGained} XP</strong>
              {data.leavesGained ? (
                <strong><GameLeafIcon size={14} aria-hidden /> +{data.leavesGained}</strong>
              ) : null}
            </div>
            {data.durationLabel || data.exerciseCount || data.setCount ? (
              <div className="share-card__stats">
                {data.durationLabel ? <span><Clock3 size={12} /><strong>{data.durationLabel}</strong><small>tempo</small></span> : null}
                {data.exerciseCount ? <span><Dumbbell size={12} /><strong>{data.exerciseCount}</strong><small>exercícios</small></span> : null}
                {data.setCount ? <span><Layers3 size={12} /><strong>{data.setCount}</strong><small>séries</small></span> : null}
              </div>
            ) : null}
          </>
        ) : data.kind === 'record' ? (
          <div className="share-card__record">
            <span>{data.previousValue}</span>
            <b aria-hidden>→</b>
            <strong>{data.newValue}</strong>
            <small>{data.unidade === 'segundos' ? 'segundos' : 'repetições'}</small>
          </div>
        ) : (
          <strong className="share-card__big">{data.streakAtual}</strong>
        )}
      </main>

      <footer className="share-card__footer">
        <div className="share-card__who">
          <strong>{firstName}</strong>
          <span>{equippedTitle ? `${equippedTitle} · ` : ''}Nível {level}</span>
        </div>
        <div className="share-card__meta">
          {weeks > 0 ? <span><Flame size={11} /> {weeks} sem</span> : null}
          {data.kind === 'record' ? <span><Trophy size={11} /> Recorde</span> : null}
        </div>
      </footer>
      <p className="share-card__cta">Bora evoluir junto? · evolyn-core-quest.vercel.app</p>
    </div>
  );
}
