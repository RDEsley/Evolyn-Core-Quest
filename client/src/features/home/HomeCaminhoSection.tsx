import { Link } from 'react-router-dom';
import { Check, ChevronRight, Sprout } from 'lucide-react';
import { useApp } from '@/hooks/useApp';
import { xpLevelFromTotal } from '@shared/types/xp-level';

function formatUnclaimed(count: number): string {
  if (count <= 0) return '';
  return count > 99 ? '99+' : String(count);
}

export function HomeCaminhoSection() {
  const { stats } = useApp();
  if (!stats) return null;

  const level = xpLevelFromTotal(stats.nivel_xp);
  const unclaimed = stats.unclaimed_level_rewards ?? 0;
  const badge = formatUnclaimed(unclaimed);

  return (
    <section className="home-caminho" aria-labelledby="home-caminho-title">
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
          Nível <strong>{level}</strong>
          {unclaimed > 0 ? (
            <span className="home-caminho__available">
              {' '}
              · {unclaimed === 1 ? '1 recompensa disponível' : `${unclaimed} recompensas disponíveis`}
            </span>
          ) : (
            <span className="home-caminho__next"> · continue crescendo</span>
          )}
        </p>
      </div>
      <Link to="/progresso/niveis" className="home-caminho__cta">
        {badge ? (
          <span className="home-caminho__badge" aria-label={`${unclaimed} recompensas para coletar`}>
            {badge}
          </span>
        ) : (
          <Check size={14} className="home-caminho__ok" aria-hidden />
        )}
        Ver caminho
        <ChevronRight size={16} aria-hidden />
      </Link>
    </section>
  );
}
