import { Link } from 'react-router-dom';
import { Sprout } from 'lucide-react';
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
  const statusText =
    unclaimed > 0
      ? unclaimed === 1
        ? '1 recompensa aguardando'
        : `${unclaimed} recompensas aguardando`
      : 'Continue evoluindo para o próximo marco';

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
      <div className="home-caminho__status" id="home-caminho-status" aria-hidden={false}>
        {badge ? (
          <span className="home-caminho__badge" aria-hidden>
            {badge}
          </span>
        ) : null}
        <span className="home-caminho__status-text">{statusText}</span>
      </div>
    </Link>
  );
}
