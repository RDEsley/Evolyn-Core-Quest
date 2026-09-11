import { Clock3, Dumbbell, Flame, Layers3, Medal, Sprout, Trophy, Zap } from 'lucide-react';
import { CosmeticAvatar } from '@/components/cosmetics/CosmeticAvatar';
import { GameLeafIcon } from '@/components/ui/CurrencyIcon';
import { resolveEquippedTitle } from '@/lib/cosmetic-title';
import { xpLevelFromTotal } from '@shared/types/xp-level';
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
  streakAtual: number;
  streakMaior?: number;
  dateLabel: string;
}

export type ShareCardData = WorkoutShareData | RecordShareData | StreakShareData;

interface Props {
  data: ShareCardData;
  user: IUserDocument | null;
}

function shareHeading(data: ShareCardData) {
  if (data.kind === 'streak') return { eyebrow: 'Constância cultivada', title: 'Sequência ativa' };
  if (data.kind === 'record') return { eyebrow: 'Nova conquista pessoal', title: 'Novo recorde' };
  return { eyebrow: 'Mais um passo na evolução', title: 'Treino concluído' };
}

/** Arte vertical exportável em 1080×1920 (270×480 com pixelRatio 4). */
export function ShareCard({ data, user }: Props) {
  const firstName = user?.nome?.trim().split(/\s+/)[0] || 'Atleta Evolyn';
  const level = xpLevelFromTotal(user?.gamificacao.nivel_xp ?? 0);
  const cosmeticos = resolveCosmeticos(user?.cosmeticos, user?.gamificacao.nivel_xp);
  const equippedTitle = resolveEquippedTitle(cosmeticos.titulo_equipado)?.name;
  const heading = shareHeading(data);
  const streak = data.kind === 'record'
    ? user?.gamificacao.streak_atual ?? 0
    : data.streakAtual ?? user?.gamificacao.streak_atual ?? 0;

  return (
    <div
      className={`share-card share-card--${data.kind}${cosmeticos.banner_equipado && cosmeticos.banner_equipado !== 'fundo_padrao' ? ` share-card--banner-${cosmeticos.banner_equipado.replace('fundo_', '')}` : ''}`}
    >
      <div className="share-card__ambient" aria-hidden>
        <span />
        <span />
        <span />
      </div>

      <header className="share-card__header">
        <span className="share-card__logo" aria-hidden><Sprout size={19} strokeWidth={2.4} /></span>
        <div>
          <strong>Evolyn</strong>
          <small>Plantando a sua evolução</small>
        </div>
      </header>

      <main className="share-card__content">
        <p className="share-card__eyebrow">{heading.eyebrow}</p>
        <h2 className="share-card__title">{heading.title}</h2>
        <p className="share-card__name">
          {data.kind === 'workout'
            ? data.workoutName
            : data.kind === 'record'
              ? data.exerciseName
              : `${data.streakAtual} dias em movimento`}
        </p>

        <div className="share-card__hero-icon" aria-hidden>
          {data.kind === 'streak' ? <Flame size={26} /> : data.kind === 'record' ? <Medal size={26} /> : <Zap size={26} />}
        </div>

        {data.kind === 'workout' ? (
          <div className="share-card__reward-row">
            <strong><Zap size={15} aria-hidden /> +{data.xpGained} XP</strong>
            {data.leavesGained ? (
              <strong><GameLeafIcon size={16} aria-hidden /> +{data.leavesGained} Folhas</strong>
            ) : null}
          </div>
        ) : data.kind === 'record' ? (
          <div className="share-card__record-value">
            <span>{data.previousValue}</span><b aria-hidden>→</b><strong>{data.newValue}</strong>
            <small>{data.unidade === 'segundos' ? 'segundos' : 'repetições'}</small>
          </div>
        ) : (
          <strong className="share-card__streak-value">{data.streakAtual}<small>dias</small></strong>
        )}

        {data.kind === 'workout' && (data.durationLabel || data.exerciseCount || data.setCount) ? (
          <div className="share-card__session-stats">
            {data.durationLabel ? <span><Clock3 size={14} /><strong>{data.durationLabel}</strong><small>tempo</small></span> : null}
            {data.exerciseCount ? <span><Dumbbell size={14} /><strong>{data.exerciseCount}</strong><small>exercícios</small></span> : null}
            {data.setCount ? <span><Layers3 size={14} /><strong>{data.setCount}</strong><small>séries</small></span> : null}
          </div>
        ) : null}
      </main>

      <footer className="share-card__identity">
        <CosmeticAvatar user={user} size="lg" />
        <div>
          <strong>{firstName}</strong>
          <span>{equippedTitle || `Nível ${level}`}</span>
          {equippedTitle ? <small>Nível {level}</small> : null}
        </div>
        <div className="share-card__identity-meta">
          {streak > 0 ? <span><Flame size={12} /> {streak}d</span> : null}
          {data.kind === 'record' ? <span><Trophy size={12} /> Recorde</span> : null}
          <small>{data.dateLabel}</small>
        </div>
      </footer>
    </div>
  );
}
