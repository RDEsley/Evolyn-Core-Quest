import { lazy, Suspense, useCallback, useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { Activity, ArrowLeft, Flag, Inbox, Star, Ticket, Users } from 'lucide-react';
import { GameButton } from '@/components/ui/GameButton';
import { useAuth } from '@/hooks/useAuth';
import { getAdminOverview, type AdminOverviewResponse } from '@/lib/api/admin';
import { getErrorMessage } from '@/lib/api-errors';
import { AdminOverviewTab } from '@/components/admin/AdminOverviewTab';
import { AdminListSkeleton } from '@/components/admin/AdminCommon';
import '@/styles/admin-control-center.css';

const AdminInboxTab = lazy(() => import('@/components/admin/AdminInboxTab').then((module) => ({ default: module.AdminInboxTab })));
const AdminUsersTab = lazy(() => import('@/components/admin/AdminUsersTab').then((module) => ({ default: module.AdminUsersTab })));
const AdminModerationTab = lazy(() => import('@/components/admin/AdminModerationTab').then((module) => ({ default: module.AdminModerationTab })));
const AdminRatingsTab = lazy(() => import('@/components/admin/AdminRatingsTab').then((module) => ({ default: module.AdminRatingsTab })));
const AdminCodesTab = lazy(() => import('@/components/admin/AdminCodesTab').then((module) => ({ default: module.AdminCodesTab })));

type AdminTabId = 'overview' | 'inbox' | 'users' | 'moderation' | 'ratings' | 'codes';
const TABS: Array<{ id: AdminTabId; label: string; Icon: typeof Activity }> = [
  { id: 'overview', label: 'Visão geral', Icon: Activity },
  { id: 'inbox', label: 'Inbox', Icon: Inbox },
  { id: 'users', label: 'Usuários', Icon: Users },
  { id: 'moderation', label: 'Moderação', Icon: Flag },
  { id: 'ratings', label: 'Avaliações', Icon: Star },
  { id: 'codes', label: 'Códigos', Icon: Ticket },
];

/** Control Center administrativo; o servidor continua sendo a autoridade de acesso. */
export function AdminPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<AdminTabId>('overview');
  const [visitedTabs, setVisitedTabs] = useState<Set<AdminTabId>>(() => new Set(['overview']));
  const [overview, setOverview] = useState<AdminOverviewResponse | null>(null);
  const [overviewLoading, setOverviewLoading] = useState(false);
  const [overviewError, setOverviewError] = useState<string | null>(null);
  const tabRefs = useRef<Partial<Record<AdminTabId, HTMLButtonElement | null>>>({});
  const isAdmin = user?.role === 'admin';

  const loadOverview = useCallback(async () => {
    setOverviewLoading(true);
    setOverviewError(null);
    try {
      setOverview(await getAdminOverview());
    } catch (error) {
      setOverviewError(getErrorMessage(error, 'Não foi possível atualizar a visão geral.'));
    } finally {
      setOverviewLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isAdmin) void loadOverview();
  }, [isAdmin, loadOverview]);

  const selectTab = (tab: AdminTabId) => {
    setActiveTab(tab);
    setVisitedTabs((current) => new Set(current).add(tab));
  };

  const onTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, tab: AdminTabId) => {
    const currentIndex = TABS.findIndex((item) => item.id === tab);
    let nextIndex: number | null = null;
    if (event.key === 'ArrowRight') nextIndex = (currentIndex + 1) % TABS.length;
    if (event.key === 'ArrowLeft') nextIndex = (currentIndex - 1 + TABS.length) % TABS.length;
    if (event.key === 'Home') nextIndex = 0;
    if (event.key === 'End') nextIndex = TABS.length - 1;
    if (nextIndex === null) return;
    event.preventDefault();
    const nextTab = TABS[nextIndex].id;
    selectTab(nextTab);
    tabRefs.current[nextTab]?.focus();
  };

  const adjustOverviewCount = (key: 'pending_support' | 'pending_reports', delta: number) => {
    setOverview((current) => current
      ? { ...current, [key]: Math.max(0, current[key] + delta) }
      : current);
  };

  if (!isAdmin) {
    return (
      <div className="admin-access-blocked">
        <ShieldIcon />
        <p>Acesso restrito à administração.</p>
        <GameButton onClick={() => navigate('/perfil')}>Voltar ao perfil</GameButton>
      </div>
    );
  }

  const panel = (id: AdminTabId, content: ReactNode) => (
    <section
      key={id}
      id={`admin-panel-${id}`}
      role="tabpanel"
      tabIndex={0}
      aria-labelledby={`admin-tab-${id}`}
      hidden={activeTab !== id}
      className="admin-control-panel"
    >
      {visitedTabs.has(id) ? content : null}
    </section>
  );

  const lazyFallback = <AdminListSkeleton rows={3} />;

  return (
    <main className="ev admin-control-center">
      <header className="admin-control-header">
        <button type="button" className="game-icon-btn" aria-label="Voltar ao perfil" onClick={() => navigate('/perfil')}><ArrowLeft size={18} aria-hidden /></button>
        <div className="admin-control-header__copy">
          <span>EVOLYN · FERRAMENTAS INTERNAS</span>
          <h1>Control Center</h1>
          <p>Administração segura, suporte e diagnóstico.</p>
        </div>
        <div className="admin-control-header__state" aria-live="polite">
          <i aria-hidden />
          <span>{overview ? `${overview.pending_support + overview.pending_reports} pendências` : 'Resumo carregando'}</span>
        </div>
      </header>

      <nav className="admin-control-tabs" role="tablist" aria-label="Seções administrativas" aria-orientation="horizontal">
        {TABS.map(({ id, label, Icon }) => {
          const count = id === 'inbox' ? overview?.pending_support : id === 'moderation' ? overview?.pending_reports : undefined;
          const selected = activeTab === id;
          return (
            <button
              key={id}
              ref={(node) => { tabRefs.current[id] = node; }}
              id={`admin-tab-${id}`}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-controls={`admin-panel-${id}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => selectTab(id)}
              onKeyDown={(event) => onTabKeyDown(event, id)}
              className={selected ? 'is-active' : ''}
            >
              <Icon size={16} aria-hidden />
              <span>{label}</span>
              {count ? <b>{count > 99 ? '99+' : count}</b> : null}
            </button>
          );
        })}
      </nav>

      <div className="admin-control-panels">
        {panel('overview', <AdminOverviewTab overview={overview} loading={overviewLoading} error={overviewError} onRetry={() => void loadOverview()} />)}
        {panel('inbox', <Suspense fallback={lazyFallback}><AdminInboxTab onPendingDelta={(delta) => adjustOverviewCount('pending_support', delta)} /></Suspense>)}
        {panel('users', <Suspense fallback={lazyFallback}><AdminUsersTab /></Suspense>)}
        {panel('moderation', <Suspense fallback={lazyFallback}><AdminModerationTab onPendingDelta={(delta) => adjustOverviewCount('pending_reports', delta)} /></Suspense>)}
        {panel('ratings', <Suspense fallback={lazyFallback}><AdminRatingsTab overview={overview} /></Suspense>)}
        {panel('codes', <Suspense fallback={lazyFallback}><AdminCodesTab /></Suspense>)}
      </div>
    </main>
  );
}

function ShieldIcon() {
  return <span className="admin-access-blocked__icon" aria-hidden>!</span>;
}
