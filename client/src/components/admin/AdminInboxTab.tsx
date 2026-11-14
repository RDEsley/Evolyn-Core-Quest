import { useCallback, useEffect, useRef, useState } from 'react';
import { Bug, Check, Clock3, Inbox, Lightbulb, MessageSquareText } from 'lucide-react';
import { GameButton } from '@/components/ui/GameButton';
import { getErrorMessage } from '@/lib/api-errors';
import { showGameToast } from '@/lib/game-toast';
import { getAdminSupport, patchAdminSupport, type SupportKind, type SupportMessageEntry, type SupportStatus } from '@/lib/api/admin';
import { AdminFilterSearch, AdminListSkeleton, AdminSectionError, adminMatches } from './AdminCommon';
import { useAdminPagedList } from './useAdminPagedList';

const STATUS_FILTERS: Array<{ id: SupportStatus | 'all'; label: string }> = [
  { id: 'pending', label: 'Pendentes' },
  { id: 'in_progress', label: 'Em andamento' },
  { id: 'resolved', label: 'Resolvidos' },
  { id: 'archived', label: 'Arquivados' },
  { id: 'all', label: 'Todos' },
];
const KIND_FILTERS: Array<{ id: SupportKind | 'all'; label: string }> = [
  { id: 'all', label: 'Tudo' },
  { id: 'bug', label: 'Bugs' },
  { id: 'suggestion', label: 'Sugestões' },
  { id: 'feedback', label: 'Feedback' },
];
const STATUS_LABEL: Record<SupportStatus, string> = {
  pending: 'Pendente', in_progress: 'Em andamento', resolved: 'Resolvido', archived: 'Arquivado',
};
const KIND_LABEL: Record<SupportKind, string> = {
  bug: 'Bug', suggestion: 'Sugestão', feedback: 'Feedback',
};

export function AdminInboxTab({ onPendingDelta }: { onPendingDelta: (delta: number) => void }) {
  const [status, setStatus] = useState<SupportStatus | 'all'>('pending');
  const [kind, setKind] = useState<SupportKind | 'all'>('all');
  const [busyIds, setBusyIds] = useState<Set<string>>(() => new Set());
  const [query, setQuery] = useState('');
  const busyRef = useRef(new Set<string>());
  const loadPage = useCallback(async (page: number) => {
    const result = await getAdminSupport({ status, kind, page });
    return { items: result.messages, hasMore: result.hasMore };
  }, [status, kind]);
  const list = useAdminPagedList(`support:${status}:${kind}`, loadPage);
  const [previousItems, setPreviousItems] = useState<SupportMessageEntry[]>([]);

  useEffect(() => {
    if (!list.loading && !list.refreshing) setPreviousItems(list.items);
  }, [list.items, list.loading, list.refreshing]);

  const updateStatus = async (message: SupportMessageEntry, nextStatus: SupportStatus) => {
    if (busyRef.current.has(message.id)) return;
    busyRef.current.add(message.id);
    setBusyIds(new Set(busyRef.current));
    try {
      const response = await patchAdminSupport(message.id, nextStatus);
      const updated = { ...message, ...response.message, nome: message.nome };
      const matchesStatus = status === 'all' || updated.status === status;
      const matchesKind = kind === 'all' || updated.kind === kind;
      if (matchesStatus && matchesKind) list.updateItem(updated);
      else list.removeItem(message.id);
      list.invalidate((cacheKey) => cacheKey.startsWith('support:'));
      if ((message.status === 'pending') !== (updated.status === 'pending')) {
        onPendingDelta(updated.status === 'pending' ? 1 : -1);
      }
      showGameToast(`Mensagem marcada como ${STATUS_LABEL[nextStatus].toLowerCase()}.`, { variant: 'success' });
    } catch (error) {
      showGameToast(getErrorMessage(error, 'Não foi possível atualizar a mensagem.'), { variant: 'error' });
    } finally {
      busyRef.current.delete(message.id);
      setBusyIds(new Set(busyRef.current));
    }
  };

  const loadedItems = list.loading && list.items.length === 0 ? previousItems : list.items;
  const displayedItems = loadedItems.filter((message) => adminMatches(query, message.nome, message.texto, KIND_LABEL[message.kind]));
  const noDataError = Boolean(list.error && list.items.length === 0 && previousItems.length === 0);

  return (
    <section className="admin-tab-content" aria-label="Inbox">
      <AdminFilterSearch value={query} onChange={setQuery} placeholder="Buscar nome ou mensagem" label="Buscar na Inbox" />
      <div className="admin-filter-block">
        <div className="admin-filter-row" aria-label="Filtrar status">
          {STATUS_FILTERS.map((filter) => (
            <button type="button" key={filter.id} aria-pressed={status === filter.id} className={status === filter.id ? 'is-selected' : ''} onClick={() => setStatus(filter.id)}>{filter.label}</button>
          ))}
        </div>
        <div className="admin-filter-row admin-filter-row--compact" aria-label="Filtrar tipo de mensagem">
          {KIND_FILTERS.map((filter) => (
            <button type="button" key={filter.id} aria-pressed={kind === filter.id} className={kind === filter.id ? 'is-selected' : ''} onClick={() => setKind(filter.id)}>{filter.label}</button>
          ))}
        </div>
      </div>

      {list.loading && !displayedItems.length ? <AdminListSkeleton /> : null}
      {noDataError ? <AdminSectionError message={list.error ?? 'Falha ao carregar a Inbox.'} onRetry={list.reload} /> : null}
      {list.error && displayedItems.length > 0 ? <p className="admin-stale-note" role="status">Não foi possível atualizar a lista. Os itens visíveis foram mantidos. <button type="button" onClick={list.reload}>Tentar novamente</button></p> : null}
      {list.refreshing ? <p className="admin-stale-note" role="status">Atualizando mensagens…</p> : null}
      {list.loading && displayedItems.length > 0 ? <p className="admin-stale-note" role="status">Carregando este filtro; as mensagens anteriores continuam visíveis.</p> : null}
      {query && loadedItems.length > 0 && displayedItems.length === 0 ? <p className="admin-empty-state">Nada encontrado para "{query}" nas mensagens carregadas.</p> : null}
      {!list.loading && !list.error && list.items.length === 0 ? (
        <p className="admin-empty-state"><Inbox size={20} aria-hidden />Nenhuma mensagem {status === 'pending' ? 'pendente' : 'neste filtro'}.</p>
      ) : null}

      <div className="admin-card-list" aria-busy={list.loading || list.refreshing || list.loadingMore}>
        {displayedItems.map((message) => (
          <article className="admin-inbox-card" key={message.id}>
            <div className="admin-inbox-card__top">
              <div className="min-w-0">
                <strong>{message.nome ?? 'Jogador'}</strong>
                <span className="admin-inbox-card__date">{new Date(message.created_at).toLocaleString('pt-BR')}</span>
              </div>
              <span className={`admin-status-badge admin-status-badge--${message.status}`}>{STATUS_LABEL[message.status]}</span>
            </div>
            <div className="admin-inbox-card__kind">
              {message.kind === 'bug' ? <Bug size={14} aria-hidden /> : message.kind === 'suggestion' ? <Lightbulb size={14} aria-hidden /> : <MessageSquareText size={14} aria-hidden />}
              {KIND_LABEL[message.kind]}
            </div>
            <p className="admin-inbox-card__text">{message.texto}</p>
            {message.kind === 'bug' ? <BugContext message={message} /> : null}
            <div className="admin-card-actions">
              {STATUS_FILTERS.filter((filter) => filter.id !== 'all' && filter.id !== message.status).map((filter) => (
                <button type="button" key={filter.id} disabled={busyIds.has(message.id)} aria-busy={busyIds.has(message.id)} onClick={() => void updateStatus(message, filter.id as SupportStatus)}>
                  {busyIds.has(message.id) ? <Clock3 size={14} aria-hidden /> : filter.id === 'resolved' ? <Check size={14} aria-hidden /> : null}
                  {filter.id === 'in_progress' ? 'Assumir' : filter.id === 'resolved' ? 'Resolver' : 'Arquivar'}
                </button>
              ))}
            </div>
          </article>
        ))}
      </div>
      {list.hasMore ? <GameButton variant="secondary" className="admin-load-more" disabled={list.loadingMore} aria-busy={list.loadingMore} onClick={() => void list.loadMore()}>{list.loadingMore ? 'Carregando…' : 'Carregar mais mensagens'}</GameButton> : null}
    </section>
  );
}

function BugContext({ message }: { message: SupportMessageEntry }) {
  const metadata = message.metadata;
  const rows = [
    metadata.route ? ['Rota', metadata.route] : null,
    metadata.release ? ['Versão', metadata.release] : null,
    metadata.build ? ['Build', metadata.build] : null,
    metadata.runtime ? ['Runtime', metadata.runtime] : null,
    metadata.platform ? ['Plataforma', metadata.platform] : null,
    metadata.viewport ? ['Viewport', `${metadata.viewport.width} × ${metadata.viewport.height}`] : null,
    typeof metadata.reduced_motion === 'boolean' ? ['Movimento reduzido', metadata.reduced_motion ? 'Ativo' : 'Desativado'] : null,
    typeof metadata.online === 'boolean' ? ['Rede', metadata.online ? 'Online' : 'Offline'] : null,
  ].filter((row): row is [string, string] => Boolean(row));
  if (!rows.length) return null;
  return (
    <details className="admin-bug-context">
      <summary><Bug size={14} aria-hidden /> Contexto técnico seguro</summary>
      <dl>{rows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
    </details>
  );
}
