import { useCallback, useRef, useState } from 'react';
import { Archive, Check, Flag, ShieldCheck } from 'lucide-react';
import { ModerationModal } from '@/components/admin/ModerationModal';
import { GameButton } from '@/components/ui/GameButton';
import { getErrorMessage } from '@/lib/api-errors';
import { showGameToast } from '@/lib/game-toast';
import { getAdminReports, resolveAdminReport, type AdminReportEntry } from '@/lib/api/admin';
import { useAuth } from '@/hooks/useAuth';
import { REPORT_MOTIVO_LABELS } from '@/types';
import { AdminFilterSearch, AdminListSkeleton, AdminSectionError, adminMatches } from './AdminCommon';
import { useAdminPagedList } from './useAdminPagedList';

const FILTERS = [
  { id: 'pendente', label: 'Pendentes' },
  { id: 'revisado', label: 'Revisadas' },
  { id: 'arquivado', label: 'Arquivadas' },
  { id: 'todos', label: 'Todas' },
] as const;

export function AdminModerationTab({ onPendingDelta }: { onPendingDelta: (delta: number) => void }) {
  const { user } = useAuth();
  const [filter, setFilter] = useState<(typeof FILTERS)[number]['id']>('pendente');
  const [moderating, setModerating] = useState<AdminReportEntry['reported_user']>(null);
  const [busyIds, setBusyIds] = useState<Set<string>>(() => new Set());
  const [query, setQuery] = useState('');
  const busyRef = useRef(new Set<string>());
  const loadPage = useCallback(async (page: number) => {
    const result = await getAdminReports(filter, page);
    return { items: result.reports, hasMore: result.hasMore };
  }, [filter]);
  const list = useAdminPagedList(`reports:${filter}`, loadPage);

  const resolve = async (report: AdminReportEntry, status: 'revisado' | 'arquivado') => {
    if (busyRef.current.has(report.id)) return;
    busyRef.current.add(report.id);
    setBusyIds(new Set(busyRef.current));
    try {
      const result = await resolveAdminReport(report.id, status);
      if (filter === 'todos' || filter === status) list.updateItem(result.report);
      else list.removeItem(report.id);
      list.invalidate((cacheKey) => cacheKey.startsWith('reports:'));
      if (report.status === 'pendente') onPendingDelta(-1);
      showGameToast(status === 'revisado' ? 'Denúncia marcada como revisada.' : 'Denúncia arquivada.', { variant: 'success' });
    } catch (error) {
      showGameToast(getErrorMessage(error, 'Não foi possível atualizar a denúncia.'), { variant: 'error' });
    } finally {
      busyRef.current.delete(report.id);
      setBusyIds(new Set(busyRef.current));
    }
  };

  return (
    <section className="admin-tab-content" aria-label="Moderação">
      <AdminFilterSearch value={query} onChange={setQuery} placeholder="Buscar nome, e-mail, tag ou motivo" label="Buscar denúncias" />
      <div className="admin-filter-row" aria-label="Filtrar denúncias">
        {FILTERS.map((option) => <button type="button" key={option.id} aria-pressed={filter === option.id} className={filter === option.id ? 'is-selected' : ''} onClick={() => setFilter(option.id)}>{option.label}</button>)}
      </div>
      {list.refreshing ? <p className="admin-stale-note" role="status">Atualizando denúncias…</p> : null}
      {list.error && list.items.length === 0 ? <AdminSectionError message={list.error} onRetry={list.reload} /> : null}
      {list.error && list.items.length > 0 ? <p className="admin-stale-note" role="status">A lista anterior foi mantida. <button type="button" onClick={list.reload}>Tentar novamente</button></p> : null}
      {list.loading && list.items.length === 0 ? <AdminListSkeleton /> : null}
      {!list.loading && !list.error && list.items.length === 0 ? <p className="admin-empty-state"><Flag size={20} aria-hidden />Nenhuma denúncia {filter === 'pendente' ? 'pendente' : 'neste filtro'}.</p> : null}

      <div className="admin-card-list" aria-busy={list.loading || list.refreshing || list.loadingMore}>
        {list.items
          .filter((report) => adminMatches(query, report.reported_nome, report.reporter_nome, report.descricao, REPORT_MOTIVO_LABELS[report.motivo], report.reported_user?.email, report.reported_user?.tag))
          .map((report) => {
          const target = report.reported_user;
          const canModerate = Boolean(target && target.role !== 'admin' && target.id !== user?.id);
          return (
            <article className="admin-report-card" key={report.id}>
              <div className="admin-inbox-card__top">
                <div className="min-w-0">
                  <strong>{report.reported_nome}</strong>
                  <span className="admin-inbox-card__date">{new Date(report.criado_em).toLocaleString('pt-BR')}</span>
                </div>
                <span className={`admin-status-badge admin-status-badge--${report.status}`}>{report.status === 'pendente' ? 'Pendente' : report.status === 'revisado' ? 'Revisada' : 'Arquivada'}</span>
              </div>
              <p className="admin-report-card__reason">{REPORT_MOTIVO_LABELS[report.motivo]}</p>
              <p className="admin-report-card__reporter">Denunciado por <strong>{report.reporter_nome}</strong></p>
              {report.descricao ? <p className="admin-inbox-card__text">{report.descricao}</p> : <p className="admin-caption">Sem descrição adicional.</p>}
              {target ? (
                <div className="admin-reported-user">
                  <span><strong>Conta denunciada</strong><small>{target.email} · #{target.tag ?? 'sem tag'} · {target.role}</small></span>
                  {canModerate ? <button type="button" onClick={() => setModerating(target)}><ShieldCheck size={15} aria-hidden /> Abrir moderação</button> : <small>Conta sem ação de moderação disponível nesta tela.</small>}
                </div>
              ) : <p className="admin-caption">A conta denunciada não está disponível.</p>}
              {report.revisado_em ? <p className="admin-caption">Revisada em {new Date(report.revisado_em).toLocaleString('pt-BR')}{report.revisado_por ? ` · responsável ${report.revisado_por_nome ?? 'admin'}` : ''}</p> : null}
              {report.status === 'pendente' ? (
                <div className="admin-card-actions">
                  <button type="button" disabled={busyIds.has(report.id)} aria-busy={busyIds.has(report.id)} onClick={() => void resolve(report, 'arquivado')}><Archive size={14} aria-hidden /> Arquivar</button>
                  <button type="button" disabled={busyIds.has(report.id)} aria-busy={busyIds.has(report.id)} onClick={() => void resolve(report, 'revisado')}><Check size={14} aria-hidden /> Marcar revisada</button>
                </div>
              ) : null}
            </article>
          );
        })}
      </div>
      {list.hasMore ? <GameButton variant="secondary" className="admin-load-more" disabled={list.loadingMore} aria-busy={list.loadingMore} onClick={() => void list.loadMore()}>{list.loadingMore ? 'Carregando…' : 'Carregar mais denúncias'}</GameButton> : null}
      {moderating ? <ModerationModal open userId={moderating.id} userName={moderating.nome} banimento={moderating.banimento} onClose={() => setModerating(null)} onChanged={() => { setModerating(null); list.reload(); }} /> : null}
    </section>
  );
}
