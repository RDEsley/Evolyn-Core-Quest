import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bell,
  Inbox,
  Dumbbell,
  Flame,
  Medal,
  Snowflake,
  TimerReset,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { BrotoLoader } from '@/components/ui/BrotoLoader';
import { showGameToast } from '@/lib/game-toast';
import { useMidnightSecondsLeft } from '@/context/MidnightRefreshContext';
import { getErrorMessage } from '@/lib/api-errors';
import { useApp } from '@/hooks/useApp';
import {
  buildLocalNotices,
  dismissLocalNotice,
  isLocalNotice,
  markLocalNoticesSeen,
} from '@/lib/local-notifications';
import {
  clearAllNotifications,
  dismissNotification,
  getNotifications,
  markAllNotificationsRead,
  type AppNotification,
} from '@/lib/api/notifications';
import { GameLeafIcon } from '@/components/ui/CurrencyIcon';

function iconForTipo(tipo: string) {
  if (tipo === 'ranking_podio') return <Medal size={16} aria-hidden />;
  if (tipo === 'ranking_premio') return <GameLeafIcon size={17} aria-hidden />;
  if (tipo === 'streak_frozen' || tipo === 'frozen_baixo')
    return <Snowflake size={16} aria-hidden />;
  if (tipo === 'streak_reset') return <TimerReset size={16} aria-hidden />;
  if (tipo === 'streak_recovery_available') return <Flame size={16} aria-hidden />;
  if (tipo === 'lembrete_treino') return <Dumbbell size={16} aria-hidden />;
  if (tipo === 'novo_seguidor') return <UserPlus size={16} aria-hidden />;
  return <Bell size={16} aria-hidden />;
}

function formatWhen(iso: string): string {
  const date = new Date(iso);
  const diffMs = Date.now() - date.getTime();
  const diffH = Math.floor(diffMs / 3_600_000);
  if (diffH < 1) return 'agora há pouco';
  if (diffH < 24) return `há ${diffH}h`;
  const diffD = Math.floor(diffH / 24);
  if (diffD < 7) return `há ${diffD}d`;
  return date.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' });
}

const INBOX_SYNC_EVENT = 'evolyn:notifications-inbox-sync';

type InboxSyncDetail = { items?: AppNotification[]; unread: number };

function broadcastInboxState(detail: InboxSyncDetail) {
  window.dispatchEvent(new CustomEvent<InboxSyncDetail>(INBOX_SYNC_EVENT, { detail }));
}

function useNotificationsInbox() {
  const { stats, user } = useApp();
  const secondsLeft = useMidnightSecondsLeft();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<AppNotification[]>([]);
  const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [localDismissTick, setLocalDismissTick] = useState(0);

  const trainingDays = user?.ab_training_profile_v2?.training_days;
  const localNotices = useMemo(
    () => buildLocalNotices(stats, { trainingDays }),
    // `secondsLeft` vira o dia; `localDismissTick` relê o que foi dispensado.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [trainingDays, localDismissTick, secondsLeft, stats],
  );
  const allItems = useMemo(() => [...localNotices, ...items], [localNotices, items]);
  const urgentLocalCount = localNotices.filter((notice) => notice.lida_em === null).length;
  const badgeCount = unread + urgentLocalCount;

  const handleDismiss = async (id: string) => {
    if (isLocalNotice(id)) {
      dismissLocalNotice(id);
      setLocalDismissTick((tick) => tick + 1);
      broadcastInboxState({ unread });
      return;
    }
    const previous = items;
    const dismissedWasUnread = !items.find((item) => item.id === id)?.lida_em;
    const nextUnread = Math.max(0, unread - (dismissedWasUnread ? 1 : 0));
    const nextItems = items.filter((item) => item.id !== id);
    setItems(nextItems);
    setUnread(nextUnread);
    broadcastInboxState({ items: nextItems, unread: nextUnread });
    setBusyId(id);
    try {
      await dismissNotification(id);
    } catch (err) {
      setItems(previous);
      setUnread(unread);
      broadcastInboxState({ items: previous, unread });
      showGameToast(getErrorMessage(err, 'Não foi possível remover.'), { variant: 'error' });
    } finally {
      setBusyId(null);
    }
  };

  const handleClearAll = async () => {
    const previousItems = items;
    const previousUnread = unread;
    setBusyId('all');
    setItems([]);
    setUnread(0);
    broadcastInboxState({ items: [], unread: 0 });
    try {
      for (const notice of localNotices) dismissLocalNotice(notice.id);
      setLocalDismissTick((tick) => tick + 1);
      await clearAllNotifications();
    } catch (err) {
      setItems(previousItems);
      setUnread(previousUnread);
      broadcastInboxState({ items: previousItems, unread: previousUnread });
      showGameToast(getErrorMessage(err, 'Não foi possível limpar.'), { variant: 'error' });
    } finally {
      setBusyId(null);
    }
  };

  const refresh = useCallback(async () => {
    try {
      const data = await getNotifications();
      const nextItems = data.items.filter((item) => item.tipo !== 'streak_frozen');
      const nextUnread = nextItems.filter((item) => !item.lida_em).length;
      setItems(nextItems);
      setUnread(nextUnread);
      broadcastInboxState({ items: nextItems, unread: nextUnread });
    } catch {
      /* silencioso */
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    const sync = (event: Event) => {
      const detail = (event as CustomEvent<InboxSyncDetail>).detail;
      setUnread(detail.unread);
      if (detail.items) setItems(detail.items);
      setLocalDismissTick((tick) => tick + 1);
    };
    window.addEventListener(INBOX_SYNC_EVENT, sync);
    return () => window.removeEventListener(INBOX_SYNC_EVENT, sync);
  }, []);

  const handleOpen = async () => {
    setOpen(true);
    setLoading(true);
    markLocalNoticesSeen(localNotices.map((notice) => notice.id));
    setLocalDismissTick((tick) => tick + 1);
    broadcastInboxState({ unread });
    try {
      const data = await getNotifications();
      const nextItems = data.items.filter((item) => item.tipo !== 'streak_frozen');
      const serverUnread = nextItems.filter((item) => !item.lida_em).length;
      setItems(nextItems);
      setUnread(serverUnread);
      broadcastInboxState({ items: nextItems, unread: serverUnread });
      if (data.unread_count > 0) {
        await markAllNotificationsRead();
        const readAt = new Date().toISOString();
        setItems((previous) =>
          previous.map((item) => (item.lida_em ? item : { ...item, lida_em: readAt })),
        );
        setUnread(0);
        broadcastInboxState({
          unread: 0,
          items: nextItems.map((item) => (item.lida_em ? item : { ...item, lida_em: readAt })),
        });
      } else {
        broadcastInboxState({ unread: 0, items: nextItems });
      }
    } catch (err) {
      showGameToast(getErrorMessage(err, 'Não foi possível carregar as notificações.'), {
        variant: 'error',
      });
    } finally {
      setLoading(false);
    }
  };

  return {
    open,
    setOpen,
    allItems,
    badgeCount,
    loading,
    busyId,
    handleDismiss,
    handleClearAll,
    handleOpen,
    refresh,
  };
}

function NotificationsInboxModal({
  open,
  onClose,
  allItems,
  loading,
  busyId,
  onClearAll,
  onDismiss,
}: {
  open: boolean;
  onClose: () => void;
  allItems: AppNotification[];
  loading: boolean;
  busyId: string | null;
  onClearAll: () => void;
  onDismiss: (id: string) => void;
}) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      variant="wide"
      panelClassName="notifications-sheet"
      labelledBy="notifications-title"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 id="notifications-title" className="text-base font-extrabold text-stone-800">
          Notificações
        </h2>
        <div className="notifications-sheet__actions">
          {allItems.length > 0 && (
            <button
              type="button"
              className="notifications-clear"
              disabled={busyId === 'all'}
              onClick={onClearAll}
            >
              <Trash2 size={13} aria-hidden />
              Limpar tudo
            </button>
          )}
          <button
            type="button"
            className="notifications-sheet__close"
            onClick={onClose}
            aria-label="Fechar notificações"
          >
            <X size={18} aria-hidden />
          </button>
        </div>
      </div>
      <div className="notifications-inbox" aria-live="polite">
        {loading ? (
          <BrotoLoader label="Buscando avisos" size={72} />
        ) : allItems.length === 0 ? (
          <div className="notifications-empty">
            <Inbox size={24} aria-hidden />
            <p>Tudo em dia.</p>
            <small>Os avisos do Evolyn aparecem aqui.</small>
          </div>
        ) : (
          <ul className="mt-3 flex max-h-[60vh] flex-col gap-2 overflow-y-auto">
            {allItems.map((item) => (
              <li
                key={item.id}
                className={`notifications-item${item.lida_em ? '' : ' notifications-item--unread'}`}
              >
                <span className="notifications-item__icon">{iconForTipo(item.tipo)}</span>
                <div className="min-w-0 flex-1">
                  <p className="notifications-item__title">{item.titulo}</p>
                  {item.corpo && <p className="notifications-item__body">{item.corpo}</p>}
                  <p className="notifications-item__when">{formatWhen(item.criada_em)}</p>
                </div>
                <button
                  type="button"
                  className="notifications-item__dismiss"
                  aria-label="Remover notificação"
                  title="Remover"
                  disabled={busyId === item.id}
                  onClick={() => onDismiss(item.id)}
                >
                  <X size={14} aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Modal>
  );
}

/** Ícone de inbox (Perfil) — badge de não lidas + painel. */
export function NotificationsBell({ className }: { className?: string } = {}) {
  const inbox = useNotificationsInbox();

  return (
    <>
      <button
        type="button"
        className={className ? `notifications-bell ${className}` : 'notifications-bell'}
        onClick={() => void inbox.handleOpen()}
        aria-label={
          inbox.badgeCount > 0
            ? `Notificações — ${inbox.badgeCount} não lidas`
            : 'Notificações'
        }
      >
        <Inbox size={20} strokeWidth={2.2} aria-hidden />
        {inbox.badgeCount > 0 && (
          <span className="notifications-bell__badge tabular-nums" aria-hidden>
            {inbox.badgeCount > 99 ? '99+' : inbox.badgeCount}
          </span>
        )}
      </button>

      <NotificationsInboxModal
        open={inbox.open}
        onClose={() => inbox.setOpen(false)}
        allItems={inbox.allItems}
        loading={inbox.loading}
        busyId={inbox.busyId}
        onClearAll={() => void inbox.handleClearAll()}
        onDismiss={(id) => void inbox.handleDismiss(id)}
      />
    </>
  );
}

/** Soft card contextual na Home — só quando há novidades. */
export function HomeInboxNudge() {
  const inbox = useNotificationsInbox();

  const label =
    inbox.badgeCount === 1
      ? 'Você tem 1 novidade'
      : `Você tem ${inbox.badgeCount > 99 ? '99+' : inbox.badgeCount} novidades`;

  return (
    <>
      {inbox.badgeCount > 0 && (
        <button
          type="button"
          className="home-inbox-nudge"
          onClick={() => void inbox.handleOpen()}
          aria-haspopup="dialog"
        >
          <Inbox size={16} aria-hidden />
          <span>{label}</span>
        </button>
      )}
      <NotificationsInboxModal
        open={inbox.open}
        onClose={() => inbox.setOpen(false)}
        allItems={inbox.allItems}
        loading={inbox.loading}
        busyId={inbox.busyId}
        onClearAll={() => void inbox.handleClearAll()}
        onDismiss={(id) => void inbox.handleDismiss(id)}
      />
    </>
  );
}
