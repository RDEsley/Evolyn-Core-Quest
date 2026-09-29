import { useCallback, useEffect, useState } from 'react';
import { Ban, Eye, Pencil, Search, ShieldCheck, Trash2, UserRound } from 'lucide-react';
import { AdminDeleteUserModal } from '@/components/admin/AdminDeleteUserModal';
import { ModerationModal } from '@/components/admin/ModerationModal';
import { GameButton } from '@/components/ui/GameButton';
import { Modal } from '@/components/ui/Modal';
import { getErrorMessage } from '@/lib/api-errors';
import { showGameToast } from '@/lib/game-toast';
import { getAdminUsers, patchAdminUser, type AdminUserEntry } from '@/lib/api/admin';
import { useAuth } from '@/hooks/useAuth';
import { isBanimentoAtivo, NOME_MAX_LENGTH, type UserRole } from '@/types';
import { xpLevelFromTotal } from '@shared/types/xp-level';
import { AdminListSkeleton, AdminSectionError } from './AdminCommon';
import { useAdminPagedList } from './useAdminPagedList';

const ROLE_LABELS: Record<UserRole, string> = {
  user: 'Jogador',
  moderador: 'Moderador',
  admin: 'Admin',
};

export function AdminUsersTab() {
  const { user } = useAuth();
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [inspecting, setInspecting] = useState<AdminUserEntry | null>(null);
  const [editing, setEditing] = useState<AdminUserEntry | null>(null);
  const [moderating, setModerating] = useState<AdminUserEntry | null>(null);
  const [deleting, setDeleting] = useState<AdminUserEntry | null>(null);

  useEffect(() => {
    const timeout = window.setTimeout(() => setDebouncedQuery(query.trim()), 300);
    return () => window.clearTimeout(timeout);
  }, [query]);

  const loadPage = useCallback(async (page: number) => {
    const result = await getAdminUsers(debouncedQuery, page);
    return { items: result.users, hasMore: result.hasMore };
  }, [debouncedQuery]);
  const list = useAdminPagedList(`users:${debouncedQuery.toLowerCase()}`, loadPage);
  const isDebouncing = query.trim() !== debouncedQuery;

  const applyEntry = (entry: AdminUserEntry) => {
    list.updateItem(entry);
    list.invalidate((cacheKey) => cacheKey.startsWith('users:'));
    setInspecting(entry);
  };

  const canModerate = (entry: AdminUserEntry) => entry.id !== user?.id && entry.role !== 'admin';
  const canDelete = (entry: AdminUserEntry) => entry.id !== user?.id && entry.role !== 'admin';

  return (
    <section className="admin-tab-content" aria-label="Usuários">
      <label className="admin-search">
        <Search size={17} aria-hidden />
        <span className="sr-only">Buscar por nome, e-mail ou tag</span>
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Buscar nome, e-mail ou tag"
          autoComplete="off"
          aria-controls="admin-users-list"
        />
        {isDebouncing ? <span className="admin-search__busy" role="status">Aguardando…</span> : null}
      </label>

      {list.refreshing ? <p className="admin-stale-note" role="status">Atualizando resultados…</p> : null}
      {list.error && list.items.length === 0 ? (
        <AdminSectionError message={list.error} onRetry={list.reload} />
      ) : null}
      {list.error && list.items.length > 0 ? <p className="admin-stale-note" role="status">A atualização falhou. Os resultados anteriores continuam visíveis. <button type="button" onClick={list.reload}>Tentar novamente</button></p> : null}
      {list.loading && list.items.length === 0 ? <AdminListSkeleton /> : null}
      {!list.loading && !list.error && list.items.length === 0 ? (
        <p className="admin-empty-state">{debouncedQuery ? 'Nenhum usuário encontrado.' : 'Nenhuma conta para mostrar.'}</p>
      ) : null}

      <div id="admin-users-list" className="admin-user-list" aria-busy={list.loading || list.refreshing || list.loadingMore}>
        {list.items.map((entry) => {
          const banned = isBanimentoAtivo(entry.banimento);
          return (
            <article className="admin-user-row" key={entry.id}>
              <button
                type="button"
                className="admin-user-row__summary"
                aria-label={`Ver detalhes de ${entry.nome}`}
                onClick={() => setInspecting(entry)}
              >
                <span className="admin-user-row__avatar" aria-hidden><UserRound size={18} /></span>
                <span className="admin-user-row__identity">
                  <strong>{entry.nome}{entry.tag ? <small> #{entry.tag}</small> : null}</strong>
                  <span>{entry.email}</span>
                  <span className="admin-user-row__badges">
                    <i className={`admin-role-badge admin-role-badge--${entry.role}`}>{ROLE_LABELS[entry.role]}</i>
                    {entry.is_guest ? <i className="admin-role-badge">Convidado</i> : null}
                    {banned ? <i className="admin-role-badge admin-role-badge--banned">{entry.banimento?.tipo === 'ban' ? 'Banido' : 'Suspenso'}</i> : null}
                  </span>
                </span>
                <span className="admin-user-row__stats">Nv. {xpLevelFromTotal(entry.nivel_xp)} · {entry.streak_atual} dias</span>
              </button>
              <div className="admin-user-row__actions">
                <button type="button" aria-label={`Detalhes de ${entry.nome}`} title="Detalhes" onClick={() => setInspecting(entry)}><Eye size={16} aria-hidden /></button>
                <button type="button" aria-label={`Editar ${entry.nome}`} title="Editar conta" onClick={() => setEditing(entry)}><Pencil size={16} aria-hidden /></button>
                {canModerate(entry) ? <button type="button" aria-label={`Moderar ${entry.nome}`} title="Moderação" onClick={() => setModerating(entry)}>{banned ? <ShieldCheck size={16} aria-hidden /> : <Ban size={16} aria-hidden />}</button> : null}
                {canDelete(entry) ? <button type="button" className="is-danger" aria-label={`Apagar conta de ${entry.nome}`} title="Apagar conta" onClick={() => setDeleting(entry)}><Trash2 size={16} aria-hidden /></button> : null}
              </div>
            </article>
          );
        })}
      </div>

      {list.hasMore ? (
        <GameButton variant="secondary" className="admin-load-more" disabled={list.loadingMore} aria-busy={list.loadingMore} onClick={() => void list.loadMore()}>
          {list.loadingMore ? 'Carregando…' : 'Carregar mais usuários'}
        </GameButton>
      ) : null}

      {inspecting ? (
        <AdminUserInspector
          entry={inspecting}
          isSelf={inspecting.id === user?.id}
          onClose={() => setInspecting(null)}
          onEdit={() => { setEditing(inspecting); setInspecting(null); }}
          onModerate={() => { setModerating(inspecting); setInspecting(null); }}
          onDelete={() => { setDeleting(inspecting); setInspecting(null); }}
          canModerate={canModerate(inspecting)}
          canDelete={canDelete(inspecting)}
        />
      ) : null}
      {editing ? (
        <AdminEditModal
          entry={editing}
          isSelf={editing.id === user?.id}
          onClose={() => setEditing(null)}
          onSaved={(entry) => { applyEntry(entry); setEditing(null); }}
        />
      ) : null}
      {moderating ? (
        <ModerationModal
          open
          userId={moderating.id}
          userName={moderating.nome}
          banimento={moderating.banimento}
          onClose={() => setModerating(null)}
          onChanged={(banimento) => {
            const updated = { ...moderating, banimento };
            list.updateItem(updated);
            list.invalidate((cacheKey) => cacheKey.startsWith('users:'));
            setModerating(null);
          }}
        />
      ) : null}
      {deleting ? (
        <AdminDeleteUserModal
          open
          userId={deleting.id}
          userName={deleting.nome}
          onClose={() => setDeleting(null)}
          onDeleted={() => { list.removeItem(deleting.id); list.invalidate((cacheKey) => cacheKey.startsWith('users:')); setDeleting(null); }}
        />
      ) : null}
    </section>
  );
}

function AdminUserInspector({
  entry,
  isSelf,
  canModerate,
  canDelete,
  onClose,
  onEdit,
  onModerate,
  onDelete,
}: {
  entry: AdminUserEntry;
  isSelf: boolean;
  canModerate: boolean;
  canDelete: boolean;
  onClose: () => void;
  onEdit: () => void;
  onModerate: () => void;
  onDelete: () => void;
}) {
  const activeBan = isBanimentoAtivo(entry.banimento);
  return (
    <Modal open onClose={onClose} labelledBy="admin-user-inspector-title" panelClassName="admin-inspector-panel">
      <header className="admin-inspector-heading">
        <div><span>Conta</span><h2 id="admin-user-inspector-title">{entry.nome}</h2></div>
        <span className={`admin-role-badge admin-role-badge--${entry.role}`}>{ROLE_LABELS[entry.role]}</span>
      </header>
      <dl className="admin-inspector-grid">
        <div><dt>E-mail</dt><dd className="break-all">{entry.email}</dd></div>
        <div><dt>Tag</dt><dd>{entry.tag ? `#${entry.tag}` : 'Sem tag'}</dd></div>
        <div><dt>Conta</dt><dd>{entry.is_guest ? 'Convidado' : 'Conta registrada'}</dd></div>
        <div><dt>Nível</dt><dd>{xpLevelFromTotal(entry.nivel_xp)}</dd></div>
        <div><dt>XP acumulado</dt><dd>{entry.nivel_xp.toLocaleString('pt-BR')}</dd></div>
        <div><dt>Streak atual</dt><dd>{entry.streak_atual} dias</dd></div>
        <div><dt>Folhas</dt><dd>{entry.coins.toLocaleString('pt-BR')}</dd></div>
        <div><dt>Folhas douradas</dt><dd>{entry.gems.toLocaleString('pt-BR')}</dd></div>
        {entry.created_at ? <div><dt>Conta criada</dt><dd>{new Date(entry.created_at).toLocaleDateString('pt-BR')}</dd></div> : null}
      </dl>
      <div className={`admin-inspector-ban ${activeBan ? 'is-active' : ''}`}>
        <strong>{activeBan ? (entry.banimento?.tipo === 'ban' ? 'Banimento ativo' : 'Suspensão ativa') : entry.banimento ? 'Punição expirada' : 'Sem punições registradas'}</strong>
        {entry.banimento ? <p>{entry.banimento.motivo} · aplicada por {entry.banimento.aplicado_por}{entry.banimento.ate ? ` · até ${new Date(entry.banimento.ate).toLocaleDateString('pt-BR')}` : ''}</p> : null}
      </div>
      <div className="admin-inspector-actions">
        <GameButton variant="secondary" className="!w-auto flex-1" onClick={onEdit}><Pencil size={15} aria-hidden /> Editar conta</GameButton>
        {canModerate ? <GameButton variant="secondary" className="!w-auto flex-1" onClick={onModerate}><ShieldCheck size={15} aria-hidden /> Moderação</GameButton> : null}
      </div>
      {canDelete ? (
        <div className="admin-danger-zone">
          <div><strong>Ação permanente</strong><p>Apagar esta conta e os dados associados.</p></div>
          <GameButton variant="danger" className="!w-auto" onClick={onDelete}><Trash2 size={15} aria-hidden /> Apagar</GameButton>
        </div>
      ) : isSelf ? <p className="admin-caption">Sua própria conta não pode ser banida ou apagada por esta tela.</p> : null}
    </Modal>
  );
}

function AdminEditModal({
  entry,
  isSelf,
  onClose,
  onSaved,
}: {
  entry: AdminUserEntry;
  isSelf: boolean;
  onClose: () => void;
  onSaved: (entry: AdminUserEntry) => void;
}) {
  const [nome, setNome] = useState(entry.nome);
  const [senha, setSenha] = useState('');
  const [coins, setCoins] = useState(String(entry.coins));
  const [gems, setGems] = useState(String(entry.gems));
  const [role, setRole] = useState<UserRole>(entry.role);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    if (busy) return;
    const coinsValue = Number(coins);
    const gemsValue = Number(gems);
    if (
      !Number.isSafeInteger(coinsValue) || coinsValue < 0 || coinsValue > 1_000_000_000 ||
      !Number.isSafeInteger(gemsValue) || gemsValue < 0 || gemsValue > 1_000_000_000
    ) {
      setError('Folhas e Folhas douradas precisam ser inteiros entre 0 e 1.000.000.000.');
      return;
    }
    if (senha && (senha.length < 8 || senha.length > 128)) {
      setError('A nova senha deve ter de 8 a 128 caracteres.');
      return;
    }
    const patch = {
      ...(nome.trim() !== entry.nome ? { nome: nome.trim() } : {}),
      ...(senha ? { senha } : {}),
      ...(coinsValue !== entry.coins ? { coins: coinsValue } : {}),
      ...(gemsValue !== entry.gems ? { gems: gemsValue } : {}),
      ...(!isSelf && role !== entry.role ? { role } : {}),
    };
    if (Object.keys(patch).length === 0) {
      setError('Nenhuma alteração foi feita.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const response = await patchAdminUser(entry.id, patch);
      onSaved(response.user);
      showGameToast('Conta atualizada.', { variant: 'success' });
    } catch (err) {
      setError(getErrorMessage(err, 'Não foi possível salvar.'));
    } finally {
      setBusy(false);
    }
  };

  const fieldClass = 'mt-1 w-full rounded-xl border-2 border-stone-200 bg-white px-3 py-2.5 text-sm font-medium outline-none focus:border-emerald-500';
  return (
    <Modal open onClose={onClose} labelledBy="admin-edit-title">
      <h2 id="admin-edit-title" className="text-base font-extrabold text-stone-800">Editar {entry.nome}</h2>
      <div className="mt-3 flex max-h-[65vh] flex-col gap-3 overflow-y-auto pr-1">
        <label className="block text-sm font-semibold">Nome<input value={nome} onChange={(event) => setNome(event.target.value)} maxLength={NOME_MAX_LENGTH} className={fieldClass} /></label>
        <label className="block text-sm font-semibold">Nova senha (opcional, 8–128 caracteres)<input type="password" value={senha} onChange={(event) => setSenha(event.target.value)} autoComplete="new-password" placeholder="Deixe vazio para manter" className={fieldClass} /></label>
        <div className="grid grid-cols-1 gap-3 min-[380px]:grid-cols-2">
          <label className="block text-sm font-semibold">Folhas<input type="number" min={0} max={1_000_000_000} step={1} value={coins} onChange={(event) => setCoins(event.target.value)} className={fieldClass} /></label>
          <label className="block text-sm font-semibold">Folhas douradas<input type="number" min={0} max={1_000_000_000} step={1} value={gems} onChange={(event) => setGems(event.target.value)} className={fieldClass} /></label>
        </div>
        <fieldset>
          <legend className="text-sm font-semibold">Papel</legend>
          <div className="mt-1 grid grid-cols-1 gap-2 min-[380px]:grid-cols-3">
            {(['user', 'moderador', 'admin'] as UserRole[]).map((option) => (
              <button key={option} type="button" disabled={isSelf || busy} aria-pressed={role === option} onClick={() => setRole(option)} className={`min-h-11 rounded-xl border-2 px-2 text-xs font-bold disabled:cursor-not-allowed disabled:opacity-55 ${role === option ? 'border-emerald-500 bg-emerald-50 text-emerald-900' : 'border-stone-200 bg-white text-stone-700'}`}>
                {ROLE_LABELS[option]}
              </button>
            ))}
          </div>
          {isSelf ? <p className="admin-caption mt-1">Seu papel administrativo não pode ser alterado nesta tela.</p> : null}
        </fieldset>
      </div>
      {error ? <p className="admin-form-error" role="alert">{error}</p> : null}
      <div className="mt-4 flex gap-2">
        <GameButton variant="secondary" className="!w-auto flex-1" disabled={busy} onClick={onClose}>Cancelar</GameButton>
        <GameButton className="!w-auto flex-1" disabled={busy} aria-busy={busy} onClick={() => void save()}>{busy ? 'Salvando…' : 'Salvar'}</GameButton>
      </div>
    </Modal>
  );
}
