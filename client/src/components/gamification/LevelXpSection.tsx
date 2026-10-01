import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { BarChart2, Flame, Sun, Zap } from 'lucide-react';
import { XpBar } from '@/components/ui/XpBar';
import { useAuth } from '@/hooks/useAuth';
import { resolveCosmeticos, type DashboardStats } from '@/types';
import { ACTIVITY_META_POINTS_PER_ACTIVITY, QUICK_NOTE_META_POINTS, ACTIVITY_META_POINTS_TARGET } from '@shared/economy/activity-xp';
import { MAX_ACCOUNT_LEVEL } from '@/types';

interface Props {
  stats: DashboardStats;
  level: number;
  xpInLevel: number;
  xpToNext: number;
  xpParaLevelUp: number;
  id?: string;
  showRulesLink?: boolean;
  /** Omite o cabeçalho com anel — para quando a página já tem um hero de nível (Dashboard). */
  hideHero?: boolean;
}

export function LevelXpSection({
  stats,
  level,
  xpInLevel,
  xpToNext,
  xpParaLevelUp,
  id,
  showRulesLink = false,
  hideHero = false,
}: Props) {
  const { user } = useAuth();
  const cosmeticos = resolveCosmeticos(user?.cosmeticos, user?.gamificacao.nivel_xp);
  const fundoKey = cosmeticos.banner_equipado.replace('fundo_', '');
  const heroClass =
    fundoKey === 'padrao'
      ? 'game-xp-section__hero'
      : fundoKey === 'praia'
        ? `game-xp-section__hero game-xp-section__hero--skinned-light game-card-banner--${fundoKey}`
        : `game-xp-section__hero game-xp-section__hero--skinned game-card-banner--${fundoKey}`;

  const levelPct = xpToNext > 0 ? Math.min(100, Math.round((xpInLevel / xpToNext) * 100)) : 100;
  const prevLevelRef = useRef(level);
  const [leveledUp, setLeveledUp] = useState(false);

  useEffect(() => {
    if (level > prevLevelRef.current) {
      setLeveledUp(true);
      const timer = window.setTimeout(() => setLeveledUp(false), 1500);
      prevLevelRef.current = level;
      return () => window.clearTimeout(timer);
    }
    prevLevelRef.current = level;
    return undefined;
  }, [level]);

  const isMaxLevel = level >= MAX_ACCOUNT_LEVEL;

  return (
    <section
      id={id}
      className={`game-xp-section glass-card scroll-mt-28 overflow-hidden md:scroll-mt-24${
        hideHero ? ' game-xp-section--home-ambient' : ''
      }`}
    >
      {!hideHero && (
        <header className={heroClass}>
          <div
            className={`game-xp-section__ring${leveledUp ? ' game-xp-section__ring--up' : ''}`}
            style={{ '--level-pct': levelPct } as CSSProperties}
            aria-hidden
          >
            <div className="game-xp-section__level">
              <span className="game-xp-section__level-label">Nível</span>
              <span className="game-xp-section__level-num">{level}</span>
              <span className="game-xp-section__level-pct">{levelPct}%</span>
            </div>
          </div>

          <div className="game-xp-section__summary">
            <h3 className="game-xp-section__title">
              <Zap size={14} className="game-xp-section__title-icon" aria-hidden />
              Nível & XP
            </h3>
            <p className="game-xp-section__subtitle">
              {isMaxLevel ? <strong>Nível {MAX_ACCOUNT_LEVEL} · Máximo</strong> : <>Faltam <strong>{xpParaLevelUp} XP</strong> para o nível <strong>{level + 1}</strong></>}
            </p>
            <ul className="game-xp-section__chips" aria-label="Resumo de XP">
              <li className="game-xp-section__chip game-xp-section__chip--total">
                <span className="game-xp-section__chip-value">{stats.nivel_xp}</span>
                <span className="game-xp-section__chip-label">XP total</span>
              </li>
              <li className="game-xp-section__chip game-xp-section__chip--today">
                <span className="game-xp-section__chip-value">{stats.xp_hoje}</span>
                <span className="game-xp-section__chip-label">XP hoje</span>
              </li>
            </ul>
          </div>
        </header>
      )}

      <div className="game-xp-section__body">
        {hideHero && <h3 className="game-section-title">Nível & XP</h3>}
        {/* Progresso no nível atual */}
        <article className="game-xp-section__panel game-xp-section__panel--level">
          <div className="game-xp-section__panel-head">
            <BarChart2
              size={16}
              className="game-xp-section__panel-icon game-xp-section__panel-icon--level"
              aria-hidden
            />
            <div>
              <p className="game-xp-section__panel-title">Progresso do nível</p>
              <p className="game-xp-section__panel-desc">
                {isMaxLevel ? `${stats.nivel_xp} XP vitalício` : `${xpInLevel} / ${xpToNext} XP · ${levelPct}% completo`}
              </p>
            </div>
            <span className="game-xp-section__panel-badge">{levelPct}%</span>
          </div>
          <XpBar value={isMaxLevel ? 1 : xpInLevel} max={isMaxLevel ? 1 : xpToNext} showValues={false} />
          <p className="game-xp-section__panel-foot">
            {isMaxLevel ? 'Você alcançou o nível máximo desta jornada.' : `Mais ${xpParaLevelUp} XP para nível ${level + 1}`}
          </p>
        </article>

        {/* XP diário */}
        <article className="game-xp-section__panel game-xp-section__panel--daily-full">
          <div className="game-xp-section__panel-head">
            <Sun
              size={16}
              className="game-xp-section__panel-icon game-xp-section__panel-icon--daily"
              aria-hidden
            />
            <div>
              <p className="game-xp-section__panel-title">XP de hoje</p>
              <p className="game-xp-section__panel-desc">
                {stats.xp_hoje} XP ganhos hoje
              </p>
            </div>
          </div>
          <p className="game-xp-section__panel-hint">O XP soma ao seu nível e permanece acumulado. Só o contador de hoje reinicia a cada dia.</p>
          <p className="game-xp-section__panel-hint">A Meta de Atividade é separada: +{ACTIVITY_META_POINTS_PER_ACTIVITY} pts por atividade e +{QUICK_NOTE_META_POINTS} pts por Nota Rápida. {ACTIVITY_META_POINTS_TARGET} pts liberam o Presente Diário.</p>
        </article>

        {/* Dica de streak */}
        {stats.streak_atual > 0 && (
          <div className="game-xp-section__streak-row">
            <Flame size={13} className="game-xp-section__streak-icon" aria-hidden />
            <span>
              Streak de{' '}
              <strong>
                {stats.streak_atual} dia{stats.streak_atual !== 1 ? 's' : ''}
              </strong>{' '}
              · uma ação válida no dia mantém sua sequência, inclusive em dias de descanso
            </span>
          </div>
        )}

        {showRulesLink && (
          <p className="game-xp-section__footnote">
            Treinos, atividades e outras recompensas têm regras próprias.{' '}
            <Link to="/configuracoes#regras-xp" className="game-xp-section__link">
              Ver regras de XP
            </Link>
          </p>
        )}
      </div>
    </section>
  );
}
