import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Bell, CalendarDays, Columns3, LayoutGrid, Plus } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { useConfirmation } from '@/context/confirmation-dialog-context';
import { Button } from '@/components/ui/Button';
import { Broto } from '@/components/ui/Broto';
import { PageLoader } from '@/components/ui/PageLoader';
import { usePageTab } from '@/hooks/usePageTab';
import { showGameToast } from '@/lib/game-toast';
import { getTodaySaoPaulo } from '@shared/utils/timezone';
import { addDays, type RoutineBlock } from '@shared/routine';
import { routineBlockIdFromReminderId } from '@shared/reminders';
import { BlockEditor, newBlockDraft } from '@/features/routine/BlockEditor';
import { AgendaView, BoardView, WeekGrid, WeekStrip } from '@/features/routine/RoutineViews';
import { AlertsTab } from '@/features/routine/AlertsTab';
import { FocusMode } from '@/features/routine/FocusMode';
import { PlanSuggestions } from '@/features/routine/PlanSuggestions';
import {
  archiveRoutineBlock,
  nowMinutesSaoPaulo,
  saveRoutineBlock,
  setRoutineLog,
  useRoutine,
} from '@/features/routine/routine-store';
import '@/styles/ev-routine.css';

const TABS = ['agenda', 'semana', 'quadro', 'avisos'] as const;
type Tab = (typeof TABS)[number];
const TAB_LABELS: Record<Tab, string> = { agenda: 'Agenda', semana: 'Semana', quadro: 'Quadro', avisos: 'Avisos' };
const TAB_ALIASES = { hoje: 'agenda', notificacoes: 'avisos', lembretes: 'avisos', missoes: 'agenda', rotinas: 'agenda' } as const;

function useNowMinutes() {
  const [now, setNow] = useState(() => nowMinutesSaoPaulo());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(nowMinutesSaoPaulo()), 30_000);
    return () => window.clearInterval(timer);
  }, []);
  return now;
}

export function RoutinePage() {
  const { user } = useAuth();
  const routine = useRoutine(user?.id);
  const { confirmAction } = useConfirmation();
  const [tab, setTab] = usePageTab<Tab>(TABS, 'agenda', TAB_ALIASES);
  const [searchParams, setSearchParams] = useSearchParams();
  const today = getTodaySaoPaulo();
  const [dayKey, setDayKey] = useState(today);
  const nowMinutes = useNowMinutes();
  const [editing, setEditing] = useState<{ block: RoutineBlock; isNew: boolean } | null>(null);
  const [focusing, setFocusing] = useState<RoutineBlock | null>(null);

  const openNew = useCallback(
    (partial: Partial<RoutineBlock> = {}) => setEditing({ block: newBlockDraft(partial), isNew: true }),
    [],
  );

  // Links das notificações: /rotina?bloco=<id> e a ação "Concluir".
  useEffect(() => {
    if (!routine.loaded) return;
    const action = searchParams.get('notification_action');
    const reminderId = searchParams.get('reminder_id') ?? '';
    const focusId = searchParams.get('bloco') ?? (reminderId ? routineBlockIdFromReminderId(reminderId) : null);
    if (!action && !focusId) return;
    const block = routine.blocks.find((item) => item.id === focusId);
    if (action === 'complete' && block) {
      void setRoutineLog(block, getTodaySaoPaulo(), 'done');
      showGameToast(`${block.title}: concluído`, { variant: 'success' });
    } else if (block) {
      setDayKey(getTodaySaoPaulo());
      window.setTimeout(() => {
        document.querySelector(`[data-block-id="${block.id}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      }, 120);
    }
    const next = new URLSearchParams(searchParams);
    ['notification_action', 'reminder_id', 'occurrence_key', 'bloco'].forEach((param) => next.delete(param));
    setSearchParams(next, { replace: true });
  }, [routine.loaded, routine.blocks, searchParams, setSearchParams]);

  if (!routine.loaded && routine.loading) return <PageLoader />;

  const dayProps = {
    blocks: routine.blocks,
    logs: routine.logs,
    dayKey,
    today,
    nowMinutes,
    onOpen: (block: RoutineBlock) => setEditing({ block, isNew: false }),
    onToggle: (block: RoutineBlock, done: boolean, origin: Parameters<typeof setRoutineLog>[3]) =>
      void setRoutineLog(block, dayKey, done ? 'done' : 'undone', origin),
    onSkip: (block: RoutineBlock) => void setRoutineLog(block, dayKey, 'skipped'),
    onFocus: (block: RoutineBlock) => setFocusing(block),
  };

  return (
    <div className="ev routine-page" data-tone="rotina">
      <header className="routine-page__head">
        <div className="page-pet-head">
          <Broto scene="routine" size={72} idle={false} />
          <h1 className="ev-title-xl">Rotina</h1>
        </div>
        <Button size="sm" tone="brand" onClick={() => openNew({ weekdays: [new Date(`${dayKey}T12:00:00Z`).getUTCDay()] })}>
          <Plus size={16} aria-hidden /> Bloco
        </Button>
      </header>

      <div className="ev-seg" role="tablist" aria-label="Visões da rotina">
        {TABS.map((id) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            className="ev-seg__item"
            onClick={() => setTab(id)}
          >
            {id === 'semana' ? <LayoutGrid size={15} aria-hidden /> : id === 'quadro' ? <Columns3 size={15} aria-hidden /> : id === 'agenda' ? <CalendarDays size={15} aria-hidden /> : <Bell size={15} aria-hidden />}
            {TAB_LABELS[id]}
          </button>
        ))}
      </div>

      {routine.error && !routine.loaded ? (
        <div className="routine-empty" role="alert">
          <Broto mood="worried" size={88} />
          <p>Não foi possível carregar sua rotina.</p>
        </div>
      ) : null}

      {user && routine.loaded ? <PlanSuggestions user={user} blocks={routine.blocks} /> : null}

      {tab !== 'avisos' ? (
        <>
          {tab !== 'semana' ? (
            <WeekStrip blocks={routine.blocks} logs={routine.logs} dayKey={dayKey} today={today} onSelect={setDayKey} />
          ) : null}
          <div className="routine-page__weeknav">
            <button type="button" className="ev-link" onClick={() => setDayKey(addDays(dayKey, -7))}>
              ← Semana anterior
            </button>
            {dayKey !== today ? (
              <button type="button" className="ev-link" onClick={() => setDayKey(today)}>
                Hoje
              </button>
            ) : null}
            <button type="button" className="ev-link" onClick={() => setDayKey(addDays(dayKey, 7))}>
              Próxima →
            </button>
          </div>
          {tab === 'agenda' ? <AgendaView {...dayProps} onCreate={() => openNew()} /> : null}
          {tab === 'quadro' ? <BoardView {...dayProps} /> : null}
        </>
      ) : null}

      {tab === 'semana' ? (
        <WeekGrid
          blocks={routine.blocks}
          dayKey={dayKey}
          today={today}
          onOpen={dayProps.onOpen}
          onCreateAt={(weekday, time) => openNew({ weekdays: [weekday], start_time: time })}
        />
      ) : null}

      {tab === 'avisos' ? (
        <AlertsTab
          blocks={routine.blocks}
          onOpen={dayProps.onOpen}
          onToggle={(block, enabled) => void saveRoutineBlock({ ...block, reminder: { ...block.reminder, enabled } })}
        />
      ) : null}

      {focusing ? (
        <FocusMode
          block={focusing}
          onClose={() => setFocusing(null)}
          onDone={() => void setRoutineLog(focusing, today, 'done')}
        />
      ) : null}

      <BlockEditor
        block={editing?.block ?? null}
        isNew={editing?.isNew ?? false}
        onClose={() => setEditing(null)}
        onSave={(block) => {
          void saveRoutineBlock(block);
          setEditing(null);
          showGameToast(editing?.isNew ? 'Bloco criado.' : 'Bloco salvo.', { variant: 'success' });
        }}
        onDelete={async (block) => {
          const ok = await confirmAction({
            title: `Excluir "${block.title}"?`,
            description: 'O bloco sai da sua rotina e para de avisar. O histórico continua salvo.',
            confirmLabel: 'Excluir',
            variant: 'destructive',
          });
          if (!ok) return;
          void archiveRoutineBlock(block.id);
          setEditing(null);
        }}
      />
    </div>
  );
}
