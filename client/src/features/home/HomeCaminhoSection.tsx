import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Crown, Gift, Snowflake, Sprout, Zap } from 'lucide-react';
import type { LevelRewardItem, LevelRewardTrackResponse } from '@shared/progression/level-reward-types';
import { COSMETIC_BY_ID } from '@shared/cosmetics';
import { xpProgressFromTotal } from '@shared/types/xp-level';
import { GameLeafIcon, GoldenLeafIcon } from '@/components/ui/CurrencyIcon';
import { useApp } from '@/hooks/useApp';
import { getLevelRewardTrack } from '@/lib/api/level-rewards';

function formatUnclaimed(count: number): string {
  if (count <= 0) return '';
  return count > 99 ? '99+' : String(count);
}

function rewardLabel(item: LevelRewardItem | undefined): string {
  if (!item) return 'Presente surpresa';
  if (item.type === 'leaves') return `+${item.amount} Folhas`;
  if (item.type === 'golden_leaves') return `+${item.amount} Folha${item.amount === 1 ? '' : 's'} Dourada${item.amount === 1 ? '' : 's'}`;
  if (item.type === 'frozen_streak') return `${item.amount} Frozen Streak`;
  if (item.type === 'xp') return `+${item.amount} XP`;
  return COSMETIC_BY_ID[item.cosmeticId]?.nome ?? 'Cosmético';
}

function RewardIcon({ item }: { item?: LevelRewardItem }) {
  if (item?.type === 'leaves') return <GameLeafIcon size={16} aria-hidden />;
  if (item?.type === 'golden_leaves') return <GoldenLeafIcon size={16} aria-hidden />;
  if (item?.type === 'frozen_streak') return <Snowflake size={16} aria-hidden />;
  if (item?.type === 'xp') return <Zap size={16} aria-hidden />;
  if (item?.type === 'cosmetic') return <Crown size={16} aria-hidden />;
  return <Gift size={16} aria-hidden />;
}

export function HomeCaminhoSection() {
  const { stats } = useApp();
  const [track, setTrack] = useState<LevelRewardTrackResponse | null>(null);
  useEffect(() => {
    let active = true;
    const loadTrack = async () => {
      try {
        const next = await getLevelRewardTrack();
        if (active) setTrack(next);
      } catch (error) {
        console.error('[Home] level reward preview failed to load', error);
      }
    };
    void loadTrack();
    window.addEventListener('focus', loadTrack);
    return () => {
      active = false;
      window.removeEventListener('focus', loadTrack);
    };
  }, []);

  if (!stats) return null;

  const progress = xpProgressFromTotal(stats.nivel_xp);
  const currentLevel = progress.level;
  const nextLevel = progress.isMaxLevel ? null : currentLevel + 1;
  const nextNode = track?.nodes.find((node) => node.level === nextLevel);
  const reward = nextNode?.reward.items[0];
  const unclaimed = track?.unclaimedCount ?? stats.unclaimed_level_rewards ?? 0;
  const badge = formatUnclaimed(unclaimed);
  const percent = progress.xpToNext > 0
    ? Math.min(100, Math.round((progress.xpInLevel / progress.xpToNext) * 100))
    : 100;

  const rewardLaneLocked = nextNode?.reward.lane === 'premium' && track?.hasLevelPass === false;

  return (
    <Link
      to="/progresso/niveis"
      className="home-caminho"
      aria-labelledby="home-caminho-title"
      aria-describedby="home-caminho-status"
    >
      <div className="home-caminho__ambient" aria-hidden>
        <span className="home-caminho__vine home-caminho__vine--a" />
        <span className="home-caminho__vine home-caminho__vine--b" />
        <span className="home-caminho__leaf home-caminho__leaf--1" />
        <span className="home-caminho__leaf home-caminho__leaf--2" />
        <Sprout className="home-caminho__sprout" size={36} strokeWidth={1.4} />
      </div>
      <div className="home-caminho__copy">
        <p className="home-caminho__eyebrow">Progressão</p>
        <h2 id="home-caminho-title">Caminho da Evolução</h2>
        <p className="home-caminho__level">
          Nível <strong>{currentLevel}</strong>
          {nextLevel != null ? <span> → {nextLevel}</span> : <span> · nível máximo</span>}
        </p>
        <div
          className="home-caminho__progress"
          role="progressbar"
          aria-label={nextLevel == null ? 'Nível máximo' : `Progresso do nível ${currentLevel} para ${nextLevel}`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
        >
          <span style={{ width: `${percent}%` }} />
        </div>
        <p className="home-caminho__reward">
          <RewardIcon item={reward} />
          {nextLevel == null
            ? 'Trilha concluída'
            : track
              ? `${rewardLaneLocked ? 'Level Pass · ' : 'Próxima recompensa · '}${rewardLabel(reward)}`
              : 'Próxima recompensa · abrindo caminho…'}
        </p>
      </div>
      <div className="home-caminho__status" id="home-caminho-status">
        {badge ? <span className="home-caminho__badge" aria-hidden>{badge}</span> : null}
        <span className={`home-caminho__status-text${unclaimed > 0 ? ' is-ready' : ''}`}>
          {unclaimed > 0 ? 'Resgatar' : 'Abrir trilha'}
        </span>
      </div>
    </Link>
  );
}
