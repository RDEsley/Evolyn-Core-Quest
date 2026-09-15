import { useEffect, useState } from 'react';
import { Bell } from 'lucide-react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { GamePageHeader } from '@/components/ui/GamePageHeader';
import { PageLoader } from '@/components/ui/PageLoader';
import { useActivitiesData } from '@/features/activities/useActivitiesData';
import { TodayTab } from '@/features/activities/TodayTab';
import { RoutinesTab } from '@/features/activities/RoutinesTab';
import { MissionsTab } from '@/features/activities/MissionsTab';
import { usePageTab } from '@/hooks/usePageTab';
import { useClaimableQuestCount } from '@/hooks/useClaimableQuests';
import { playTabSwitch } from '@/lib/sounds';
import { showGameToast } from '@/lib/game-toast';

const TABS = ['hoje', 'rotinas', 'missoes'] as const;
type Tab = (typeof TABS)[number];
const TAB_ALIASES = { insights: 'missoes' } as const;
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

  useEffect(() => {
    const state = location.state as
      | { editRoutineId?: string; editActivityId?: string }
      | null;
    if (state?.editRoutineId) {
      setTab('rotinas');
      return;
    }
    if (state?.editActivityId) {
      setTab('hoje');
      const activity = data.activities.find((row) => row.id === state.editActivityId);
      if (!activity) {
        showGameToast('Atividade não encontrada.', { variant: 'info' });
        navigate(location.pathname + location.search, { replace: true, state: {} });
        return;
      }
      setFocusActivityId(state.editActivityId);
      navigate(location.pathname + location.search, { replace: true, state: {} });
    }
  }, [location.state, location.pathname, location.search, setTab, data.activities, navigate]);

  useEffect(() => {
    if (searchParams.get('focus') !== DAILY_GIFT_FOCUS) return;
    setTab('hoje');
    setFocusDailyGift(true);
    const next = new URLSearchParams(searchParams);
    next.delete('focus');
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams, setTab]);

  return (
    <div className="activities-page flex flex-col gap-4 pb-24">
      <header className="flex items-start justify-between gap-3">
        <GamePageHeader eyebrow="Rotina no seu ritmo" title="Atividades" />
        <Link
          to="/lembretes"
          className="activities-reminder-cta"
          aria-label="Criar lembrete personalizado"
        >
          <Bell size={16} aria-hidden />
          <span>Criar lembrete</span>
        </Link>
      </header>

      <div className="flex gap-2">
        {(
          [
            ['hoje', 'Hoje'],
            ['rotinas', 'Rotinas'],
            ['missoes', 'Missões'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            className={`game-tab${tab === id ? ' game-tab--active' : ''}`}
            onClick={() => {
              playTabSwitch();
              setTab(id);
            }}
          >
            {label}
            {id === 'missoes' && claimableQuests > 0 && (
              <span
                className="game-tab__badge"
                aria-label={`${claimableQuests} missões para coletar`}
              >
                {claimableQuests}
              </span>
            )}
          </button>
        ))}
      </div>

      {data.loading ? (
        <PageLoader />
      ) : (
        <>
          {tab === 'hoje' && (
            <TodayTab
              data={data}
              focusActivityId={focusActivityId}
              onFocusActivityHandled={() => setFocusActivityId(null)}
              focusDailyGift={focusDailyGift}
              onFocusDailyGiftHandled={() => setFocusDailyGift(false)}
            />
          )}
          {tab === 'rotinas' && <RoutinesTab data={data} />}
          {tab === 'missoes' && <MissionsTab data={data} />}
        </>
      )}
    </div>
  );
}
