import { Capacitor } from '@capacitor/core';
import { Activity, Flag, Inbox, Star, Users } from 'lucide-react';
import type { AdminOverviewResponse } from '@/lib/api/admin';
import { getRunningRelease } from '@/lib/app-release';
import { AdminListSkeleton, AdminSectionError } from './AdminCommon';

export function AdminOverviewTab({
  overview,
  loading,
  error,
  onRetry,
}: {
  overview: AdminOverviewResponse | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
}) {
  if (loading && !overview) return <AdminListSkeleton rows={3} />;
  if (error && !overview) return <AdminSectionError message={error} onRetry={onRetry} />;
  if (!overview) return null;

  const cards = [
    { label: 'Contas', value: overview.total_usuarios, icon: Users, tone: 'green' },
    { label: 'Inbox pendente', value: overview.pending_support, icon: Inbox, tone: 'amber' },
    { label: 'Denúncias', value: overview.pending_reports, icon: Flag, tone: 'rose' },
    { label: 'Avaliações', value: overview.ratings_count, icon: Star, tone: 'violet' },
  ] as const;
  const release = getRunningRelease();
  const platform = Capacitor.isNativePlatform() ? Capacitor.getPlatform() : 'web';
  const checkedAt = new Date(overview.checked_at);
  const checkedLabel = Number.isNaN(checkedAt.getTime())
    ? 'horário indisponível'
    : checkedAt.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

  return (
    <section className="admin-overview" aria-label="Visão geral">
      {error ? <p className="admin-stale-note" role="status">Resumo anterior mantido. A atualização falhou: {error}</p> : null}
      <div className="admin-overview__cards">
        {cards.map(({ label, value, icon: Icon, tone }) => (
          <article className={`admin-metric-card admin-metric-card--${tone}`} key={label}>
            <span><Icon size={17} aria-hidden /></span>
            <div><p>{label}</p><strong>{value.toLocaleString('pt-BR')}</strong></div>
          </article>
        ))}
      </div>

      <article className="glass-card admin-rating-summary">
        <div className="admin-section-heading">
          <div><span>Percepção do app</span><h2>Avaliações</h2></div>
          <strong>{overview.media_estrelas == null ? '—' : `${overview.media_estrelas.toFixed(1)}★`}</strong>
        </div>
        {overview.ratings_count === 0 ? (
          <p className="admin-empty-state">Nenhuma avaliação ainda.</p>
        ) : (
          <div className="admin-rating-bars" aria-label="Distribuição das avaliações">
            {[5, 4, 3, 2, 1].map((stars) => {
              const count = overview.ratings_distribution[stars] ?? 0;
              const width = Math.round((count / overview.ratings_count) * 100);
              return (
                <div className="admin-rating-bars__row" key={stars}>
                  <span>{stars}★</span>
                  <span className="admin-rating-bars__track" aria-hidden>
                    <span style={{ width: `${width}%` }} />
                  </span>
                  <span>{count}</span>
                </div>
              );
            })}
          </div>
        )}
        <p className="admin-caption">A média e a distribuição usam contagens exatas no banco.</p>
      </article>

      <article className="glass-card admin-diagnostic">
        <div className="admin-diagnostic__icon"><Activity size={17} aria-hidden /></div>
        <div>
          <h2>Diagnóstico desta sessão</h2>
          <p>API administrativa respondeu às {checkedLabel}.</p>
          <small>App {release.version} · build {release.build} · {platform} · ambiente {import.meta.env.MODE}</small>
        </div>
        <span className="admin-diagnostic__ok">Conectada</span>
      </article>
    </section>
  );
}
