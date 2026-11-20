import { useMemo, type ReactNode } from 'react';
import {
  DndContext,
  MouseSensor,
  TouchSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import { Check, Plus, X } from 'lucide-react';
import { ProgressRing } from '@/components/ui/ProgressRing';
import { Broto } from '@/components/ui/Broto';
import { Button } from '@/components/ui/Button';
import type { XpEarnedOriginRect } from '@/lib/xp-orbs';
import {
  blockState,
  blocksForDay,
  dayProgress,
  latestLogByBlock,
  timeToMinutes,
  weekDays,
  weekdayOfDayKey,
  type BlockState,
  type RoutineBlock,
  type RoutineBlockLog,
} from '@shared/routine';
import { BlockCard } from './BlockCard';
import { BlockIcon } from './BlockIcon';

const SHORT_DAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const DAY_LETTERS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];

export interface DayViewProps {
  blocks: RoutineBlock[];
  logs: RoutineBlockLog[];
  dayKey: string;
  today: string;
  nowMinutes: number;
  onOpen: (block: RoutineBlock) => void;
  onToggle: (block: RoutineBlock, done: boolean, origin: XpEarnedOriginRect | null) => void;
  onSkip: (block: RoutineBlock) => void;
  onFocus?: (block: RoutineBlock) => void;
}

function relationOf(dayKey: string, today: string): 'past' | 'today' | 'future' {
  return dayKey < today ? 'past' : dayKey > today ? 'future' : 'today';
}

/** Blocos do dia com seus estados (helper das visões). */
function useDayItems({ blocks, logs, dayKey, today, nowMinutes }: Pick<DayViewProps, 'blocks' | 'logs' | 'dayKey' | 'today' | 'nowMinutes'>) {
  return useMemo(() => {
    const byBlock = latestLogByBlock(logs, dayKey);
    const relation = relationOf(dayKey, today);
    return blocksForDay(blocks, dayKey).map((block) => ({
      block,
      state: blockState(block, byBlock.get(block.id), relation, nowMinutes) as BlockState,
    }));
  }, [blocks, logs, dayKey, today, nowMinutes]);
}

export function WeekStrip({
  blocks,
  logs,
  dayKey,
  today,
  onSelect,
}: Pick<DayViewProps, 'blocks' | 'logs' | 'dayKey' | 'today'> & { onSelect: (day: string) => void }) {
  return (
    <div className="routine-weekstrip" role="tablist" aria-label="Dias da semana">
      {weekDays(dayKey).map((day) => {
        // Bloco criado depois de um dia passado não conta contra ele (evita X em dias anteriores ao bloco).
        const scoped = day < today ? blocks.filter((block) => !block.created_at || block.created_at.slice(0, 10) <= day) : blocks;
        const progress = dayProgress(scoped, logs, day);
        const selected = day === dayKey;
        const complete = progress.tasks > 0 && progress.done >= progress.tasks;
        // Dia que já passou sem nenhuma tarefa feita: X vermelho no lugar do número.
        const missed = day < today && progress.tasks > 0 && progress.done === 0;
        const status = complete ? ' (completo)' : missed ? ' (nenhuma feita)' : '';
        return (
          <button
            key={day}
            type="button"
            role="tab"
            aria-selected={selected}
            className={`routine-weekstrip__day${selected ? ' is-selected' : ''}${day === today ? ' is-today' : ''}${missed ? ' is-missed' : ''}${complete ? ' is-complete' : ''}`}
            data-tone="rotina"
            onClick={() => onSelect(day)}
            aria-label={`${SHORT_DAYS[weekdayOfDayKey(day)]} ${Number(day.slice(8))}: ${progress.done} de ${progress.tasks} tarefas${status}`}
          >
            <small>{DAY_LETTERS[weekdayOfDayKey(day)]}</small>
            <ProgressRing value={progress.tasks ? progress.done / progress.tasks : 0} size={34} stroke={4} tone={complete ? 'brand' : 'rotina'}>
              {complete ? (
                <Check size={16} strokeWidth={3.4} aria-hidden className="routine-weekstrip__check" />
              ) : missed ? (
                <X size={16} strokeWidth={3.4} aria-hidden className="routine-weekstrip__miss" />
              ) : (
                <b>{Number(day.slice(8))}</b>
              )}
            </ProgressRing>
          </button>
        );
      })}
    </div>
  );
}

export function AgendaView(props: DayViewProps & { onCreate: () => void }) {
  const items = useDayItems(props);
  const timed = items.filter((item) => item.block.start_time);
  const anytime = items.filter((item) => !item.block.start_time);
  const relation = relationOf(props.dayKey, props.today);
  // Só o dia de hoje pode ser marcado: à meia-noite o dia fecha e o progresso fica salvo.
  const canLog = relation === 'today';

  if (items.length === 0) {
    return (
      <div className="routine-empty">
        <Broto mood="sleepy" size={96} />
        <h3 className="ev-title-md">Nada marcado para este dia</h3>
        <p className="ev-text-2">Monte sua rotina uma vez e o Evolyn avisa na hora certa.</p>
        <Button tone="brand" onClick={props.onCreate}>
          <Plus size={18} aria-hidden /> Criar bloco
        </Button>
      </div>
    );
  }

  const render = ({ block, state }: (typeof items)[number]) => (
    <li key={block.id} className="routine-agenda__row">
      <span className="routine-agenda__time">
        {block.start_time ? (
          <>
            <b>{block.start_time}</b>
          </>
        ) : null}
      </span>
      <BlockCard
        block={block}
        state={state}
        onOpen={() => props.onOpen(block)}
        onToggle={canLog ? (origin) => props.onToggle(block, state !== 'done', origin) : undefined}
        onSkip={canLog ? () => props.onSkip(block) : undefined}
        onFocus={props.onFocus && props.dayKey === props.today ? () => props.onFocus?.(block) : undefined}
      />
    </li>
  );

  return (
    <div className="routine-agenda">
      {timed.length ? <ol className="routine-agenda__list">{timed.map(render)}</ol> : null}
      {anytime.length ? (
        <section>
          <h3 className="ev-eyebrow routine-agenda__group">Qualquer hora</h3>
          <ol className="routine-agenda__list routine-agenda__list--anytime">{anytime.map(render)}</ol>
        </section>
      ) : null}
    </div>
  );
}

type BoardColumnId = 'todo' | 'now' | 'done';

const BOARD_COLUMNS: Array<{ id: BoardColumnId; title: string; states: BlockState[] }> = [
  { id: 'todo', title: 'A fazer', states: ['next', 'anytime', 'late'] },
  { id: 'now', title: 'Agora', states: ['now'] },
  { id: 'done', title: 'Feito', states: ['done', 'skipped'] },
];

function BoardColumn({ id, title, count, children, droppable }: { id: BoardColumnId; title: string; count: number; children: ReactNode; droppable: boolean }) {
  const { setNodeRef, isOver } = useDroppable({ id, disabled: !droppable });
  return (
    <section ref={setNodeRef} className={`routine-board__col routine-board__col--${id}${isOver ? ' is-over' : ''}`}>
      <h3 className="routine-board__title">
        {title} <span className="ev-text-3">{count}</span>
      </h3>
      {count === 0 ? <p className="routine-board__empty ev-text-3">{id === 'done' && droppable ? 'Arraste aqui' : 'Vazio'}</p> : null}
      {children}
    </section>
  );
}

function DraggableCard({ id, disabled, children }: { id: string; disabled: boolean; children: ReactNode }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id, disabled });
  return (
    <div
      ref={setNodeRef}
      className={`routine-board__drag${isDragging ? ' is-dragging' : ''}`}
      style={transform ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)` } : undefined}
      {...attributes}
      {...listeners}
      // O cartão já tem botões próprios; o arraste não vira um "botão" extra para leitor de tela.
      role={undefined}
      tabIndex={undefined}
    >
      {children}
    </div>
  );
}

/** Quadro do dia: A fazer · Agora · Feito. Arrastar para Feito conclui; de volta para A fazer desfaz. */
export function BoardView(props: DayViewProps) {
  const items = useDayItems(props).filter((item) => item.block.kind === 'task');
  const canLog = relationOf(props.dayKey, props.today) === 'today';
  // Segurar um instante antes de arrastar: no celular, deslizar continua rolando a tela.
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }),
  );

  const onDragEnd = (event: DragEndEvent) => {
    const target = event.over?.id as BoardColumnId | undefined;
    const item = items.find((entry) => entry.block.id === event.active.id);
    if (!target || !item) return;
    if (target === 'done' && item.state !== 'done') props.onToggle(item.block, true, null);
    else if (target === 'todo' && (item.state === 'done' || item.state === 'skipped')) props.onToggle(item.block, false, null);
  };

  return (
    <DndContext sensors={sensors} onDragEnd={onDragEnd}>
      <div className="routine-board">
        {BOARD_COLUMNS.map((column) => {
          const list = items.filter((item) => column.states.includes(item.state));
          return (
            <BoardColumn key={column.id} id={column.id} title={column.title} count={list.length} droppable={canLog && column.id !== 'now'}>
              {list.map(({ block, state }) => (
                <DraggableCard key={block.id} id={block.id} disabled={!canLog}>
                  <BlockCard
                    block={block}
                    state={state}
                    compact
                    onOpen={() => props.onOpen(block)}
                    onToggle={canLog ? (origin) => props.onToggle(block, state !== 'done', origin) : undefined}
                  />
                </DraggableCard>
              ))}
            </BoardColumn>
          );
        })}
      </div>
    </DndContext>
  );
}

const HOUR_PX = 44;

/** Grade da semana por hora. Tocar num espaço vazio cria um bloco naquele dia e hora. */
export function WeekGrid({
  blocks,
  dayKey,
  today,
  onOpen,
  onCreateAt,
}: Pick<DayViewProps, 'blocks' | 'dayKey' | 'today' | 'onOpen'> & { onCreateAt: (weekday: number, time: string) => void }) {
  const days = weekDays(dayKey);
  const timed = blocks.filter((block) => block.start_time);
  const startHour = Math.max(0, Math.min(6, ...timed.map((block) => Math.floor(timeToMinutes(block.start_time!) / 60))));
  // Vai até a meia-noite para dar para criar bloco às 23h tocando na grade.
  const endHour = 24;
  const hours = Array.from({ length: endHour - startHour }, (_, i) => startHour + i);

  return (
    <div className="routine-week" style={{ ['--hour-px' as string]: `${HOUR_PX}px` }}>
      <div className="routine-week__head">
        <span />
        {days.map((day) => (
          <span key={day} className={day === today ? 'is-today' : ''}>
            {DAY_LETTERS[weekdayOfDayKey(day)]}
            <b>{Number(day.slice(8))}</b>
          </span>
        ))}
      </div>
      <div className="routine-week__body" style={{ height: hours.length * HOUR_PX }}>
        <div className="routine-week__hours" aria-hidden>
          {hours.map((hour) => (
            <span key={hour} style={{ top: (hour - startHour) * HOUR_PX }}>
              {String(hour).padStart(2, '0')}
            </span>
          ))}
        </div>
        {days.map((day) => {
          const weekday = weekdayOfDayKey(day);
          const dayBlocks = blocksForDay(blocks, day).filter((block) => block.start_time);
          return (
            <div key={day} className="routine-week__col">
              {hours.map((hour) => (
                <button
                  key={hour}
                  type="button"
                  className="routine-week__slot"
                  style={{ top: (hour - startHour) * HOUR_PX, height: HOUR_PX }}
                  aria-label={`Criar bloco ${SHORT_DAYS[weekday]} às ${hour}h`}
                  onClick={() => onCreateAt(weekday, `${String(hour).padStart(2, '0')}:00`)}
                />
              ))}
              {dayBlocks.map((block) => {
                const top = ((timeToMinutes(block.start_time!) - startHour * 60) / 60) * HOUR_PX;
                const height = Math.max(18, (block.duration_min / 60) * HOUR_PX - 2);
                return (
                  <button
                    key={block.id}
                    type="button"
                    className={`routine-week__block${block.kind === 'notice' ? ' is-notice' : ''}`}
                    data-tone={block.tone}
                    style={{ top, height }}
                    onClick={() => onOpen(block)}
                    aria-label={`${block.title}, ${SHORT_DAYS[weekday]} ${block.start_time}`}
                  >
                    <BlockIcon icon={block.icon} size={13} />
                    {height >= 34 ? <span>{block.title}</span> : null}
                  </button>
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}
