import { Link } from 'react-router-dom';
import { ChevronRight, ScrollText } from 'lucide-react';
import type { QuestStatus } from '@/lib/api/quests';
import { playClick } from '@/lib/sounds';

type FeaturedQuest = Pick<
  QuestStatus,
  'id' | 'scope' | 'title' | 'description' | 'goal' | 'xp' | 'progress' | 'claimed'
>;

const SCOPE_LABEL: Record<FeaturedQuest['scope'], string> = {
  daily: 'Diária',
  weekly: 'Semanal',
  monthly: 'Mensal',
};

/**
 * Teaser de missão na Home — dados vêm do DaySnapshot (sem fetch próprio).
 * Reserva altura estável para não empurrar o layout quando o /day chega.
 */
export function HomeQuestTeaser({
  featured,
  ready,
  unavailable = false,
}: {
  featured: FeaturedQuest | null | undefined;
  /** false enquanto o DaySnapshot ainda não chegou. */
  ready: boolean;
  unavailable?: boolean;
}) {
  if (unavailable) {
    return (
      <Link to="/atividades?tab=missoes" onClick={() => playClick()} className="home-quest-teaser home-quest-teaser--empty">
        <ScrollText size={20} aria-hidden className="home-quest-teaser__icon" />
        <div className="home-quest-teaser__copy">
          <p className="home-quest-teaser__kicker">Missões</p>
          <p className="home-quest-teaser__title">Resumo temporariamente indisponível</p>
        </div>
        <span className="home-quest-teaser__link">
          Abrir missões
        </span>
      </Link>
    );
  }

  if (!ready) {
    return (
      <div
        className="home-quest-teaser home-quest-teaser--skeleton"
        aria-busy="true"
        aria-label="Carregando missão"
      >
        <div className="home-quest-teaser__skel-icon" />
        <div className="home-quest-teaser__skel-copy">
          <div className="home-quest-teaser__skel-line" />
          <div className="home-quest-teaser__skel-line home-quest-teaser__skel-line--short" />
        </div>
      </div>
    );
  }

  if (!featured || featured.claimed) {
    return (
      <Link to="/atividades?tab=missoes" onClick={() => playClick()} className="home-quest-teaser home-quest-teaser--empty">
        <ScrollText size={20} aria-hidden className="home-quest-teaser__icon" />
        <div className="home-quest-teaser__copy">
          <p className="home-quest-teaser__kicker">Missões</p>
          <p className="home-quest-teaser__title">Veja suas missões do período</p>
        </div>
        <span className="home-quest-teaser__link">
          Ver missões
        </span>
      </Link>
    );
  }

  const quest = featured;
  const pct = quest.goal > 0 ? Math.min(100, Math.round((quest.progress / quest.goal) * 100)) : 0;
  const canClaim = quest.progress >= quest.goal;

  return (
    <Link
      to="/atividades?tab=missoes"
      onClick={() => playClick()}
      className={`home-quest-teaser${canClaim ? ' home-quest-teaser--ready' : ''}`}
      aria-label={`${quest.title} — ${canClaim ? 'ver e resgatar em Missões' : 'ver missões'}`}
    >
      <ScrollText size={20} aria-hidden className="home-quest-teaser__icon" />
      <div className="home-quest-teaser__copy">
        <p className="home-quest-teaser__kicker">{canClaim ? 'Pronta para resgatar' : 'Missão em destaque'} · {SCOPE_LABEL[quest.scope]}</p>
        <p className="home-quest-teaser__title">{quest.title}</p>
        <div className="home-quest-teaser__bar" aria-hidden>
          <div className="home-quest-teaser__bar-fill" style={{ width: `${pct}%` }} />
        </div>
        <p className="home-quest-teaser__meta">
          {Math.min(quest.progress, quest.goal)}/{quest.goal} · +{quest.xp} XP
        </p>
      </div>
      <span className={`home-quest-teaser__link${canClaim ? ' home-quest-teaser__link--ready' : ''}`}>
        {canClaim ? 'Ver e resgatar' : 'Ver missões'}
        <ChevronRight size={15} aria-hidden />
      </span>
    </Link>
  );
}
