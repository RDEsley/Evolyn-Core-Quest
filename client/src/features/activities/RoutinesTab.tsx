import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { Clock3, GripVertical, Pencil, Plus, Sparkles } from 'lucide-react';
import {
  DndContext,
  closestCenter,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
  arrayMove,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { GameButton } from '@/components/ui/GameButton';
import { reorderRoutines, restoreRoutine } from '@/lib/api/activities';
import { getErrorMessage } from '@/lib/api-errors';
import { showGameToast } from '@/lib/game-toast';
import { successHaptic } from '@/lib/platform/native-runtime';
import {
  activityOccursOnDay,
  buildRoutineCreatePayloadFromSuggestion,
  buildRoutineSuggestions,
  filterDayRoutineSuggestions,
  resolveRoutineHealth,
  routineItemsDoneToday,
  routineSuggestionActivityFingerprint,
  type RoutineDraftSuggestion,
} from '@shared/activities';
import { getMinutesOfDaySaoPaulo, getTodaySaoPaulo } from '@shared/utils/timezone';
import type { ActivityLogRecord, ActivityRecord, RoutineRecord } from '@shared/activities';
import { RoutineEditorSheet, type RoutineEditorPayload } from './RoutineEditorSheet';
import type { useActivitiesData } from './useActivitiesData';
import { useAuth } from '@/hooks/useAuth';
import { EvolynEmptyState } from '@/components/ui/EvolynEmptyState';
import {
  persistResolvedRoutineSuggestionFingerprint,
  readResolvedRoutineSuggestionFingerprints,
} from './routineSuggestionStorage';

const CREATE_SUCCESS_PHRASES = [
  'Rotina plantada. Agora é só seguir o ritmo.',
  'Nova rotina pronta. Um passo de cada vez.',
  'Montada! Sua evolução ganhou um caminho.',
  'Rotina criada. Plantando consistência.',
  'Pronto. Essa rotina já faz parte do seu dia.',
  'Criada com cuidado. Agora é cultivar o hábito.',
  'Mais uma rotina no jardim. Vamos crescer.',
  'Feito. Sua rotina está no Evolyn.',
] as const;

const PHRASE_STORAGE_KEY = 'evolyn:routine-create-phrase';
const SHORT_WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'] as const;

function describeSuggestionSchedule(suggestion: RoutineDraftSuggestion): string {
  const schedule = suggestion.schedule;
  const days =
    schedule.kind === 'daily'
      ? 'Todos os dias'
      : schedule.kind === 'weekdays'
        ? (schedule.weekdays ?? []).map((day) => SHORT_WEEKDAYS[day]).join(', ')
        : 'Quando quiser';
  const time = schedule.times?.[0];
  return [
    days,
    time,
    `${suggestion.activityIds.length} atividades`,
    suggestion.reminderEnabled ? 'com lembrete' : null,
  ]
    .filter(Boolean)
    .join(' · ');
}

function pickCreateSuccessPhrase(): string {
  let last = '';
  try {
    last = sessionStorage.getItem(PHRASE_STORAGE_KEY) ?? '';
  } catch {
    last = '';
  }
  const pool = CREATE_SUCCESS_PHRASES.filter((phrase) => phrase !== last);
  const choices = pool.length > 0 ? pool : [...CREATE_SUCCESS_PHRASES];
  const next = choices[Math.floor(Math.random() * choices.length)] ?? CREATE_SUCCESS_PHRASES[0];
  try {
    sessionStorage.setItem(PHRASE_STORAGE_KEY, next);
  } catch {
    /* ignore quota / private mode */
  }
  return next;
}

function SortableRoutineCard({
  routine,
  logs,
  today,
  activities,
  onClick,
  onEdit,
}: {
  routine: RoutineRecord;
  logs: ActivityLogRecord[];
  today: string;
  activities: ActivityRecord[];
  onClick: () => void;
  onEdit: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: routine.id,
  });
  const liveIds = useMemo(() => new Set(activities.map((activity) => activity.id)), [activities]);
  const health = useMemo(() => resolveRoutineHealth(routine, liveIds), [routine, liveIds]);
  const aliveItems = useMemo(
    () => (routine.items ?? []).filter((item) => liveIds.has(item.activity_id)),
    [routine.items, liveIds],
  );
  const total = health.availableItems;
  const isScheduled = routine.schedule.kind !== 'unscheduled';
  const scheduledToday = isScheduled && activityOccursOnDay(routine.schedule, today);
  const time = routine.schedule.times?.[0] ?? null;
  const isNow = useMemo(() => {
    if (!scheduledToday || !time) return false;
    const [hh, mm] = time.split(':').map(Number);
    return hh * 60 + mm <= getMinutesOfDaySaoPaulo() + 30;
  }, [scheduledToday, time]);
  const doneToday = useMemo(() => {
    const todayLogs = logs.filter((log) => log.day_key === today);
    return routineItemsDoneToday({ id: routine.id, items: aliveItems }, todayLogs);
  }, [routine.id, aliveItems, logs, today]);
  const secondary = isScheduled && !scheduledToday;
  const attention = health.state !== 'healthy';

  return (
    <div
      ref={setNodeRef}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0.5 : 1,
      }}
      data-no-nav-swipe
      className={`routine-card${secondary ? ' routine-card--secondary' : ''}${isDragging ? ' routine-card--dragging' : ''}`}
    >
      <button
        type="button"
        className="routine-card__handle"
        aria-label="Reordenar"
        {...attributes}
        {...listeners}
      >
        <GripVertical size={16} aria-hidden />
      </button>
      <button type="button" className="routine-card__body" onClick={onClick}>
        <span className="routine-card__title-row">
          <strong className="routine-card__name">{routine.name}</strong>
          {attention ? (
            <span className="routine-badge routine-badge--attention">Atenção</span>
          ) : scheduledToday ? (
            <span className={`routine-badge${isNow ? ' routine-badge--now' : ''}`}>
              {isNow ? 'Agora' : 'Hoje'}
            </span>
          ) : null}
        </span>
        <small className="routine-card__meta">
          {attention
            ? health.state === 'empty'
              ? 'Precisa de atividades'
              : `${health.unavailableItems} indisponível${health.unavailableItems === 1 ? '' : 'eis'}`
            : total > 0
              ? `${doneToday}/${total}${scheduledToday && time ? ` · ${time}` : ''}`
              : 'Sem atividades'}
        </small>
      </button>
      <button
        type="button"
        className="routine-card__edit"
        aria-label={`Editar ${routine.name}`}
        onClick={onEdit}
      >
        <Pencil size={15} aria-hidden />
      </button>
    </div>
  );
}

export function RoutinesTab({ data }: { data: ReturnType<typeof useActivitiesData> }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [editing, setEditing] = useState<
    | { mode: 'create'; suggestion?: RoutineDraftSuggestion }
    | { mode: 'edit'; routine: RoutineRecord }
    | null
  >(null);
  const [resolvedFingerprints, setResolvedFingerprints] = useState(
    () => readResolvedRoutineSuggestionFingerprints(user?.id),
  );

  useEffect(() => {
    setResolvedFingerprints(readResolvedRoutineSuggestionFingerprints(user?.id));
  }, [user?.id]);
  const [acceptingSuggestionId, setAcceptingSuggestionId] = useState<string | null>(null);
  const today = getTodaySaoPaulo();

  // Só a ORDEM local de arrasto é mantida em estado próprio. Nome, agenda,
  // progresso, arquivamento e criação sempre vêm direto de `data.routines`
  // (fonte da verdade), reconciliados aqui — nunca mutados durante o render.
  const [orderedIds, setOrderedIds] = useState<string[]>(() => data.routines.map((r) => r.id));

  useEffect(() => {
    setOrderedIds((current) => {
      const incomingIds = data.routines.map((r) => r.id);
      const incomingSet = new Set(incomingIds);
      const currentSet = new Set(current);
      const kept = current.filter((id) => incomingSet.has(id));
      const appended = incomingIds.filter((id) => !currentSet.has(id));
      const next = [...kept, ...appended];
      // Evita re-render/loop quando nada realmente mudou de ordem/conjunto.
      if (next.length === current.length && next.every((id, index) => id === current[index])) {
        return current;
      }
      return next;
    });
  }, [data.routines]);

  const routineById = useMemo(
    () => new Map(data.routines.map((routine) => [routine.id, routine])),
    [data.routines],
  );
  const orderedRoutines = orderedIds
    .map((id) => routineById.get(id))
    .filter((routine): routine is RoutineRecord => Boolean(routine));

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 8 } }));

  const handleDragEnd = useCallback(
    (event: DragEndEvent) => {
      const { active, over } = event;
      if (!over || active.id === over.id) return;
      const oldIndex = orderedIds.findIndex((id) => id === active.id);
      const newIndex = orderedIds.findIndex((id) => id === over.id);
      if (oldIndex === -1 || newIndex === -1) return;
      const next = arrayMove(orderedIds, oldIndex, newIndex);
      setOrderedIds(next);
      void reorderRoutines(next).then(() => data.reload());
    },
    [orderedIds, data],
  );

  const trainingDays = useMemo(
    () => user?.ab_training_profile_v2?.training_days ?? [],
    [user?.ab_training_profile_v2?.training_days],
  );
  const liveActivityIds = useMemo(
    () => new Set(data.activities.map((activity) => activity.id)),
    [data.activities],
  );
  const daySuggestions = useMemo(
    () =>
      filterDayRoutineSuggestions({
        suggestions: buildRoutineSuggestions({ activities: data.activities, trainingDays }),
        routines: data.routines,
        resolvedFingerprints,
        liveActivityIds,
      }),
    [data.activities, data.routines, trainingDays, resolvedFingerprints, liveActivityIds],
  );

  const markSuggestionResolved = useCallback((suggestion: RoutineDraftSuggestion) => {
    const fingerprint = routineSuggestionActivityFingerprint(suggestion.activityIds);
    persistResolvedRoutineSuggestionFingerprint(fingerprint, user?.id);
    setResolvedFingerprints((current) => {
      if (current.has(fingerprint)) return current;
      return new Set([...current, fingerprint]);
    });
  }, [user?.id]);

  const acceptSuggestion = useCallback(
    async (suggestion: RoutineDraftSuggestion) => {
      if (acceptingSuggestionId) return;
      setAcceptingSuggestionId(suggestion.id);
      try {
        await data.createRoutine({
          ...buildRoutineCreatePayloadFromSuggestion(suggestion),
        } as Record<string, unknown>);
        markSuggestionResolved(suggestion);
        showGameToast(pickCreateSuccessPhrase(), { variant: 'success' });
        void successHaptic();
        await data.reload();
      } catch (error) {
        showGameToast(getErrorMessage(error, 'Não foi possível criar a rotina.'), {
          variant: 'error',
        });
      } finally {
        setAcceptingSuggestionId(null);
      }
    },
    [acceptingSuggestionId, data, markSuggestionResolved],
  );

  useEffect(() => {
    const editId = (location.state as { editRoutineId?: string } | null)?.editRoutineId;
    if (!editId) return;
    const routine = data.routines.find((item) => item.id === editId);
    if (routine) setEditing({ mode: 'edit', routine });
    navigate(location.pathname, { replace: true, state: null });
  }, [location.state, location.pathname, data.routines, navigate]);

  return (
    <div className="flex flex-col gap-3">
      {orderedRoutines.length === 0 && (
        <EvolynEmptyState
          title="Sua rotina ainda está vazia"
          description="Junte atividades que combinam e faça tudo em sequência."
          action={<GameButton onClick={() => setEditing({ mode: 'create' })}>Montar uma rotina</GameButton>}
        />
      )}
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
        <div className="flex flex-col gap-3" data-no-nav-swipe>
          <SortableContext
            items={orderedRoutines.map((r) => r.id)}
            strategy={verticalListSortingStrategy}
          >
            {orderedRoutines.map((routine) => (
              <SortableRoutineCard
                key={routine.id}
                routine={routine}
                logs={data.logs}
                today={today}
                activities={data.activities}
                onClick={() => navigate(`/rotina/${routine.id}`)}
                onEdit={() => setEditing({ mode: 'edit', routine })}
              />
            ))}
          </SortableContext>
        </div>
      </DndContext>
      {daySuggestions.length > 0 ? (
        <section className="routine-starters" aria-labelledby="routine-suggestions-title">
          <div className="routine-starters__heading">
            <span><Sparkles size={16} aria-hidden /></span>
            <div>
              <h3 id="routine-suggestions-title">Sugestões para seu dia</h3>
              <p>Organizadas com suas atividades — aceite, ignore ou ajuste antes de criar.</p>
            </div>
          </div>
          <div className="routine-starters__list">
            {daySuggestions.map((suggestion) => {
              const busy = acceptingSuggestionId === suggestion.id;
              return (
                <article key={suggestion.id} className="routine-starter-card">
                  <span className="routine-starter-card__icon"><Clock3 size={17} aria-hidden /></span>
                  <span className="routine-starter-card__body">
                    <strong>{suggestion.name}</strong>
                    <small>{describeSuggestionSchedule(suggestion)}</small>
                    <em>{suggestion.reason}</em>
                    <span className="routine-starter-card__actions">
                      <GameButton
                        type="button"
                        className="routine-starter-card__action"
                        disabled={busy}
                        onClick={() => void acceptSuggestion(suggestion)}
                      >
                        Aceitar
                      </GameButton>
                      <GameButton
                        type="button"
                        variant="secondary"
                        className="routine-starter-card__action"
                        disabled={busy}
                        onClick={() => markSuggestionResolved(suggestion)}
                      >
                        Ignorar
                      </GameButton>
                      <GameButton
                        type="button"
                        variant="ghost"
                        className="routine-starter-card__action"
                        disabled={busy}
                        onClick={() => setEditing({ mode: 'create', suggestion })}
                      >
                        Editar
                      </GameButton>
                    </span>
                  </span>
                </article>
              );
            })}
          </div>
        </section>
      ) : null}

      <GameButton
        variant="secondary"
        className="flex items-center justify-center gap-2"
        onClick={() => setEditing({ mode: 'create' })}
      >
        <Plus size={16} /> Criar rotina manualmente
      </GameButton>

      <RoutineEditorSheet
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        activities={data.activities}
        routine={
          editing?.mode === 'edit' ? editing.routine : null
        }
        initialDraft={editing?.mode === 'create' ? editing.suggestion : null}
        onSubmit={async (payload: RoutineEditorPayload) => {
          if (editing?.mode === 'edit') {
            await data.updateRoutine(editing.routine.id, { ...payload });
          } else {
            await data.createRoutine({ ...payload });
            if (editing?.mode === 'create' && editing.suggestion) {
              markSuggestionResolved(editing.suggestion);
            }
            showGameToast(pickCreateSuccessPhrase(), { variant: 'success' });
            void successHaptic();
          }
          await data.reload();
        }}
        onArchive={
          editing?.mode === 'edit'
            ? async () => {
                if (editing.mode !== 'edit') return;
                const archivedRoutine = editing.routine;
                await data.archiveRoutine(archivedRoutine.id);
                await data.reload();
                showGameToast('Rotina removida', {
                  variant: 'info',
                  duration: 5000,
                  actionLabel: 'Desfazer',
                  onAction: () => {
                    void restoreRoutine(archivedRoutine.id)
                      .then(() => data.reload())
                      .catch((error) => {
                        showGameToast(getErrorMessage(error, 'Não foi possível restaurar.'), {
                          variant: 'error',
                        });
                      });
                  },
                });
              }
            : undefined
        }
      />
    </div>
  );
}
