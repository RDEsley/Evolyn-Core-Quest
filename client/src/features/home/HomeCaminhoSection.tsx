import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ChevronRight, Flag, Gift, Map, Trophy } from 'lucide-react';
import type { LevelRewardTrackResponse } from '@shared/progression/level-reward-types';
import { isMegaPlantLevel } from '@shared/progression/level-reward-types';
import { xpProgressFromTotal } from '@shared/types/xp-level';
import { RewardChest } from '@/features/level-path/EvolutionLandscape';
import { regionAppearance, regionForLevel } from '@/features/level-path/evolution-map';
import { useApp } from '@/hooks/useApp';
import { getLevelRewardTrack } from '@/lib/api/level-rewards';

export function HomeCaminhoSection() {
  const { stats } = useApp();
  const [track, setTrack] = useState<LevelRewardTrackResponse | null>(null);
  const progress = stats ? xpProgressFromTotal(stats.nivel_xp) : null;
  const currentLevel = progress?.level;

  useEffect(() => {
    if (currentLevel == null) return;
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
  }, [currentLevel]);

  if (!stats || !progress || currentLevel == null) return null;

  const nextLevel = progress.isMaxLevel ? null : currentLevel + 1;
  const currentTrack = track?.currentLevel === currentLevel ? track : null;
  const nextNode = currentTrack?.nodes.find((node) => node.level === nextLevel);
  const unclaimed = currentTrack?.unclaimedCount ?? stats.unclaimed_level_rewards ?? 0;
  const region = regionForLevel(currentLevel);
  const world = regionAppearance(region);
  const percent = progress.xpToNext > 0
    ? Math.min(100, Math.round((progress.xpInLevel / progress.xpToNext) * 100))
    : 100;
  const nextMega = nextLevel != null && isMegaPlantLevel(nextLevel);
  const status = unclaimed > 0
    ? `${unclaimed} baú${unclaimed === 1 ? '' : 's'} para coletar`
    : nextLevel == null
      ? 'Todos os capítulos explorados'
      : `${nextMega ? 'Mega Plant' : 'Próximo baú'} no nível ${nextLevel}`;

  return (
    <Link
      to="/progresso/niveis"
      state={{ focusLevel: currentLevel }}
      className="home-caminho"
      data-ready={unclaimed > 0}
      aria-labelledby="home-caminho-title"
      aria-describedby="home-caminho-status"
    >
      <div className="home-caminho__topline">
        <p className="home-caminho__eyebrow"><Map size={13} aria-hidden /> Progressão</p>
        <span className="home-caminho__chapter">Cap. {String(region + 1).padStart(2, '0')}</span>
      </div>

      <div className="home-caminho__body">
        <div className="home-caminho__copy">
          <h2 id="home-caminho-title">Caminho da<br />Evolução</h2>
          <p className="home-caminho__level">
            <Flag size={13} aria-hidden />
            <span>Nível <strong>{currentLevel}</strong></span>
            {nextLevel != null
              ? <><ArrowRight size={13} aria-hidden /><strong>{nextLevel}</strong></>
              : <span> · máximo</span>}
          </p>
        </div>
        <div className="home-caminho__treasure" aria-hidden>
          <svg className="home-caminho__trail" viewBox="0 0 150 110" fill="none" focusable="false">
            <path d="M8 94C37 94 24 72 46 72H84C128 72 131 35 110 24" stroke="#72BC9D" strokeWidth="13" strokeLinecap="round" opacity=".25" />
            <path d="M8 91C37 91 24 69 46 69H84C128 69 131 32 110 21" stroke="#EDE4B5" strokeWidth="8" strokeLinecap="round" />
            <circle cx="20" cy="85" r="6" fill="#88E6B7" stroke="#164C48" strokeWidth="3" />
            <circle cx="53" cy="69" r="6" fill="#88E6B7" stroke="#164C48" strokeWidth="3" />
            <path d="m123 2 2 6 6 2-6 2-2 6-2-6-6-2 6-2ZM21 26l1 4 4 1-4 1-1 4-1-4-4-1 4-1Z" fill="#FFE49D" />
          </svg>
          <RewardChest className="evolution-chest" mega={nextMega || progress.isMaxLevel} bonus={nextNode?.reward.lane === 'premium'} />
        </div>
      </div>

      <div className="home-caminho__progress-meta">
        <span>{world.name}</span>
        <strong>{progress.isMaxLevel ? 'Concluído' : `${percent}%`}</strong>
      </div>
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

      <div className="home-caminho__footer">
        <p className="home-caminho__reward" id="home-caminho-status">
          {progress.isMaxLevel && unclaimed === 0 ? <Trophy size={15} aria-hidden /> : <Gift size={15} aria-hidden />}
          <span>{status}</span>
        </p>
        <span className="home-caminho__cta">
          {unclaimed > 0 ? 'Coletar' : 'Explorar'}<ChevronRight size={16} aria-hidden />
        </span>
      </div>
    </Link>
  );
}
