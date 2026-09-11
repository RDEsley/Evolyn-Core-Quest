import { Link } from 'react-router-dom';
import { ChevronRight, Gift, Sprout } from 'lucide-react';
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
    <section className="home-caminho glass-card" aria-labelledby="home-caminho-title">
      <div className="home-caminho__ambient" aria-hidden>
        <Sprout size={42} />
        <Sprout size={28} />
      </div>
      <div className="home-caminho__copy">
        <h2 id="home-caminho-title">Caminho de Evolução</h2>
        <p>
          Nível <strong>{level}</strong> · recompensas botânicas conforme você sobe.
        </p>
      </div>
      <Link to="/progresso/niveis" className="home-caminho__cta">
        {badge ? <span className="home-caminho__badge">{badge}</span> : null}
        <Gift size={16} aria-hidden />
        Ver caminho
        <ChevronRight size={16} aria-hidden />
      </Link>
    </section>
  );
}
