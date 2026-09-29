import { useEffect, useState, type MouseEvent } from 'react';
import { Link } from 'react-router-dom';
import { Gift, Sparkles } from 'lucide-react';
import { claimQuest, type QuestStatus } from '@/lib/api/quests';
import { useAuth } from '@/hooks/useAuth';
import { successHaptic } from '@/lib/platform/native-runtime';
import { showGameToast } from '@/lib/game-toast';
import { emitXpEarned } from '@/lib/xp-orbs';
import { emitProgressionFeedback } from '@/lib/progression-feedback';
import { GameButton } from '@/components/ui/GameButton';
import { resolveHomeQuestTeaserState } from './home-quest-teaser-state';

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
  const { applyUser } = useAuth();
  const [claiming, setClaiming] = useState(false);
  const [local, setLocal] = useState<FeaturedQuest | null | undefined>(undefined);
  /** ID coletado com sucesso — permanece escondido até o pai trazer outro featured.id. */
  const [stickyClaimedId, setStickyClaimedId] = useState<string | null>(null);

  useEffect(() => {
    if (!stickyClaimedId) return;
    // Pai reconciliou: sem featured, ou featured com outro ID.
    if (featured == null || featured.id !== stickyClaimedId) {
      setStickyClaimedId(null);
      setLocal(undefined);
    }
  }, [featured, stickyClaimedId]);

  const view = resolveHomeQuestTeaserState({
    ready,
    featured,
    stickyClaimedId,
    local,
  });

  if (unavailable) {
    return (
      <div className="home-quest-teaser home-quest-teaser--empty" role="status">
        <Gift size={18} aria-hidden className="home-quest-teaser__icon" />
        <div className="home-quest-teaser__copy">
          <p className="home-quest-teaser__kicker">Missões</p>
          <p className="home-quest-teaser__title">Resumo temporariamente indisponível</p>
        </div>
        <Link to="/atividades?tab=missoes" className="home-quest-teaser__link">
          Abrir missões
        </Link>
      </div>
    );
  }

  if (view.phase === 'loading' || view.phase === 'waiting-next') {
    return (
      <div
        className="home-quest-teaser home-quest-teaser--skeleton"
        aria-hidden={view.phase === 'loading' || undefined}
        aria-busy={view.phase === 'waiting-next' || undefined}
        aria-label={view.phase === 'waiting-next' ? 'Atualizando missão' : undefined}
      >
        <div className="home-quest-teaser__skel-icon" />
        <div className="home-quest-teaser__skel-copy">
          <div className="home-quest-teaser__skel-line" />
          <div className="home-quest-teaser__skel-line home-quest-teaser__skel-line--short" />
        </div>
      </div>
    );
  }

  if (view.phase === 'empty' || !view.quest) {
    return (
      <div className="home-quest-teaser home-quest-teaser--empty">
        <Gift size={18} aria-hidden className="home-quest-teaser__icon" />
        <div className="home-quest-teaser__copy">
          <p className="home-quest-teaser__kicker">Missões</p>
          <p className="home-quest-teaser__title">Veja suas missões do período</p>
        </div>
        <Link to="/atividades?tab=missoes" className="home-quest-teaser__link">
          Ver missões
        </Link>
      </div>
    );
  }

  const quest = view.quest as FeaturedQuest;
  const pct = Math.min(100, Math.round((quest.progress / quest.goal) * 100));
  const canClaim = view.canClaim;

  const handleClaim = async (origin: HTMLElement | null) => {
    if (claiming || !canClaim) return;
    setClaiming(true);
    try {
      const res = await claimQuest(quest.id);
      applyUser(res.user);
      if (res.xp_ganho > 0) emitXpEarned(res.xp_ganho, origin);
      emitProgressionFeedback({ level_up: res.level_up });
      void successHaptic();
      showGameToast(`+${res.xp_ganho} XP pela missão "${quest.title}"!`, {
        variant: 'success',
      });
      // Sticky ANTES do dispatch — quests-changed NÃO limpa stickyClaimedId.
      setStickyClaimedId(quest.id);
      setLocal({ ...quest, claimed: true, progress: quest.goal });
      window.dispatchEvent(new Event('evolyn:quests-changed'));
    } catch (err) {
      showGameToast(err instanceof Error ? err.message : 'Erro ao coletar.', {
        variant: 'error',
      });
    } finally {
      setClaiming(false);
    }
  };

  return (
    <section className="home-quest-teaser" aria-label="Missão em destaque">
      <Sparkles size={18} aria-hidden className="home-quest-teaser__icon" />
      <div className="home-quest-teaser__copy">
        <p className="home-quest-teaser__kicker">Missão em destaque · {SCOPE_LABEL[quest.scope]}</p>
        <p className="home-quest-teaser__title">{quest.title}</p>
        <div className="home-quest-teaser__bar" aria-hidden>
          <div className="home-quest-teaser__bar-fill" style={{ width: `${pct}%` }} />
        </div>
        <p className="home-quest-teaser__meta">
          {quest.progress}/{quest.goal} · +{quest.xp} XP
        </p>
      </div>
      <div className="home-quest-teaser__actions">
        {canClaim ? (
          <GameButton
            size="sm"
            disabled={claiming}
            onClick={(event: MouseEvent<HTMLButtonElement>) => void handleClaim(event.currentTarget)}
          >
            Coletar
          </GameButton>
        ) : (
          <Link to="/atividades?tab=missoes" className="home-quest-teaser__link">
            Ver missões
          </Link>
        )}
      </div>
    </section>
  );
}
