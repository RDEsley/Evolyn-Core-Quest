import { useEffect, useMemo, useState } from 'react';
import { Filter, Plus, Search } from 'lucide-react';
import {
  filterTodayTabOccurrences,
  groupDailyActivityOccurrences,
  groupOccurrences,
  occurrenceListKey,
  plannedOccurrencesForDay,
  splitBacklogByStatus,
  type ActivityListFilter,
  type ActivityOccurrence,
} from '@shared/activities';
import {
  formatActivityMetaPointsLabel,
  formatActivityXpLabel,
} from '@shared/economy/activity-xp-label';
import { getTodaySaoPaulo } from '@shared/utils/timezone';
import { showGameToast } from '@/lib/game-toast';
import { getErrorMessage } from '@/lib/api-errors';
import { actionHaptic } from '@/lib/platform/native-runtime';
import { playClick } from '@/lib/sounds';
import { ActivityQuickCard } from './ActivityQuickCard';
import { markActivitySwipeHintDone } from '@/lib/activity-swipe-hint';
import { ActivityDetailsSheet } from './ActivityDetailsSheet';
import { ActivityCreatorSheet } from './ActivityCreatorSheet';
import { QuickNote } from './QuickNote';
import { DailyActivityMetaCard } from '@/components/activities/DailyActivityMetaCard';
import type { useActivitiesData } from './useActivitiesData';
import { EvolynEmptyState } from '@/components/ui/EvolynEmptyState';
import { LayoutGroup } from 'framer-motion';
import type { XpEarnedOriginRect } from '@/lib/xp-orbs';
import {
  acquireActivityCompletionLock,
  getActivityCompletionLockOwner,
  isActivityCompletionLocked,
  releaseActivityCompletionLock,
  subscribeActivityCompletionLock,
} from '@/lib/activity-completion-lock';
import { useApp } from '@/hooks/useApp';
import { useAuth } from '@/hooks/useAuth';

const FILTERS: { id: ActivityListFilter; label: string }[] = [
  { id: 'todas', label: 'Todas' },
  { id: 'hoje', label: 'Hoje' },
  { id: 'mente', label: 'Mente' },
  { id: 'corpo', label: 'Corpo' },
  { id: 'vida', label: 'Vida' },
  { id: 'outros', label: 'Outros' },
];

export function TodayTab({
  data,
  focusActivityId = null,
  onFocusActivityHandled,
  focusDailyGift = false,
  onFocusDailyGiftHandled,
}: {
  data: ReturnType<typeof useActivitiesData>;
  focusActivityId?: string | null;
  onFocusActivityHandled?: () => void;
  focusDailyGift?: boolean;
  onFocusDailyGiftHandled?: () => void;
}) {
  const { stats } = useApp();
  const { user } = useAuth();
  const today = getTodaySaoPaulo();
  const [creatorOpen, setCreatorOpen] = useState(false);
  const [details, setDetails] = useState<ActivityOccurrence | null>(null);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<ActivityListFilter>('todas');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [hintSlotUsed, setHintSlotUsed] = useState(false);
  const [completionLocked, setCompletionLocked] = useState(isActivityCompletionLocked());
  const [lockOwnerKey, setLockOwnerKey] = useState<string | null>(getActivityCompletionLockOwner());

  useEffect(
    () =>
      subscribeActivityCompletionLock(() => {
        setCompletionLocked(isActivityCompletionLocked());
        setLockOwnerKey(getActivityCompletionLockOwner());
      }),
    [],
  );

  useEffect(() => {
    if (!focusActivityId) return;
    const all = [
      ...plannedOccurrencesForDay(
        data.activities,
        today,
        data.logs.filter((log) => log.day_key === today),
      ),
    ];
    const activity = data.activities.find((item) => item.id === focusActivityId);
    const existingLog = data.logs.find(
      (log) => log.activity_id === focusActivityId && log.day_key === today,
    );
    const match =
      all.find((item) => item.activity_id === focusActivityId) ??
      (activity
        ? {
            activity_id: activity.id,
            name: activity.name,
            icon: activity.icon,
            color: activity.color,
            category: activity.category,
            time: null,
            period: activity.schedule.period ?? null,
            occurrence_key: today,
            status: existingLog ? 'done' as const : 'pending' as const,
            log_id: existingLog?.id,
            kind: existingLog?.kind,
          }
        : null);
    if (match) {
      setDetails(match);
    } else {
      showGameToast('Atividade não encontrada para editar.', {
        variant: 'info',
      });
    }
    onFocusActivityHandled?.();
  }, [focusActivityId, data.activities, data.logs, today, onFocusActivityHandled]);

  const todayLogs = useMemo(() => data.logs.filter((log) => log.day_key === today), [data.logs, today]);
  const activityXpToday = user?.xp_diario?.activity_ganho_hoje ?? stats?.activity_xp_today ?? 0;
  const activityPointsToday = user?.xp_diario?.activity_pontos_hoje ?? stats?.activity_points_today ?? 0;

  const plannedToday = useMemo(
    () => groupDailyActivityOccurrences(plannedOccurrencesForDay(data.activities, today, todayLogs)),
    [data.activities, today, todayLogs],
  );

  const { planned, backlog } = useMemo(
    () =>
      filterTodayTabOccurrences({
        plannedToday,
        activities: data.activities,
        dayKey: today,
        logs: todayLogs,
        filter,
        query,
      }),
    [plannedToday, data.activities, today, todayLogs, filter, query],
  );

  const groups = groupOccurrences(planned);
  const { pending: backlogPending, done: backlogDone } = splitBacklogByStatus(backlog);
  const completed = [...groups.done, ...backlogDone];
  const visibleCount = planned.length + backlog.length;
  const activityById = useMemo(
    () => new Map(data.activities.map((activity) => [activity.id, activity])),
    [data.activities],
  );

  const firstHintKey = useMemo(() => {
    const grouped = groupOccurrences(planned);
    const pending = [...grouped.now, ...grouped.anytime, ...grouped.later].find(
      (item) => item.status !== 'done',
    );
    return pending ? occurrenceListKey(pending) : null;
  }, [planned]);

  const completeOptimistic = (activityId: string, origin?: XpEarnedOriginRect | null) => {
    const activity = activityById.get(activityId);
    if (!activity) return;
    markActivitySwipeHintDone();
    // Sem optimisticUi: acknowledgement visual fica no card; mutation começa já;
    // o grupo muda só com o log autoritativo (evita unmount antes da coreografia).
    void data.complete(activity, {
      suppressHaptic: true,
      origin: origin ?? null,
    });
  };

  const archiveWithUndo = (activityId: string) => {
    const activity = activityById.get(activityId);
    if (!activity) return;
    setDetails(null);
    void (async () => {
      try {
        await data.archiveActivity(activityId);
        const usedIn = data.routines.filter((routine) =>
          (routine.items ?? []).some((item) => item.activity_id === activityId),
        ).length;
        showGameToast(
          usedIn > 0
            ? `Atividade removida. ${usedIn} rotina${usedIn === 1 ? '' : 's'} precisa${usedIn === 1 ? '' : 'm'} de ajuste.`
            : 'Atividade removida',
          {
            variant: 'info',
            duration: 5000,
            actionLabel: 'Desfazer',
            onAction: () => {
              void data.restoreActivity(activityId, activity).catch((error) => {
                showGameToast(getErrorMessage(error, 'Não foi possível restaurar.'), {
                  variant: 'error',
                });
              });
            },
          },
        );
      } catch (error) {
        showGameToast(getErrorMessage(error, 'Não foi possível remover.'), {
          variant: 'error',
        });
      }
    })();
  };

  const closeSearch = () => {
    setQuery('');
    setSearchOpen(false);
  };

  const renderList = (title: string, items: ActivityOccurrence[]) =>
    items.length === 0 ? null : (
      <section className="flex flex-col gap-2">
        <h3 className="text-[0.7rem] font-extrabold uppercase tracking-wide text-stone-400">
          {title}
          <span className="activities-group-count"> · {items.length}</span>
        </h3>
        {items.map((item) => {
          const cardKey = occurrenceListKey(item);
          return (
            <ActivityQuickCard
              key={cardKey}
              occurrence={item}
              busy={data.isBusy(item.activity_id)}
              completionLocked={completionLocked}
              interactionLocked={Boolean(completionLocked && lockOwnerKey !== cardKey)}
              xpLabel={formatActivityXpLabel(item.activity_id, todayLogs, activityXpToday, item.status)}
              metaPointsLabel={formatActivityMetaPointsLabel(item.activity_id, todayLogs, activityPointsToday, item.status)}
              playHint={!hintSlotUsed && firstHintKey === cardKey}
              onHintConsumed={() => setHintSlotUsed(true)}
              onComplete={(originEl) => completeOptimistic(item.activity_id, originEl)}
              onArchive={() => archiveWithUndo(item.activity_id)}
              onDetails={() => setDetails(item)}
            />
          );
        })}
      </section>
    );

  return (
    <div className="activities-today flex flex-col gap-4">
      <DailyActivityMetaCard
        focusGift={focusDailyGift}
        onFocusGiftHandled={onFocusDailyGiftHandled}
      />
      <QuickNote />

      {data.activities.length === 0 ? (
        <EvolynEmptyState
          title="Seu próximo hábito começa aqui"
          description="Crie sua primeira atividade e escolha os dias para praticar."
          action={
            <button type="button" className="activities-toolbar__primary" onClick={() => { playClick(); setCreatorOpen(true); }}>
              <Plus size={16} aria-hidden /> Nova atividade
            </button>
          }
        />
      ) : (
        <>
          <div className="activities-toolbar">
            {searchOpen ? (
              <>
                <button
                  type="button"
                  className="activities-toolbar__primary is-compact"
                  aria-label="Nova atividade"
                  onClick={() => {
                    playClick();
                    closeSearch();
                    setCreatorOpen(true);
                  }}
                >
                  <Plus size={18} aria-hidden />
                </button>
                <label className={`activities-toolbar__search${query.trim() ? ' is-on' : ''}`}>
                  <Search size={15} aria-hidden />
                  <input
                    type="search"
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="Buscar atividade"
                    aria-label="Buscar atividades por nome"
                    autoFocus
                  />
                </label>
              </>
            ) : (
              <button type="button" className="activities-toolbar__primary" onClick={() => { playClick(); setCreatorOpen(true); }}>
                <Plus size={16} aria-hidden /> Nova atividade
              </button>
            )}
            {!searchOpen && (
              <button
                type="button"
                className={`activities-toolbar__icon${query.trim() ? ' is-on' : ''}`}
                aria-label="Buscar atividades"
                aria-pressed={false}
                onClick={() => { playClick(); setSearchOpen(true); }}
              >
                <Search size={17} aria-hidden />
              </button>
            )}
            <button
              type="button"
              className={`activities-toolbar__icon${filtersOpen || filter !== 'todas' ? ' is-on' : ''}`}
              aria-expanded={filtersOpen}
              aria-pressed={filtersOpen || filter !== 'todas'}
              aria-label="Filtros de atividades"
              onClick={() => { playClick(); setFiltersOpen((value) => !value); }}
            >
              <Filter size={17} aria-hidden />
            </button>
          </div>
        </>
      )}

      {filtersOpen && (
        <div className="activities-filter-chips" role="listbox" aria-label="Filtros de atividades">
          {FILTERS.map((entry) => (
            <button
              key={entry.id}
              type="button"
              role="option"
              aria-selected={filter === entry.id}
              className={filter === entry.id ? 'is-on' : undefined}
              onClick={() => { playClick(); setFilter(entry.id); }}
            >
              {entry.label}
            </button>
          ))}
        </div>
      )}

      <LayoutGroup id="today-activities">
        {renderList('Agora', groups.now)}
        {renderList('Qualquer horário', groups.anytime)}
        {renderList('Mais tarde', groups.later)}
        {renderList('Outras atividades', backlogPending)}
        {renderList('Concluídas', completed)}
      </LayoutGroup>

      {visibleCount === 0 && data.activities.length > 0 && (
        <div className="activities-filter-empty" role="status">
          <Search size={22} aria-hidden />
          <strong>Nenhuma atividade encontrada</strong>
          <p>Tente outro nome ou veja todas as atividades.</p>
          <button type="button" onClick={() => { playClick(); setQuery(''); setFilter('todas'); }}>
            Limpar filtros
          </button>
        </div>
      )}

      <ActivityCreatorSheet
        open={creatorOpen}
        onClose={() => setCreatorOpen(false)}
        onCreate={async (body) => {
          await data.createActivity(body);
        }}
      />
      <ActivityDetailsSheet
        open={Boolean(details)}
        occurrence={details}
        activity={details ? (activityById.get(details.activity_id) ?? null) : null}
        activityXpToday={activityXpToday}
        activityPointsToday={activityPointsToday}
        todayLogs={todayLogs}
        onClose={() => setDetails(null)}
        onSave={async (id, body) => {
          await data.updateActivity(id, body);
          showGameToast('Atividade atualizada', { variant: 'success' });
        }}
        onArchive={(id) => archiveWithUndo(id)}
        onConfirm={(payload) => {
          const activity = details ? activityById.get(details.activity_id) : null;
          if (!activity) return;
          if (completionLocked || !acquireActivityCompletionLock(activity.id)) {
            showGameToast('Aguarde a conclusão anterior.', { variant: 'info' });
            return;
          }
          void actionHaptic();
          setDetails(null);
          window.setTimeout(() => releaseActivityCompletionLock(), 320);
          void data.complete(activity, {
            kind: payload.kind,
            note: payload.note,
            value: payload.value,
            metrics: payload.value != null ? { unit: payload.unit ?? undefined } : undefined,
            optimisticUi: true,
            suppressHaptic: true,
          });
        }}
      />
    </div>
  );
}
