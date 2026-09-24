import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { GamePageHeader } from '@/components/ui/GamePageHeader';
import { GameTabs } from '@/components/ui/GameTabs';
import { getGameTabId, getGameTabPanelId } from '@/lib/game-tab-ids';
import { PageLoader } from '@/components/ui/PageLoader';
import { useActivitiesData } from '@/features/activities/useActivitiesData';
import { TodayTab } from '@/features/activities/TodayTab';
import { ReminderCenter } from '@/components/activities/ReminderCenter';
import { RoutinesTab } from '@/features/activities/RoutinesTab';
import { MissionsTab } from '@/features/activities/MissionsTab';
import { usePageTab } from '@/hooks/usePageTab';
import { useClaimableQuestCount } from '@/hooks/useClaimableQuests';
import { playTabSwitch } from '@/lib/sounds';
import { showGameToast } from '@/lib/game-toast';
import { idempotencyKeyToUuid } from '@shared/utils/idempotency';

const TABS = ['hoje', 'lembretes', 'missoes'] as const;
type Tab = (typeof TABS)[number];
const TAB_ALIASES = { insights: 'missoes', rotinas: 'lembretes' } as const;
const DAILY_GIFT_FOCUS = 'presente-diario';

export function ActivitiesPage() {
  const data = useActivitiesData();
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [tab, setTab] = usePageTab<Tab>(TABS, 'hoje', TAB_ALIASES);
  const claimableQuests = useClaimableQuestCount(data.logs.length);
  const [focusActivityId, setFocusActivityId] = useState<string | null>(null);
  const [focusDailyGift, setFocusDailyGift] = useState(false);
  const notificationCompletionInFlight = useRef<string | null>(null);
  const [notificationCompletionError, setNotificationCompletionError] = useState(false);
  const { activities, complete, loadError, loading } = data;

  useEffect(() => {
    const state = location.state as
      | { editRoutineId?: string; editActivityId?: string }
      | null;
    if (state?.editRoutineId) {
      setTab('lembretes');
      return;
    }
    if (state?.editActivityId) {
      setTab('hoje');
      if (data.loading || data.loadError) return;
      const activity = data.activities.find((row) => row.id === state.editActivityId);
      if (!activity) {
        showGameToast('Atividade não encontrada.', { variant: 'info' });
        navigate(location.pathname + location.search, { replace: true, state: {} });
        return;
      }
      setFocusActivityId(state.editActivityId);
      navigate(location.pathname + location.search, { replace: true, state: {} });
    }
  }, [location.state, location.pathname, location.search, setTab, data.activities, data.loading, data.loadError, navigate]);

  useEffect(() => {
    if (searchParams.get('focus') !== DAILY_GIFT_FOCUS) return;
    setTab('hoje');
    setFocusDailyGift(true);
    const next = new URLSearchParams(searchParams);
    next.delete('focus');
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams, setTab]);

  const completeNotificationActivity = useCallback(async () => {
    const occurrenceKey = searchParams.get('occurrence_key');
    const reminderId = searchParams.get('reminder_id');
    if (
      searchParams.get('notification_action') !== 'complete' ||
      !occurrenceKey ||
      !reminderId?.startsWith('activity:') ||
      loading ||
      loadError ||
      notificationCompletionInFlight.current === occurrenceKey
    ) return;

    const activityId = reminderId.split(':')[1];
    const activity = activities.find((item) => item.id === activityId);
    if (!activity) return;

    notificationCompletionInFlight.current = occurrenceKey;
    setNotificationCompletionError(false);
    try {
      const clientCompletionId = await idempotencyKeyToUuid(`activity-notification:${occurrenceKey}`);
      const result = await complete(activity, {
        clientCompletionId,
        occurrenceKey,
        optimisticUi: false,
      });
      if (!result) {
        setNotificationCompletionError(true);
        return;
      }
      const next = new URLSearchParams(searchParams);
      next.delete('notification_action');
      next.delete('reminder_id');
      next.delete('occurrence_key');
      setSearchParams(next, { replace: true });
    } finally {
      notificationCompletionInFlight.current = null;
    }
  }, [activities, complete, loadError, loading, searchParams, setSearchParams]);

  useEffect(() => {
    if (searchParams.get('notification_action') !== 'complete') return;
    setTab('hoje');
    void completeNotificationActivity();
  }, [completeNotificationActivity, searchParams, setTab]);

  return (
    <div className="activities-page flex flex-col gap-4">
      <GamePageHeader eyebrow="Rotina no seu ritmo" title="Atividades" />

      <GameTabs
        id="activities"
        label="Áreas de atividades"
        value={tab}
        onChange={(next) => {
          playTabSwitch();
          setTab(next as Tab);
        }}
        items={[
          { id: 'hoje', label: 'Hoje' },
          { id: 'lembretes', label: 'Lembretes' },
          {
            id: 'missoes',
            label: <>{'Missões'}{claimableQuests > 0 && <span className="game-tab__badge" aria-label={`${claimableQuests} missões para coletar`}>{claimableQuests}</span>}</>,
          },
        ]}
      />

      {data.loading ? (
        <PageLoader />
      ) : data.loadError ? (
        <div role="alert" className="flex flex-col gap-3 rounded-xl border border-rose-200 bg-white p-4">
          <p>Não foi possível carregar suas atividades. A edição solicitada continua pendente.</p>
          <button type="button" className="activities-toolbar__primary" onClick={() => void data.reload()}>
            Tentar novamente
          </button>
        </div>
      ) : (
        <div
          id={getGameTabPanelId('activities', tab)}
          role="tabpanel"
          aria-labelledby={getGameTabId('activities', tab)}
          tabIndex={0}
          className="min-w-0 outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
        >
          {notificationCompletionError && (
            <div role="alert" className="flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-white p-4">
              <p>NÃ£o foi possÃ­vel registrar a atividade. Tente novamente.</p>
              <button type="button" className="activities-toolbar__primary" onClick={() => void completeNotificationActivity()}>
                Tentar novamente
              </button>
            </div>
          )}
          {tab === 'hoje' && (
            <TodayTab
              data={data}
              focusActivityId={focusActivityId}
              onFocusActivityHandled={() => setFocusActivityId(null)}
              focusDailyGift={focusDailyGift}
              onFocusDailyGiftHandled={() => setFocusDailyGift(false)}
            />
          )}
          {tab === 'lembretes' && (
            <>
              <ReminderCenter />
              <section className="flex flex-col gap-3" aria-labelledby="saved-routines-title">
                <h2 id="saved-routines-title" className="game-section-title">Rotinas salvas</h2>
                <RoutinesTab data={data} />
              </section>
            </>
          )}
          {tab === 'missoes' && <MissionsTab data={data} />}
        </div>
      )}
    </div>
  );
}
