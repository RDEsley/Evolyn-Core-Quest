import { useCallback, useState } from 'react';
import { Star } from 'lucide-react';
import { GameButton } from '@/components/ui/GameButton';
import type { AdminOverviewResponse } from '@/lib/api/admin';
import { getAdminRatings } from '@/lib/api/admin';
import { AdminFilterSearch, AdminListSkeleton, AdminSectionError, adminMatches } from './AdminCommon';
import { useAdminPagedList } from './useAdminPagedList';

export function AdminRatingsTab({ overview }: { overview: AdminOverviewResponse | null }) {
  const loadPage = useCallback(async (page: number) => {
    const result = await getAdminRatings(page);
    return { items: result.ratings, hasMore: result.hasMore };
  }, []);
  const list = useAdminPagedList('ratings', loadPage);
  const [query, setQuery] = useState('');

  return (
    <section className="admin-tab-content" aria-label="Avaliações">
      <div className="admin-rating-summary admin-rating-summary--tab">
        <div><span>Média geral</span><strong>{overview?.media_estrelas == null ? '—' : `${overview.media_estrelas.toFixed(1)}★`}</strong></div>
        <div><span>Avaliações recebidas</span><strong>{overview?.ratings_count.toLocaleString('pt-BR') ?? '—'}</strong></div>
      </div>
      <div className="admin-rating-bars admin-rating-bars--tab" aria-label="Distribuição de notas">
        {[5, 4, 3, 2, 1].map((stars) => {
          const count = overview?.ratings_distribution[stars] ?? 0;
          const width = overview?.ratings_count ? Math.round((count / overview.ratings_count) * 100) : 0;
          return <div className="admin-rating-bars__row" key={stars}><span>{stars}★</span><span className="admin-rating-bars__track" aria-hidden><span style={{ width: `${width}%` }} /></span><span>{count}</span></div>;
        })}
      </div>

      <AdminFilterSearch value={query} onChange={setQuery} placeholder="Buscar nome ou comentário" label="Buscar avaliações" />
      {list.error && list.items.length === 0 ? <AdminSectionError message={list.error} onRetry={list.reload} /> : null}
      {list.loading && list.items.length === 0 ? <AdminListSkeleton /> : null}
      {list.refreshing ? <p className="admin-stale-note" role="status">Atualizando comentários…</p> : null}
      {list.error && list.items.length > 0 ? <p className="admin-stale-note" role="status">A atualização falhou; os comentários carregados foram mantidos. <button type="button" onClick={list.reload}>Tentar novamente</button></p> : null}
      {!list.loading && !list.error && list.items.length === 0 ? <p className="admin-empty-state"><Star size={20} aria-hidden />Nenhuma avaliação ainda.</p> : null}

      <div className="admin-card-list" aria-busy={list.loading || list.refreshing || list.loadingMore}>
        {list.items.filter((rating) => adminMatches(query, rating.nome, rating.comentario, ``)).map((rating) => (
          <article className="admin-rating-card" key={rating.id}>
            <div className="admin-inbox-card__top">
              <strong>{rating.nome}</strong>
              <span className="admin-rating-stars" aria-label={`${rating.estrelas} de 5 estrelas`}>
                {'★'.repeat(rating.estrelas)}<span>{'★'.repeat(5 - rating.estrelas)}</span>
              </span>
            </div>
            {rating.comentario ? <p className="admin-inbox-card__text">{rating.comentario}</p> : <p className="admin-caption">Sem comentário.</p>}
            <time className="admin-inbox-card__date" dateTime={rating.criada_em}>{new Date(rating.criada_em).toLocaleString('pt-BR')}</time>
          </article>
        ))}
      </div>
      {list.hasMore ? <GameButton variant="secondary" className="admin-load-more" disabled={list.loadingMore} aria-busy={list.loadingMore} onClick={() => void list.loadMore()}>{list.loadingMore ? 'Carregando…' : 'Carregar mais avaliações'}</GameButton> : null}
    </section>
  );
}
